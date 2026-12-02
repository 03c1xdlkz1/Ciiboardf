const crypto = require("node:crypto");
const dgram = require("node:dgram");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");
const { Transform } = require("node:stream");

const DISCOVERY_PORT = 43199;
const DEFAULT_HTTP_PORT = 43198;
const MAX_FILE_BYTES = 100 * 1024 * 1024;
const MAX_MESSAGE_BYTES = 64 * 1024;
const CODE_TTL_MS = 10 * 60 * 1000;

function isPrivateAddress(address) {
  const ip = String(address || "").replace(/^::ffff:/i, "").split("%")[0].toLowerCase();
  if (ip === "127.0.0.1" || ip === "::1" || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80:")) return true;
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10
    || parts[0] === 192 && parts[1] === 168
    || parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31
    || parts[0] === 169 && parts[1] === 254
    || parts[0] === 127;
}

function getLocalAddresses() {
  const addresses = [];
  for (const [interfaceName, records] of Object.entries(os.networkInterfaces())) {
    for (const record of records || []) {
      if (record.family !== "IPv4" || record.internal) continue;
      const octets = record.address.split(".").map(Number);
      const mask = record.netmask.split(".").map(Number);
      const broadcast = octets.map((part, index) => (part & mask[index]) | (~mask[index] & 255)).join(".");
      addresses.push({ address: record.address, broadcast, interfaceName });
    }
  }
  return addresses;
}

function safeFileName(name) {
  const leaf = path.basename(String(name || "shared-file").replaceAll("\\", "/"));
  const safe = leaf.replace(/[\u0000-\u001f<>:"/\\|?*]/g, "_").trim();
  return safe.slice(0, 180) || "shared-file";
}

function sendJson(response, status, payload) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(JSON.stringify(payload));
}

function createLanService({ onMessage = () => {}, onFile = () => {}, httpPort = DEFAULT_HTTP_PORT, discovery = true } = {}) {
  const id = crypto.randomUUID();
  const name = os.hostname().slice(0, 48) || "Ciiboardf device";
  const devices = new Map();
  const shareCodes = new Map();
  const codeAttempts = new Map();
  let server;
  let socket;
  let port;
  let discoveryTimer;

  const announce = (address, targetPort) => {
    const packet = Buffer.from(JSON.stringify({ type: "ciiboardf:announce", id, name, port }));
    socket?.send(packet, targetPort, address, () => {});
  };

  const getDevices = () => [...devices.values()]
    .filter(device => Date.now() - device.lastSeen < 12_000)
    .map(({ lastSeen, ...device }) => ({ ...device, available: true }));

  const requestHandler = async (request, response) => {
    const clientIp = request.socket.remoteAddress;
    if (!isPrivateAddress(clientIp)) return sendJson(response, 403, { error: "Local network connections only." });
    const url = new URL(request.url, "http://localhost");
    if (request.method === "GET" && url.pathname === "/v1/hello") {
      return sendJson(response, 200, { id, name, port });
    }
    if (request.method === "POST" && url.pathname === "/v1/message") {
      let size = 0;
      const chunks = [];
      for await (const chunk of request) {
        size += chunk.length;
        if (size > MAX_MESSAGE_BYTES) return sendJson(response, 413, { error: "Message is too large." });
        chunks.push(chunk);
      }
      let text;
      try {
        text = JSON.parse(Buffer.concat(chunks).toString("utf8")).text;
      } catch {
        return sendJson(response, 400, { error: "Invalid message." });
      }
      if (typeof text !== "string" || !text.trim()) return sendJson(response, 400, { error: "Message cannot be empty." });
      onMessage({ text: text.slice(0, 10_000), from: clientIp });
      return sendJson(response, 200, { delivered: true });
    }
    if (request.method === "POST" && url.pathname === "/v1/file") {
      const contentLength = Number(request.headers["content-length"] || 0);
      if (contentLength > MAX_FILE_BYTES) {
        request.resume();
        return sendJson(response, 413, { error: "Files are limited to 100 MB." });
      }
      const fileName = safeFileName(decodeURIComponent(request.headers["x-file-name"] || "shared-file"));
      const temporaryPath = path.join(os.tmpdir(), `ciiboardf-${crypto.randomUUID()}`);
      let size = 0;
      const limiter = new Transform({
        transform(chunk, _encoding, callback) {
          size += chunk.length;
          if (size > MAX_FILE_BYTES) callback(new Error("File is larger than 100 MB."));
          else callback(null, chunk);
        }
      });
      try {
        await pipeline(request, limiter, fs.createWriteStream(temporaryPath, { flags: "wx" }));
        const result = await onFile({ temporaryPath, fileName, size, from: clientIp });
        if (result?.saved === false) return sendJson(response, 409, { error: "The receiver cancelled the transfer." });
        return sendJson(response, 200, { delivered: true });
      } catch (error) {
        await fs.promises.rm(temporaryPath, { force: true });
        return sendJson(response, error.message.includes("100 MB") ? 413 : 500, { error: error.message });
      }
    }
    if (request.method === "GET" && /^\/v1\/code\/\d{6}$/.test(url.pathname)) {
      const attempts = codeAttempts.get(clientIp) || { count: 0, resetAt: Date.now() + 60_000 };
      if (attempts.resetAt <= Date.now()) {
        attempts.count = 0;
        attempts.resetAt = Date.now() + 60_000;
      }
      attempts.count += 1;
      codeAttempts.set(clientIp, attempts);
      if (codeAttempts.size > 1000) {
        for (const [address, entry] of codeAttempts) {
          if (entry.resetAt < Date.now()) codeAttempts.delete(address);
        }
      }
      if (attempts.count > 10) return sendJson(response, 429, { error: "Too many share-code attempts. Try again in a minute." });
      const code = url.pathname.slice(-6);
      const share = shareCodes.get(code);
      if (!share || share.expiresAt < Date.now()) {
        shareCodes.delete(code);
        return sendJson(response, 404, { error: "That share code has expired or does not exist." });
      }
      try {
        await fs.promises.access(share.filePath, fs.constants.R_OK);
      } catch {
        shareCodes.delete(code);
        return sendJson(response, 404, { error: "The shared file is no longer available." });
      }
      response.writeHead(200, {
        "content-type": "application/octet-stream",
        "content-length": share.size,
        "content-disposition": `attachment; filename="${encodeURIComponent(share.name)}"`,
        "x-file-name": encodeURIComponent(share.name),
        "cache-control": "no-store"
      });
      return fs.createReadStream(share.filePath).pipe(response);
    }
    return sendJson(response, 404, { error: "Not found." });
  };

  async function start() {
    if (server) return { port, devices: getDevices() };
    server = http.createServer((request, response) => {
      requestHandler(request, response).catch(error => {
        if (!response.headersSent) sendJson(response, 500, { error: error.message });
        else response.destroy(error);
      });
    });
    await new Promise((resolve, reject) => {
      server.once("error", error => {
        server = undefined;
        reject(error);
      });
      server.listen(httpPort, "0.0.0.0", () => {
        server.off("error", reject);
        port = server.address().port;
        resolve();
      });
    });

    if (!discovery) return { port, devices: getDevices() };
    socket = dgram.createSocket({ type: "udp4", reuseAddr: true });
    socket.on("message", (message, remote) => {
      if (!isPrivateAddress(remote.address)) return;
      let packet;
      try { packet = JSON.parse(message.toString("utf8")); } catch { return; }
      if (packet.id === id) return;
      if (packet.type === "ciiboardf:discover") {
        announce(remote.address, remote.port);
        return;
      }
      if (packet.type === "ciiboardf:announce"
        && typeof packet.id === "string"
        && packet.id.length <= 64
        && Number.isInteger(packet.port)
        && packet.port > 0
        && packet.port <= 65535) {
        if (!devices.has(packet.id) && devices.size >= 100) {
          for (const [deviceId, device] of devices) {
            if (Date.now() - device.lastSeen > 12_000) devices.delete(deviceId);
          }
          if (devices.size >= 100) return;
        }
        devices.set(packet.id, { id: packet.id, name: String(packet.name || "Ciiboardf device").slice(0, 48), host: remote.address, port: packet.port, lastSeen: Date.now() });
      }
    });
    await new Promise((resolve, reject) => {
      socket.once("error", reject);
      socket.bind(DISCOVERY_PORT, () => {
        socket.off("error", reject);
        try { socket.setBroadcast(true); resolve(); } catch (error) { reject(error); }
      });
    });
    const discover = () => {
      const packet = Buffer.from(JSON.stringify({ type: "ciiboardf:discover", id }));
      const targets = getLocalAddresses().map(network => network.broadcast);
      for (const address of new Set([...targets, "255.255.255.255"])) {
        socket.send(packet, DISCOVERY_PORT, address, () => {});
      }
    };
    discover();
    discoveryTimer = setInterval(discover, 3000);
    return { port, devices: getDevices() };
  }

  async function stop() {
    clearInterval(discoveryTimer);
    discoveryTimer = undefined;
    if (socket) {
      await new Promise(resolve => socket.close(() => resolve())).catch(() => {});
      socket = undefined;
    }
    if (server) {
      await new Promise(resolve => server.close(() => resolve()));
      server = undefined;
      port = undefined;
    }
  }

  function getDevice(deviceId) {
    const device = devices.get(deviceId);
    if (!device || Date.now() - device.lastSeen > 12_000) throw new Error("Device is no longer available on this network.");
    return device;
  }

  async function sendText(deviceId, text) {
    if (typeof text !== "string" || !text.trim()) throw new Error("Message cannot be empty.");
    const device = getDevice(deviceId);
    const body = JSON.stringify({ text });
    const response = await fetch(`http://${device.host}:${device.port}/v1/message`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal: AbortSignal.timeout(10_000)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Message delivery failed.");
    return { delivered: true, device: device.name };
  }

  async function sendFile(deviceId, filePath) {
    const device = getDevice(deviceId);
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) throw new Error("Choose a file to send.");
    if (stat.size > MAX_FILE_BYTES) throw new Error("Files are limited to 100 MB.");
    const response = await fetch(`http://${device.host}:${device.port}/v1/file`, {
      method: "POST",
      headers: {
        "content-type": "application/octet-stream",
        "content-length": String(stat.size),
        "x-file-name": encodeURIComponent(path.basename(filePath))
      },
      body: fs.createReadStream(filePath),
      duplex: "half",
      signal: AbortSignal.timeout(120_000)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "File delivery failed.");
    return { delivered: true, device: device.name, size: stat.size };
  }

  function createShareCode(filePath) {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) throw new Error("Choose a file to share.");
    if (stat.size > MAX_FILE_BYTES) throw new Error("Files are limited to 100 MB.");
    let code;
    do { code = String(crypto.randomInt(100_000, 1_000_000)); } while (shareCodes.has(code));
    shareCodes.set(code, { filePath, name: path.basename(filePath), size: stat.size, expiresAt: Date.now() + CODE_TTL_MS });
    setTimeout(() => shareCodes.delete(code), CODE_TTL_MS).unref();
    return { code, name: path.basename(filePath), expiresInMinutes: 10, port };
  }

  async function downloadShareCode(deviceId, code, destinationPath) {
    if (!/^\d{6}$/.test(code)) throw new Error("Enter a six-digit share code.");
    const device = getDevice(deviceId);
    const response = await fetch(`http://${device.host}:${device.port}/v1/code/${code}`, { signal: AbortSignal.timeout(120_000) });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || "Could not download that share code.");
    }
    await pipeline(response.body, fs.createWriteStream(destinationPath, { flags: "wx" }));
    return { savedTo: destinationPath, device: device.name };
  }

  return { start, stop, getDevices, sendText, sendFile, createShareCode, downloadShareCode, get port() { return port; } };
}

module.exports = { createLanService, isPrivateAddress, getLocalAddresses, safeFileName, MAX_FILE_BYTES };

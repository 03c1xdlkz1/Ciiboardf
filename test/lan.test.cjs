const assert = require("node:assert/strict");
const dgram = require("node:dgram");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createLanService, isPrivateAddress, safeFileName } = require("../lan.cjs");

test("validates private network addresses and sanitizes received file names", () => {
  assert.equal(isPrivateAddress("192.168.1.12"), true);
  assert.equal(isPrivateAddress("::ffff:127.0.0.1"), true);
  assert.equal(isPrivateAddress("8.8.8.8"), false);
  assert.equal(safeFileName("../../contract.pdf"), "contract.pdf");
  assert.equal(safeFileName("bad:name?.txt"), "bad_name_.txt");
});

test("receives LAN messages and files and serves an expiring local share code", async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "ciiboardf-test-"));
  const receivedMessages = [];
  const receivedFiles = [];
  const service = createLanService({
    httpPort: 0,
    discovery: false,
    onMessage: message => receivedMessages.push(message),
    onFile: async file => {
      receivedFiles.push({ name: file.fileName, data: await fs.readFile(file.temporaryPath) });
      await fs.rm(file.temporaryPath, { force: true });
      return { saved: true };
    }
  });

  test("announces this device to a LAN discovery request", async t => {
    const service = createLanService({ httpPort: 0 });
    const { port } = await service.start();
    const client = dgram.createSocket("udp4");
    t.after(async () => {
      client.close();
      await service.stop();
    });

    const announcement = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out waiting for LAN discovery response.")), 1500);
      client.on("message", message => {
        clearTimeout(timer);
        resolve(JSON.parse(message.toString("utf8")));
      });
      client.bind(0, () => {
        const request = Buffer.from(JSON.stringify({ type: "ciiboardf:discover", id: "test-client" }));
        client.send(request, 43199, "127.0.0.1");
      });
    });
    assert.equal(announcement.type, "ciiboardf:announce");
    assert.equal(announcement.port, port);
    assert.equal(announcement.id.length > 0, true);
  });
  t.after(async () => {
    await service.stop();
    await fs.rm(directory, { recursive: true, force: true });
  });

  const { port } = await service.start();
  const baseUrl = `http://127.0.0.1:${port}`;
  const hello = await fetch(`${baseUrl}/v1/hello`);
  assert.equal(hello.status, 200);
  assert.equal((await hello.json()).name, os.hostname().slice(0, 48));

  const message = await fetch(`${baseUrl}/v1/message`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "hello over LAN" })
  });
  assert.equal(message.status, 200);
  assert.equal(receivedMessages[0].text, "hello over LAN");

  const upload = await fetch(`${baseUrl}/v1/file`, {
    method: "POST",
    headers: { "x-file-name": encodeURIComponent("../../notes.txt"), "content-type": "application/octet-stream" },
    body: Buffer.from("shared file")
  });
  assert.equal(upload.status, 200);
  assert.equal(receivedFiles[0].name, "notes.txt");
  assert.equal(receivedFiles[0].data.toString(), "shared file");

  const sharedPath = path.join(directory, "share.txt");
  await fs.writeFile(sharedPath, "code download");
  const { code } = service.createShareCode(sharedPath);
  const download = await fetch(`${baseUrl}/v1/code/${code}`);
  assert.equal(download.status, 200);
  assert.equal(await download.text(), "code download");

  for (let attempt = 0; attempt < 9; attempt += 1) {
    await fetch(`${baseUrl}/v1/code/000000`);
  }
  const rateLimited = await fetch(`${baseUrl}/v1/code/000000`);
  assert.equal(rateLimited.status, 429);
});

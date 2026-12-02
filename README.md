# Ciiboardf Desktop

Ciiboardf is a standalone Electron desktop app for Windows.

## Run from source

Requires Node.js 22 or newer to build from source.

```bash
npm install
npm start
```

## Tests

```bash
npm test
```

## Build a portable Windows app

```bash
npm run build:win
```

The portable x64 executable is written to `release/Ciiboardf-<version>-Windows-x64.exe`.

## Working features

- Play local audio files and optionally load timestamped `.lrc` lyrics.
- Switch between dashboard and a compact, top-centered always-on-top island that expands on hover or click.
- Capture a real desktop region, annotate it, and save it as PNG.
- Opt in to text-only clipboard monitoring. History stays in memory and clears when the app closes.
- Discover other Ciiboardf instances on a private IPv4 LAN, send text/files directly, and create six-digit, ten-minute LAN share codes. The receiver chooses where to save incoming files.
- Add local notes, to-do items, bookmarks, contacts, and garden progress.
- Change the island's 11 visualizer themes and 7 skins. Use the virtual keyboard in English or with Vietnamese character keys.

LAN transfers are unencrypted and should only be used on a trusted private network. Both devices must run Ciiboardf; allow it through Windows Firewall on private networks if prompted. Code sharing is LAN-only, not an internet/cloud link.

The friend list and story are local UI data, not connected to a social/account backend. AI agent approval is only recorded in the UI and never executes commands. Music playback is from files on the device; there is no Spotify integration. PDF/Office tools, payments, and cloud-backed stories are not implemented.

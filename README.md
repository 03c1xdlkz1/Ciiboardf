# Ciiboardf Desktop

Ciiboardf is a Windows desktop prototype built with Electron. It opens as a standalone app window; it is not a hosted website.

## Run from source

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

## Build a portable Windows app

```bash
npm run build:win
```

The portable x64 executable is written to `release/Ciiboardf-1.0.0-Windows-x64.exe`.

The music, notes, clipboard, friends, garden, drop-zone and capture screens are interactive prototype features. Sharing to other devices and screenshot capture are simulated; they do not yet transfer data over a network or capture the Windows desktop.

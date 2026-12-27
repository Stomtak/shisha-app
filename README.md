<img src="assets/icon.svg" width="64" height="64" alt="">

# Shisha Diary

Offline-first, zero-backend PWA for tracking hookah tobaccos, mix recipes, coal & session timers, friend rating sharing, cloud sync, and MCP access for AI mix creation.

## Features

- **All / Tobaccos / Mixes menus**: unified catalog showing both tobaccos and mixes, plus dedicated views for each.
- **Stash Tracking Modes** (configurable in Settings):
  - **Checkmark mode**: simple In Stash / Out of Stock toggle.
  - **Grams mode**: track remaining grams per tobacco with quick `-15g` / `+25g` buttons and low-stock threshold.
- **Brand and flavor suggestions**: a built-in list fills in brand, line, leaf type and tags while you type. It is a plain file, [`src/data/tobaccos.json`](src/data/tobaccos.json), so adding a missing flavor is a one-line edit.
- **Age check and privacy**: asks visitors whether they are 18+ and remembers the answer in one cookie, `shisha_is_adult`. What is stored and who runs the site is in [`PrivacyModal.tsx`](src/components/PrivacyModal.tsx). **If you host your own copy, change `OPERATOR` there.**
- **Prepare a hookah**: a routine on the home screen leads you step by step, with a checklist, timers and a spin of what to smoke. Every step can be changed.
- **Sessions**: log a mix or tobacco with your own bowl and packing. Takes the grams out of your stash and can start a timer.
- **Stats**: your ratings, stash, sessions, mixes and how closely your ratings match your friends'.
- **Sharing a session**: a QR code or link brings a session into other people's diaries, with the name of who packed it. Nothing goes through a server, the session is in the link itself.
- **Only what you use**: turn off mixes, sessions, timers, stats or the preparation routine, on one device or on all of them. The data stays.
- **What should I smoke?**: spin a reel of everything in your stash. Higher ratings have better odds.
- **Grams per ingredient**: enter your bowl size on a mix and see how much of each tobacco to weigh.
- **Shopping list**: tobaccos that ran out or are running low, plus ingredients your mixes are missing.
- **Coal & Session Timers**:
  - Built-in and custom presets (Coal Heat-up, Bowl Warm-up -> Ashing chain, 15m/12m Coal Ashing loops).
  - **Repeat on Done**: alarm rings continuously until you click Done, then automatically starts the next round.
  - Web Audio synthesized alarm tones + vibration + Screen Wake Lock.
- **Portable Export & Friend Ratings**: export tobaccos/mixes as JSON and import friends' diaries either as friend ratings (keeping your own scores) or merged into your list.
- **Zero-Backend Cloud Auto-Sync**: Nextcloud / WebDAV, Google Drive (`drive.appdata` via GIS OAuth2; if you host the app yourself, enter your own Client ID), or Local Sync File (File System Access API for Syncthing / Nextcloud desktop / MCP).
- **MCP Server (`mcp/server.mjs`)**: lets an AI agent inspect your available stash and cook/save new mixes.

## Third-party models

Reading the text on photos of packs uses the PP-OCRv5 mobile models from [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) ([Apache License 2.0](src/assets/ocr/LICENSE)). They run in the browser. Photos only leave the device for your own sync storage, if you turn sync on.

## Development

With Deno (or npm/pnpm):

```sh
deno install
deno task dev
```

Build static files for GitHub Pages / Cloudflare Pages / Netlify:

```sh
deno task build
```

## MCP Server Setup

Connect any MCP client (Claude Desktop, Cursor, T3 Code) using a local synced JSON file:

```json
{
  "mcpServers": {
    "shisha-diary": {
      "command": "node",
      "args": ["/abs/path/to/shisha-app/mcp/server.mjs"],
      "env": {
        "SHISHA_DATA_FILE": "/abs/path/to/shisha-diary.json"
      }
    }
  }
}
```

Or connect directly to your Nextcloud WebDAV sync file:

```json
{
  "mcpServers": {
    "shisha-diary": {
      "command": "node",
      "args": ["/abs/path/to/shisha-app/mcp/server.mjs"],
      "env": {
        "SHISHA_WEBDAV_URL": "https://cloud.example.com/remote.php/dav/files/USER",
        "SHISHA_WEBDAV_USERNAME": "USER",
        "SHISHA_WEBDAV_PASSWORD": "APP_PASSWORD",
        "SHISHA_WEBDAV_PATH": "/ShishaApp/shisha-diary.json"
      }
    }
  }
}
```

What changed in each version is in the [changelog](CHANGELOG.md).

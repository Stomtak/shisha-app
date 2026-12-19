<img src="assets/icon.svg" width="64" height="64" alt="">

# Shisha Diary

Offline-first, zero-backend PWA for tracking hookah tobaccos, mix recipes, coal & session timers, friend rating sharing, cloud sync, and MCP access for AI mix creation.

## Features

- **All / Tobaccos / Mixes menus**: unified catalog showing both tobaccos and mixes, plus dedicated views for each.
- **Stash Tracking Modes** (configurable in Settings):
  - **Checkmark mode**: simple In Stash / Out of Stock toggle.
  - **Grams mode**: track remaining grams per tobacco with quick `-15g` / `+25g` buttons and low-stock threshold.
- **Coal & Session Timers**:
  - Built-in and custom presets (Coal Heat-up, Bowl Warm-up -> Ashing chain, 15m/12m Coal Ashing loops).
  - **Repeat on Done**: alarm rings continuously until you click Done, then automatically starts the next round.
  - Web Audio synthesized alarm tones + vibration + Screen Wake Lock.
- **Portable Export & Friend Ratings**: export tobaccos/mixes as JSON and import friends' diaries either as friend ratings (keeping your own scores) or merged into your list.
- **Zero-Backend Cloud Auto-Sync**: Nextcloud / WebDAV, Google Drive (`drive.appdata` via GIS OAuth2), or Local Sync File (File System Access API for Syncthing / Nextcloud desktop / MCP).
- **MCP Server (`mcp/server.mjs`)**: lets an AI agent inspect your available stash and cook/save new mixes.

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

# Changelog

What changed in each version of [Shisha Diary](https://tabak.stotak.cz). The version you are using is at the bottom of the sidebar, on a phone at the bottom of Settings.

## 0.4.8

*30 December 2026*

- Add an `In progress` between-step for chained and repeating timers so silencing an alarm or advancing early holds the next timer until you finish handling the coals and tap `Done`.

## 0.4.7.1

*29 December 2026*

- Add HTTP security response headers (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) to the Docker static server config (`sws.toml`) with zero server-side telemetry.

## 0.4.7

*29 December 2026*

- Expanded the built-in tobacco catalog (Overdose, Dogma, Duft, Trifecta Blonde, Hide Dark, plus expanded Nakhla, Nash, Hide Blonde and BlackBurn Shock flavors).
- Fixed catalog spelling errors and duplicates across 17 brands while keeping old spellings and Czech/EU pack names (including `BlackBurn Shock Green` → `Apple Shock` and `Hide Watermelo` → `Watermelio`) linked as aliases.

## 0.4.6

*27 December 2026*

- Render modals via a portal to `document.body` so dialogs opened from the sidebar footer (like Privacy and cookies) always appear above main page content such as the search bar.

## 0.4.5

*27 December 2026*

- Document all browser storage keys, cookies, IndexedDB stores, cache storage, Google Drive OAuth token, local sync file handle, and third-party cookies (Cloudflare, Google, Nextcloud) in Privacy and cookies (EN + CS), and reuse the shared `shisha-device-id` key for WebDAV sync.

## 0.4.4

*27 December 2026*

- Store WebDAV / Nextcloud sync in per-device files (`shisha-diary.<deviceId>.json`) merged on pull to avoid write-write lock conflicts, with ETag caching and automatic cleanup of orphaned peer files inactive for 6+ months.

## 0.4.3

*27 December 2026*

- Skip redundant cloud uploads when nothing changed during background sync and automatically retry Nextcloud WebDAV `423 Locked` responses with backoff.

## 0.4.2

*27 December 2026*

- Sync in-progress routine state across devices, including step completions, packed bowls and waiting timers.
- Sync active timers across devices: starting, adjusting, stopping or marking a timer Done updates your other devices automatically.
- Keep Google Drive sign-in saved across tab closes and reloads until Google's ~1 hour token expires, with sign-in status and a Sign out button in Sync & Share.

## 0.4.1

*27 December 2026*

- Routine steps can wait for other steps, or until a timer that a step started rings. Everything else can be done in any order. You set it for each step, also whether it can be skipped.
- Spin for a bowl: the gamba also picks which bowl to use, in the routine, in a new session and in mixes.
- Renamed the sidebar timer widget label from "Next Timer" to "Current Timer".

## 0.4.0

*27 December 2026*

**New**

- Share a session with a QR code or a link. Others add it to their own diary, rate it themselves and see who packed it. Ratings, notes and coal timers are not shared.
- Packed by: note the friend or lounge that packed a session. It doesn't come out of your stash.
- Pack several bowls in one routine. Each bowl gets its own session.
- Start later: a packed bowl waits on the first tab until you have coals for it.
- Type what you are smoking. Suggestions come from your stash first, then from all known tobaccos.
- 33 more brands and 940 more flavors, among them Everest, Holster, Smyrna, Revoshi, Taboo and Maridan. The list now has 110 brands and 4,301 flavors.
- This changelog.

**Changed**

- A new session starts right away. Tick "I already smoked it" to write one down afterwards.
- Your name is saved when you type it in Sync & Share.
- The shopping list says more clearly which mixes need a tobacco.

## 0.3.0

*27 December 2026*

**New**

- Turn off what you don't use: mixes, sessions, timers, stats or the preparation routine, on one device or on all of them. The data stays.
- Stats instead of the Taste tab: ratings, stash, sessions, mixes and friends.
- A running session shows its time and sets of coals, and asks for a rating when you end it.
- Photos are made smaller and synced to Google Drive, Nextcloud or the sync file.
- The sync file works on phones too, as a ZIP or through the share menu.
- Send your diary to another app from Export My Diary.

**Changed**

- Pack price and size moved to the main part of the tobacco form.
- The app remembers the chosen sync file after a reload.

## 0.2.2

*27 December 2026*

- Google Drive sync no longer needs your own Client ID on tabak.stotak.cz. You only sign in.
- A Client ID pasted from a chat app is cleaned up, and an incomplete one is pointed out.

## 0.2.1

*27 December 2026*

- Fixed Google Drive sync getting stuck on "Syncing" when the Google window was blocked or closed.
- Corrected the Google Drive setup guide.

## 0.2.0

*27 December 2026*

**New**

- Sessions with your own bowls, packing and automatic grams.
- A guided routine for preparing a hookah.
- Read a pack from a photo or its barcode. The photo is read on your device.
- Mixes: bowl drawings, versions, suggestions, substitutes, grams and price per bowl.
- Tobaccos: detailed ratings, rating history, duels, quick rating, want to try, comparing, brand browser and search by taste.
- Timers: chains that loop back, done early, step back, own sounds, spoken alarms and sharing by link.
- Undo after deleting.
- Privacy page and a guide for Google Drive sync.

**Changed**

- Sync keeps changes made while it runs and adds up grams used on several devices.

## 0.1.0

*19 to 26 December 2026*

- The first version: tobaccos, mixes, coal timers with alarms, ratings, and export for friends.
- Sync through Nextcloud, Google Drive or a local file, and access for AI agents.
- Timer chains that branch and keep running after a reload.
- A built-in list of 3,361 flavors from 77 brands.
- "What should I smoke?", the shopping list and the 18+ question.

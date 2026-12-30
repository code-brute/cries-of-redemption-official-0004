# Cries of Redemption — Obsidian & Ember PWA Documentation

## Architecture Overview
The Cries of Redemption web application is a responsive, installable Progressive Web App (PWA) built with a hybrid **Bulma 1.0 + Obsidian & Ember** design system (`style.css`) and zero-dependency literal JavaScript (`player.js`, `data-source.js`, `fan-auth.js`).

### Navigation & Views (`index.html`, `player.js`)
- **Mobile (`<= 768px`):** Sticky top app bar (`.pwa-header`), persistent docked mini-player (`.mini-player`), and fixed 4-slot bottom tab bar (`.pwa-bottom-nav`: Music, Videos, Band, Player).
- **Tablet & Desktop (`>= 769px`):** Bottom tab bar hides; top navigation links expand inline in `.desktop-nav-links`, and content grids scale via Bulma `columns is-multiline`.
- **Deep-Link Hash Compatibility:** `#home` and `#music` route to the Home & Music Hub; `#videos` routes to the Video Gallery; `#editorial`, `#press`, `#blog`, `#bio`, and `#photos` route to the Band Editorial view and automatically activate the matching segmented tab.

### Custom HTML5 Audio Engine (`window.corPlayer`)
- Replaces Plyr 3.7.8 with a native `<audio id="audio-player">` controller powering both the docked mini-player and the expandable full-screen **Interactive Audio Player** sheet (`#audio-player-sheet`).
- Supports track queue management, shuffle, repeat (`off` / `all` / `one`), scrubber seeking, `MM:SS` tabular-nums timestamps, album click-to-filter, Lyrics & Credits drawer (`#song-details-drawer`), and **Media Session API** lock-screen controls.
- Dispatches `cor:trackchange` custom events so `fan-auth.js` keeps the player's bookmark button synchronized with the fan's saved playlist.

### Data Layer & Fan Authentication (`data-source.js`, `fan-auth.js`)
- **Content Loading:** `loadSiteData()` reads live content from Supabase via `data-source.js` with automatic fallback to `band-data.json`, `videos-data.json`, `press-data.json`, and `blog-data.json`.
- **Fan Access:** Mailing list signup and passwordless Magic Link sign-in (`signInWithOtp`) are triggered via `#subscribe-modal`, syncing `user_playlists` with `localStorage` fallback.

### PWA & Service Worker (`site.webmanifest`, `sw.js`)
- `site.webmanifest` configures standalone installation with Obsidian `#090A0C` theme/background colors and 192px/512px icons.
- `sw.js` (`cor-pwa-shell-v1`) uses cache-first for static app shell assets, network-first with cache fallback for local `*.json` data, and bypasses Supabase API calls, YouTube embeds, and large `.wav`/`.mp3` audio streams.

## Automated Verification
Run syntax and invariant checks with:
```powershell
node --check player.js; node --check fan-auth.js; node --check sw.js; node tests/verify-pwa.js
```

# OutLawZ Radio Studio

<p align="center">
  <img src="public/assets/outlawz/outlawz-cosmic-gold.jpg" alt="OutLawZ Radio Studio Emblem" width="168" />
</p>

<p align="center">
  <strong>Stream live dance radio, record ID3-tagged MP3s or 1080p60 reactive visualizer videos with 3-layer beat spectrums and sparkling studio effects, and schedule posts across TikTok, YouTube, Instagram, Facebook, and X.</strong>
</p>

![OutLawZ Radio Studio Preview](public/assets/outlawz/release-hud-preview.png)

---

## New Emblem & Theme Collection

| Crimson Turbine | Arctic HUD Reactor | Emerald Crown | Violet Crown | Vaporwave Grid | Royal Jewel |
|---|---|---|---|---|---|
| ![Crimson Turbine](public/assets/outlawz/outlawz-crimson-turbine.jpg) | ![Arctic HUD](public/assets/outlawz/outlawz-arctic-hud.jpg) | ![Emerald Crown](public/assets/outlawz/outlawz-emerald-crown.jpg) | ![Violet Crown](public/assets/outlawz/outlawz-violet-crown.jpg) | ![Vaporwave Grid](public/assets/outlawz/outlawz-vaporwave-grid.jpg) | ![Royal Jewel](public/assets/outlawz/outlawz-royal-crest.jpg) |

- **7 Synchronized Studio Themes**: Amber Gold, Arctic Cyan, Violet Crown, Crimson Turbine, Emerald Cyber, Vaporwave Grid, and Royal Jewel.
- **Auto-Match Theme & Lights**: Selecting any themed OutLawZ emblem can automatically apply its paired UI palette, lighting preset, and sparkle accents.
- **10+ Lighting Presets**: Cyber RGB, Rack Amber, Neon Cyan, Synth Pink, Emerald, Tron LED, Disco Strobe, Crimson Spark, Vaporwave Prism, and Royal Gold.

---

## Core Capabilities

### 1. Live 1080p60 Studio Visualizer & Sparkling FX Engine
- **3-Layer Beat-Assigned Equal Mirror Spectrum**: Sub-Bass (`L1 KICK`), Midrange (`L2 GROOVE`), and Highs (`L3 SHIMMER`) rendered with dual-equal or 3D-tunnel mirror symmetry.
- **Beat-Reactive Sparkling Elements**: Twinkling 4-point star glints, bursting embers/sparks around the rotating emblem rim, corner lens flares, and drifting ambient stardust synced to audio transients (toggleable via `SPARKS`).
- **4-Edge Chasing LED Rails & Tron Environment**: Synchronized horizontal top/bottom and vertical left/right perimeter LED rails plus sweeping club beams and perspective Tron floor grid.
- **Subwoofer Disc Pump**: Counter-rotating turntable disc scales rhythmically with bass kick energy inside an expanded radial mirror halo.

### 2. Stream Capture, Live Metadata & ID3v2.3 Tagging
- **Audio & 1080p Video Capture**: Direct-to-disk MP3 recording (`showSaveFilePicker`) or in-memory MP3 with embedded ID3v2.3 metadata & album art, plus 1920×1080 60 FPS WebM/MP4 canvas video capture.
- **Smart Track Naming**: Song-first filename formatting (`Track Title - Artist [HHMMSS].mp3`) with inline rename and tag editing in the Vault.
- **Live Icecast / ICY Metadata**: Automatic song title, artist, and multi-stage iTunes/Deezer album art lookup with server-side SSRF-safe artwork embedding.
- **AudioWorklet AGC & Scheduler**: Transparent RMS loudness normalization, brickwall limiter, auto-split per song, and timed start/stop recording windows.

### 3. Buffer-Style Social Publish Studio
- **Single or Multi-Song Selection**: Preview archived MP3s and 1080p videos inline before publishing.
- **Editable Tags & Platform Templates**: Built-in and custom templates for **TikTok**, **YouTube**, **Facebook**, **Instagram Reels**, **X / Twitter**, and **Buffer / Webhooks**.
- **SSRF-Safe Server Dispatch**: Server RPC endpoints validate external HTTPS endpoints and test credentials without exposing tokens to the browser.

---

## Deploying to Vercel

This project uses **TanStack Start + Vite + Nitro (`preset: "vercel"`)** and is preconfigured via `vercel.json`.

### Option A: GitHub → Vercel (Recommended)
1. Push this repository to GitHub (includes CI workflow, issue/PR templates, Dependabot, MIT license, and `.env.example`).
2. Import the repository in the **Vercel Dashboard** — `vercel.json` configures the install command, build command (`npm run build`), security headers, and icon/manifest caching automatically.
3. *(Optional)* Add Social Publish API credentials in **Vercel Project Settings → Environment Variables** (see [`.env.example`](./.env.example)):
   - `TIKTOK_ACCESS_TOKEN`
   - `YOUTUBE_ACCESS_TOKEN`
   - `META_PAGE_ACCESS_TOKEN`
   - `INSTAGRAM_ACCESS_TOKEN`
   - `X_BEARER_TOKEN`
   - `BUFFER_WEBHOOK_URL`

### Option B: Vercel CLI
```bash
npm install
npm run typecheck
npm run lint
npm run build
npx vercel --prod
```

---

## Local Development

```bash
npm install
npm run dev        # Starts dev server on http://localhost:3000
npm run typecheck  # TypeScript check
npm run lint       # ESLint check
npm run build      # Production Vite + Nitro (Vercel) build
```

See [RELEASE.md](./RELEASE.md) for release notes and [CONTRIBUTING.md](./CONTRIBUTING.md) for contribution guidelines. Licensed under the [MIT License](./LICENSE).

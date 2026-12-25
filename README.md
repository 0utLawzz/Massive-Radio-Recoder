# OutLawZ Radio Studio

<p align="center">
  <img src="public/assets/outlawz/outlawz-cosmic-gold.jpg" alt="OutLawZ Radio Studio Emblem" width="168" />
</p>

<p align="center">
  <strong>Monitor authorized audio feeds, capture ID3-tagged MP3s or reactive visualizer videos, and use the local production worker to record, render, hold, and upload approved videos privately to YouTube.</strong>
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

### 3. Social Metadata Studio & Local Production Queue
- **Single or Multi-Song Selection**: Preview archived MP3s and 1080p videos inline before publishing.
- **Editable Tags & Platform Templates**: Built-in and custom templates for **TikTok**, **YouTube**, **Facebook**, **Instagram Reels**, **X / Twitter**, and **Buffer / Webhooks**.
- **Metadata preparation only**: the browser Social Studio prepares captions and tags; it does not claim a metadata-only request uploaded a video. Actual uploads run from the local production worker.
- **Local Production Queue**: Manual recording or daily/one-time schedules, automatic MP4 H.264/AAC rendering, supplied or original OutLawZ cover, metadata, captions and durable Ready queue. Optional private YouTube uploader uses a configured server-side access token and confirms the returned video ID.

---

## Production Worker (recommended for real recording and scheduling)

**Windows:** Install Node.js 22+ and FFmpeg/FFprobe, then double-click [`production/Start-OutLawZ-Production.cmd`](production/Start-OutLawZ-Production.cmd). It opens the local worker at http://127.0.0.1:8787. On Linux or macOS, run `npm run production:worker`. No npm dependencies or Vercel account are required for this worker.

1. Select an existing audio/video file or enter your own authorized feed URL. Confirm that you have permission to capture and publish it.
2. Enter title, artist, station, description and tags (optional local cover); choose **Record now** or a start time and optional **Repeat daily**.
3. Choose **Hold complete video for review** (default) or **Upload to connected YouTube channel (private)**. The worker automatically captures, renders and verifies a 1920×1080 MP4, then saves the video, JPEG cover, JSON metadata and copy-ready caption in `radio-output/<job-id>/`.
4. Open the Ready queue to preview/download each artifact. YouTube uploads require a deliberately configured `YOUTUBE_ACCESS_TOKEN` with `youtube.upload` scope; the connected channel receives a **private** video, and the queue stores its returned video ID. A failed or uncertain upload is flagged for review, not retried automatically. For other networks, use the MP4, cover and caption with the network's own upload tool.

The browser deck and original reactive visualizer remain available. Export a visualizer take from the Vault and select that file in the worker to render it to MP4. The worker also creates an audio-reactive waveform over your selected cover from an audio-only input. It stays running if the browser closes, but the PC must remain powered and connected for live capture. Power loss marks interrupted recordings for review; saved raw captures can be rendered again. Missed schedules are reported rather than silently started late. Keep the worker local; it does not belong on a Vercel serverless function. The worker does not record preset commercial radio stations by default and does not infer permission from public availability.

`OUTLAWZ_OUTPUT` changes the output folder; `OUTLAWZ_PORT` changes the local port. Set `FFMPEG_PATH` and `FFPROBE_PATH` if they are not on PATH. Never put credentials in the repository. YouTube access tokens can expire and must be refreshed or replaced independently. [Official YouTube upload documentation](https://developers.google.com/youtube/data/guides/using_resumable_upload_protocol).

**Verification:** `node --test production/worker.test.mjs` uses synthetic silence and test-pattern video only, including a local simulated feed, timed capture, manual stop, MP4 verification, metadata, persistence, and held state without a YouTube token. No commercial broadcast or live social upload is used in the test.

## Deploying to Vercel

This project uses **TanStack Start + Vite + Nitro (`preset: "vercel"`)** and is preconfigured via `vercel.json`.

### Option A: GitHub → Vercel (Recommended)
1. Push this repository to GitHub (includes CI workflow, issue/PR templates, Dependabot, MIT license, and `.env.example`).
2. Import the repository in the **Vercel Dashboard** — `vercel.json` configures the install command, build command (`npm run build`), security headers, and icon/manifest caching automatically.
3. *(Optional)* The legacy metadata profile UI can inspect configuration. **Do not configure upload credentials on a public Vercel deployment**; real upload runs on the local Production Worker. Legacy variable names are listed for reference ([`.env.example`](./.env.example)):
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

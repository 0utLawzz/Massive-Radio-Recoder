# Massive Radio Recorder — OutLawZ Cyber Studio & 1080p Broadcast Deck

<p align="center">
  <img src="public/assets/outlawz/outlawz-emblem-ring.png" alt="OutLawZ Emblem" width="160" />
</p>

A dark technical rack-mount browser radio player, direct MP3 stream recorder, Full HD (1920×1080 60 FPS) beat-reactive video studio, and Buffer-style multi-platform Social Publish scheduler — built with React 19, TypeScript, TanStack Start, Web Audio API, D3.js Canvas 2D, IndexedDB, and Nitro (Vercel preset).

![OutLawZ Live 3-Layer Equal Mirror Studio](public/assets/outlawz/release-hud-preview.png)

---

## Visual Studio & Brand Showcase

| Tron Neon HUD | Nixie Cosmos HUD | Orbital Chrome | Retro Arcade & BeatBox |
|---|---|---|---|
| ![Tron HUD](public/assets/outlawz/outlawz-tron-magenta.jpg) | ![Nixie HUD](public/assets/outlawz/outlawz-nixie-cyan.jpg) | ![Orbital Chrome](public/assets/outlawz/outlawz-orbital-chrome.jpg) | ![Arcade BeatBox](public/assets/outlawz/outlawz-arcade-beatbox.jpg) |

---

## Core Capabilities

### 1. 3-Layer Beat-Assigned Equal Mirror Spectrum & LED Light Tron
- **3-Layer Beat Engine**:
  - **Layer 1 (`L1 KICK`)**: Sub-Bass (`20–120 Hz`) synced to downbeat kick impulse.
  - **Layer 2 (`L2 GROOVE`)**: Midrange (`120 Hz–4 kHz`) synced to off-beat groove/snare energy.
  - **Layer 3 (`L3 SHIMMER`)**: Highs (`4–16 kHz`) synced to 16th-note hi-hat sparkle & mirror peak-hold caps.
- **Equal Mirror & 3D Tunnel Symmetry**:
  - Switch between **Equal Dual** (identical top & bottom amplitudes) and **3D Tunnel** (center-outward symmetric fold + perspective glow).
  - Real-time controls for **Bar Thickness (`0.40x–1.65x`)** and **Line/Bar Shapes** (`Bars`, `Rounded`, `LED Blocks`, `Neon Lines`, `Mirror Wave`).
- **Beat-Synced Turntable + Revolving Halo**:
  - Vinyl platter counter-rotates smoothly with live BPM kick pulse scaling while the surrounding 96-band frequency ring revolves in the opposite direction.
- **LED Light Tron & Disco Club Environment**:
  - **LED LIGHT TRON** mode with 3D perspective neon corridor rails & target reticle.
  - Toggleable **DISCO + TRON ENV** adding sweeping truss club spotlights, scrolling Tron floor grid, and beat-reactive bokeh.
  - **Studio Lighting Controller** with intensity, cyber glow, and presets (`Cyber RGB`, `Rack Amber`, `Neon Cyan`, `Synth Pink`, `Emerald`, `Tron LED`, `Disco Strobe`).

### 2. High-Fidelity Stream Capture & Audio Stabilization
- **Audio & 1080p60 Video Recording**: Direct-to-disk MP3 capture (`showSaveFilePicker`) or in-memory ID3v2.3 tagged MP3 + embedded album art, plus 1920×1080 60 FPS WebM/MP4 canvas video recording.
- **Auto-Split Per Song & Scheduler**: Automatically split recordings on Icecast track changes straight into IndexedDB Vault and/or attached local folders, or schedule timed start/stop windows.
- **AudioWorklet Auto-Gain Control (AGC)**: Transparent RMS loudness normalization + brickwall limiter isolated from speaker monitor volume (`Space` Play/Pause, `M` Mute, `R` Audio/Video).

### 3. Buffer-Style Social Publish Studio (`SOCIAL PUBLISH` Tab)
- **Song & Video Selector**: Pick one or multiple archived MP3s / 1080p videos with inline playback preview.
- **Complete Tag Inspector & Editor**: View and edit title, artist, station, BPM, runtime, lighting preset, visualizer mode, cue sheet track marks, and `#hashtags`.
- **Posting Templates & Multi-Channel Queue**: Built-in & custom templates for **TikTok**, **YouTube**, **Facebook**, **Instagram Reels**, **X / Twitter**, and **Buffer / Webhooks**, with live character counters, quick schedule slots, and automated due-post execution.
- **API Setup Guide & SSRF-Safe Server Dispatch**: Step-by-step setup guides and live webhook/token testing via TanStack Start RPC (`src/lib/social-publish.fn.ts`).

---

## Deploying to Vercel

This project uses `@tanstack/react-start` + Vite + Nitro (`preset: "vercel"` in `vite.config.ts`).

### Option A: Deploy via Vercel CLI
```bash
npm install
npm run typecheck
npm run build
npx vercel --prod
```

### Option B: Connect GitHub Repository to Vercel
1. Push your repository to GitHub (includes `.github/workflows/ci.yml` for automated CI).
2. Import the repository in the Vercel Dashboard — `vercel.json` is preconfigured with `installCommand` and `buildCommand: "npm run build"`.
3. *(Optional)* Add Social Publish API tokens in **Vercel Project Settings → Environment Variables** (see `.env.example`):
   - `TIKTOK_ACCESS_TOKEN`
   - `YOUTUBE_ACCESS_TOKEN`
   - `META_PAGE_ACCESS_TOKEN`
   - `INSTAGRAM_ACCESS_TOKEN`
   - `X_BEARER_TOKEN`
   - `BUFFER_WEBHOOK_URL`

---

## Local Development

```bash
# Install dependencies
npm install

# Run development server (port 3000)
npm run dev

# Typecheck, lint, and production build
npm run typecheck
npm run lint
npm run build
```

See [RELEASE.md](./RELEASE.md) for full v2.0.0 release notes.

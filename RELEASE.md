# Release v2.0.0 — OutLawZ Studio Edition (3-Layer Beat Spectrum, LED Light Tron & Social Publish Studio)

<p align="center">
  <img src="public/assets/outlawz/outlawz-emblem-ring.png" alt="OutLawZ Official Emblem" width="180" />
</p>

## Highlights in v2.0.0

### 1. 3-Layer Beat-Assigned Equal Mirror Spectrum & Custom Geometry
- **Three Beat-Synced Frequency Layers**:
  - **Layer 1 (`L1 KICK`)**: Sub-Bass (`20–120 Hz`) locked to downbeat kick impulse.
  - **Layer 2 (`L2 GROOVE`)**: Midrange (`120 Hz–4 kHz`) locked to off-beat groove/snare bounce.
  - **Layer 3 (`L3 SHIMMER`)**: Highs (`4–16 kHz`) locked to 16th-note hi-hat sparkle & equal peak-hold caps.
- **Equal Mirror & 3D Tunnel Modes**: Strictly equal top & bottom bar heights (`EQUAL DUAL`) or center-outward **3D Tunnel Symmetry** (`3D TUNNEL`) across both the main analyzer and the rotating turntable halo.
- **Live Controls**: Adjust bar **Thickness (`0.40x–1.65x`)** and switch shapes live between **Bars**, **Rounded**, **LED Blocks**, **Neon Lines**, and **Mirror Wave**.

![OutLawZ Live Equal-Mirror HUD](public/assets/outlawz/release-hud-preview.png)

### 2. Advanced LED Light Tron Vision & Disco Environment
- **LED LIGHT TRON Mode**: 3D perspective cyan/magenta light-cycle corridor with beat-reactive horizon rails, central Tron target reticle, and mirrored LED columns.
- **Disco Club Environment (`DISCO + TRON ENV`)**: Overhead sweeping club truss spotlights, scrolling Tron 3D floor grid, and mirror-ball bokeh particles synced to detected BPM.
- **New Lighting Presets**: Added **Tron LED** and **Disco Strobe** alongside Cyber RGB, Rack Amber, Neon Cyan, Synth Pink, and Emerald.

| Tron Neon HUD | Nixie Cosmos Studio | Retro Arcade BeatBox |
|---|---|---|
| ![Tron HUD](public/assets/outlawz/outlawz-tron-magenta.jpg) | ![Nixie HUD](public/assets/outlawz/outlawz-nixie-cyan.jpg) | ![Arcade HUD](public/assets/outlawz/outlawz-arcade-beatbox.jpg) |

### 3. Buffer-Style Social Publish & Schedule Studio
- Dedicated **`SOCIAL PUBLISH`** workspace tab with inline audio/1080p video playback, single or multi-song selection, and complete **Recording Tag Inspector** (ID3 tags, BPM, cue track marks, studio presets, and editable `#hashtags`).
- **Posting Templates & Channels**: Pre-built & custom templates for **TikTok**, **YouTube 1080p**, **Facebook**, **Instagram Reels**, **X / Twitter**, and **Buffer Multi-Network Queue**.
- **Server-Side SSRF-Protected API Dispatch**: TanStack Start RPC actions (`src/lib/social-publish.fn.ts` & `.server.ts`) validate HTTPS endpoints against private IPs and support immediate dispatch, scheduled queue execution, and JSON publish bundles.

### 4. Brand Icons, Wallpapers & Vercel Deployment Ready
- Updated PWA app icons (`public/pwa-192.png`, `public/pwa-512.png`, `public/apple-touch-icon.png`, `public/favicon.ico`, `public/favicon.svg`) and OpenGraph share card (`public/og.jpg`) built from the **OutLawZ Official Ring Emblem**.
- Added 6 one-click **OutLawZ HUD Wallpapers** and emblem presets under Settings.
- Preconfigured `vercel.json` + Nitro Vercel preset + GitHub Actions CI (`.github/workflows/ci.yml`).

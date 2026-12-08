# FrameScale Photo Studio (Web)

**100% on-device AI photo upscaling, Before/After inspection, and real-time WebGL2 color grading — running entirely in the browser with zero API keys, zero cloud uploads, and zero GPU servers.**

Built as a modular **Backend Engine + Frontend UI** workspace designed to deploy statically on **Vercel** and port cleanly to **React Native (Android / iOS)** in the future.

---

## Credits & Development Reference

This project was developed as an independent **Web Photo Upscaler & Editor** inspired by and adapted from architectural ideas in the following open-source projects:

- **[seldin-puce/framescale](https://github.com/seldin-puce/framescale)** — The original open-source desktop AI video upscaler (Tauri 2 + Rust + `ncnn`). While FrameScale Desktop focuses on video pipelines, this repository uses it as a foundational engineering reference—specifically adapting its **OOM-safe overlapping tile controller** (`192px` tiles with `16px` overlap and automatic tile-size recovery) and clean separation between the UI and processing engine into a standalone, browser-native photo studio.
- **Visual & Motion Inspiration** — Architectural dark/light HUD aesthetics, sharp `0px` hairline grids, and GSAP ScrollTrigger motion choreography inspired by [ArtCraft](https://getartcraft.com/).
- **Open-Source AI Models & Runtimes:**
  - **[Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN)** (`General v3` & `AnimeVideo v3`, BSD-3-Clause) — Super-resolution & denoising models exported to ONNX.
  - **[ONNX Runtime Web](https://onnxruntime.ai/)** (MIT) — Local browser inference via **WebGPU** with automatic **WASM SIMD** fallback.
  - **[MediaPipe Face Landmarker](https://developers.google.com/mediapipe/solutions/vision/face_landmarker)** (Apache-2.0) — 468-point facial landmark mesh for precision face-skin masking.

---

## Features

### 1. On-Device AI Photo Upscaling (`×2`, `×4`, `×6`, `×8`)
- Runs **Real-ESRGAN General v3** (photos & portraits) and **Real-ESRGAN Anime v3** (illustrations & line art) inside a dedicated **Web Worker**.
- Automatic **WebGPU → WASM SIMD** fallback and **NHWC / NCHW** tensor layout handling.
- Overlapping tile stitching (`16px` padding) with automatic tile-size halving on GPU OOM and a safe `8192px` texture cap for `×6` and `×8` modes.
- Persistent browser caching via the `Cache API`.

### 2. Interactive Before / After Comparison
- Pixel-aligned split slider supporting mouse drag, touch gestures, keyboard arrows, and `FIT / 150%` zoom.
- Direct **Download** or one-click transition into the **Photo Editor** without re-running AI inference.

### 3. Real-Time WebGL2 Photo Editor (VSCO-Style)
- **15 Procedural 3D LUT Film Presets** (`A4`, `A6`, `C1`, `C8`, `E2`, `F2`, `G3`, `HB2`, `K3`, `M5`, `P5`, `S2`, `T1`, `B1`, `B5`) with intensity slider.
- **Non-Destructive Tone & Color Grading** at 60fps: Exposure, Contrast, Highlights, Shadows, Saturation, Vibrance, Warmth, Tint, Sharpness/Clarity, Vignette, Film Fade, and Analog Grain.
- **MediaPipe Face-Masked Skin Smoothing:** Detects up to 5 faces via 468-point landmarks, builds a feathered facial skin mask that protects eyes, eyebrows, lips, hair, and background, and applies a 5×5 edge-preserving bilateral filter in WebGL2.
- **Full-Resolution Export:** Renders the exact shader recipe + face mask onto the full upscaled resolution and exports to **PNG**, **JPG**, or **WebP**.
- **Mobile-First Responsive Editor:** Pinned live photo preview on top with tabbed touch controls (`LUT · TONE · COLOR · SKIN · SAVE`) underneath.

---

## Project Structure

```text
.
├── backend/                 # @framescale/photo-backend (framework-agnostic engine & state)
│   └── src/
│       ├── types.ts         # Shared contracts (Web & React Native ready)
│       ├── modelManager.ts  # Model registry & Cache API persistence
│       ├── tiling.ts        # Overlapping tile splitter, stitcher & OOM recovery
│       ├── ai.worker.ts     # ONNX Runtime Web worker (WebGPU / WASM)
│       ├── enhanceOrchestrator.ts
│       ├── faceMask.ts      # MediaPipe 468-landmark feathered face skin mask
│       ├── lutPresets.ts    # 15 procedural 17x17x17 3D LUT presets
│       ├── webglEditor.ts   # WebGL2 fragment shader & full-res exporter
│       └── store/sessionStore.ts
├── frontend/                # @framescale/photo-frontend (React + Tailwind v4 + GSAP)
│   ├── public/models/       # Bundled .onnx & face_landmarker.task weights
│   └── src/
│       ├── components/      # Navbar, OrbitalCanvas, ScrollRuler, CompareSlider
│       ├── screens/         # Dashboard, Processing, Compare, Editor
│       └── styles/artcraft.css
├── scripts/copy-wasm.mjs    # Syncs ONNX & MediaPipe WASM runtime files on install/build
└── vercel.json              # Static deployment config with COOP/COEP headers
```

---

## Local Development

**Requirements:** Node.js `>= 22` and `pnpm`.

```bash
pnpm install
pnpm dev
```

Open `http://localhost:5173`.

### Useful Commands

```bash
pnpm typecheck      # TypeScript check across backend & frontend
pnpm test:backend   # Run Vitest unit tests for tiling, LUTs & store
pnpm build          # Sync WASM assets & build production bundle
```

---

## Deploying to Vercel

This repository includes a pre-configured `vercel.json` with `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers enabled for multi-threaded WASM fallback:

1. Import this repository in **Vercel**.
2. Keep the default settings (`pnpm install`, `pnpm build`, output directory `frontend/dist`).
3. Deploy — no environment variables or API keys are required.

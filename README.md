<div align="center">

# Fluxo

**Local-first dual-deck DJ workstation and autonomous music-mixing engine for Windows.**

[![Windows x64](https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011%20x64-18181B?style=flat-square&logo=windows)](https://microsoft.com/windows)
[![Electron + React 19](https://img.shields.io/badge/Stack-Electron%2034%20%C2%B7%20React%2019%20%C2%B7%20Web%20Audio-18181B?style=flat-square)](package.json)
[![Local-First](https://img.shields.io/badge/Privacy-100%25%20Local--First-18181B?style=flat-square)](SECURITY.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-18181B?style=flat-square)](LICENSE)

</div>

---

Fluxo combines a 32-bit floating-point Web Audio dual-deck engine, progressive multi-tier track analysis, and hands-free autonomous set planning in a matte hardware-console desktop interface. Everything runs locally on your machine with SQLite persistence, zero cloud dependencies, and zero telemetry.

---

## Playback & Mixing Modes

| Mode | Purpose | Key Capabilities |
| :--- | :--- | :--- |
| **Auto DJ** | Hands-free continuous sets | Autonomous library discovery, energy-arc planning, harmonic/BPM matching, track locking & reordering, 1-click **Mix now** transitions, and safe studio takeover. |
| **DJ Studio** | Manual & assisted live mixing | Dual decks (`Deck A` / `Deck B`), scrolling waveforms, 3-band Linkwitz-Riley EQ, sweep filters, pitch bend, beat sync, 8 hot cues, beat loops, echo/flanger FX, and 4-stem isolation. |
| **Music Library** | Local crate browser | Fast recursive folder scanning, ID3 metadata & cover art extraction, instant search, and Camelot/BPM sorting backed by SQLite (WAL mode). |
| **YouTube Music** | Stream extraction & caching | Local `yt-dlp` + FFmpeg audio extraction and playlist batch downloads cached to disk for full DSP parity. |

---

## Core Architecture

```
Operating System (Windows WASAPI · Local Filesystem · yt-dlp / FFmpeg)
   │
   ▼
Electron Main Process (src/main/)
   ├── better-sqlite3 (WAL mode, indexed tracks, analyses, cue points, play history)
   ├── LibraryManager & MetadataExtractor
   ├── AnalysisPipeline & WorkerPool (node:worker_threads)
   ├── StemSeparationManager & FFmpegEncoder
   └── LocalFileProvider & YouTubeAudioExtractorProvider
   │
   ▼  Typed IPC Bridge (contextIsolation: true)
Electron Renderer Process (src/renderer/)
   ├── React 19 UI (Hardware-console surface system, Space Grotesk + Inter + JetBrains Mono)
   └── Web Audio DSP Graph (AudioEngine, DeckEngine A/B, IsolatorEQ, MasterBus Limiter)
```

### Audio & Analysis Pipeline

- **32-Bit Float Web Audio Graph**: Runs at native WASAPI sample rates (`44.1 kHz` / `48 kHz`) with configurable buffer sizes (`128`–`1024` samples) and a `-0.5 dBFS` lookahead brickwall peak limiter on the master bus.
- **Linkwitz-Riley LR4 Isolator EQ**: 24 dB/octave crossovers at `250 Hz` and `2500 Hz` with full band kill.
- **Multi-Tier Analysis**:
  - **Fast Tier**: 256-bucket binary `.peaks` waveform envelopes and RMS loudness (`< 1s`).
  - **Deep Tier**: STFT spectral flux BPM & downbeat grid estimation, 12-bin HPCP harmonic key classification mapped to Camelot notation (`1A`–`12B`), ITU-R BS.1770 LUFS loudness, and structural cue estimation.
- **Transition Engine**: Supports `smooth_blend`, `bass_swap`, `filter_sweep`, `echo_out`, and `drop_cut`, with automatic phrase-aligned fallback if deep analysis or stems are unavailable.
- **4-Stem Isolation**: Offline stem caching (`_vocals.wav` / `_instrumental.wav`) with real-time mute, solo, and independent faders.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| <kbd>Space</kbd> | Play / Pause active deck |
| <kbd>Shift</kbd> + <kbd>→</kbd> | Trigger immediate transition |
| <kbd>1</kbd> – <kbd>8</kbd> | Jump to hot cue pad `1`–`8` |
| <kbd>L</kbd> | Toggle beat loop |
| <kbd>M</kbd> | Mute active deck |
| <kbd>S</kbd> | Solo vocal stem |
| <kbd>?</kbd> | Open keyboard shortcuts reference |
| <kbd>Esc</kbd> | Close active modal |

---

## Development

### Prerequisites

- **Node.js** `>= 20` and **npm** `>= 10`
- **Windows 10 / 11 x64** (C++ build tools for `better-sqlite3`)
- **FFmpeg** (bundled in `resources/bin/ffmpeg.exe` or available on `PATH`)

### Commands

```powershell
# Install dependencies
npm install

# Start Vite + Electron in development mode
# (Set OPEN_DEVTOOLS=1 if you want Chromium DevTools attached on launch)
npm run dev

# Type-check and build production bundles
npm run build

# Run the Vitest suite
npm test

# Package Windows installers
npm run package:dir       # Unpacked build
npm run package:portable  # Standalone portable .exe
npm run package:nsis      # Windows NSIS installer
```

---

## Privacy & Security

Fluxo is 100% local-first: no telemetry, no analytics, and no remote account requirements. External tools (`yt-dlp`, `ffmpeg`) are invoked via validated argument arrays without shell interpolation. See [SECURITY.md](SECURITY.md) for details.

## License

Licensed under the [MIT License](LICENSE). Bundled FFmpeg binaries are distributed under the [GNU LGPL v2.1](resources/bin/LICENSE-LGPL.txt).

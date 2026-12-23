# Awaaz

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![React](https://img.shields.io/badge/React-18-20232A.svg?logo=react&logoColor=61DAFB)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6.svg?logo=typescript&logoColor=white)](package.json)
[![WebRTC](https://img.shields.io/badge/Audio-WebRTC_%2B_Web_Audio_API-brightgreen.svg)](docs/05-audio-dsp-spec.md)

**Awaaz** is an open-source, browser-native AI voice and audio studio. All DSP morphing, acoustic analysis, and peer-to-peer rooms run directly in your browser with zero audio sent to a backend server.

---

## What Awaaz Includes

- **Voice Morph Studio (`Studio`):** Real-time microphone morphing (RubberBand WASM AudioWorklet + Tone.js fallback), 3-band formant VTL scaling, Robot/Radio/character presets, input device switching, pre-gain/makeup trim with live clip metering, WebM/Opus recording, and offline file morphing with 16-bit PCM WAV export.
- **Disguise & Vocal Calibration (`Studio` / `Analyze`):** Headphone-safe mask auditioning, 15-second baseline telemetry calibration (YIN pitch, jitter, shimmer, HNR), and output level gain staging.
- **DSP & Multiplayer Core (In Repo):** Voice Twin acoustic profiler (`src/audio/morph/matcher.ts`), PeerJS/WebRTC mesh (`src/net/`), host-authoritative Lie Detector Arena FSM (`src/game/`), and real-time Polygraph HUD (`src/ui/hud/`).
- **Local-First Persistence:** Typed IndexedDB store (`src/shared/storage/awaazDb.ts`) for recordings, recipes, clips, and projects.

> **Disclaimer:** Voice Twin matching is an acoustic profile matcher, not biometric voice cloning. Vocal stress telemetry is an experimental acoustic indicator, not a scientific lie detector.

---

## Quickstart

```bash
git clone https://github.com/Inkesk-Dozing/Awaaz.git
cd Awaaz
npm install
npm run dev
```

Run checks and build:

```bash
npm run typecheck
npm run lint
npm test
npx vite build --base=/Awaaz/
```

---

## Architecture Overview

```mermaid
flowchart LR
    Mic["Mic / Uploaded File"] --> ACM["AudioContextManager"]
    ACM --> Morph["MorphChain + OutputStage"]
    ACM --> DSP["YIN / Jitter / Shimmer / VAD"]
    Morph --> Out["Monitor / WAV Export / PeerNet WebRTC"]
    Out --> IDB["IndexedDB (awaazDb)"]
```

---

## Documentation

Full specifications live in [`docs/`](docs/README.md):

| Doc | Topic |
| :--- | :--- |
| [Product overview](docs/01-product-overview.md) | Vision, pillars, framing |
| [Features](docs/02-features.md) | Master feature scope |
| [Roadmap](docs/03-roadmap.md) | Phase-wise plan and v2 studio status |
| [Architecture](docs/04-architecture.md) | Modules, graphs, data flow |
| [DSP spec](docs/05-audio-dsp-spec.md) | Morph and polygraph algorithms |
| [Networking](docs/06-multiplayer-net.md) | WebRTC, TURN, protocol |
| [Game design](docs/07-game-design.md) | Loop, roles, scoring |
| [Testing](docs/08-testing-strategy.md) | Unit tests and benchmarks |
| [Deploy & cost](docs/09-deployment-and-cost.md) | Zero-cost static hosting |
| [Output calibration](docs/11-voice-output-calibration.md) | Broadcast mastering and gain staging |

---

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, project layout, and PR guidelines.

## Tech Stack

Vite, React 18, TypeScript, Tone.js, RubberBand WASM, PeerJS, Zustand, and Vitest. Designed for zero-cost static deployment on Vercel or GitHub Pages.

## License

Apache 2.0. See [LICENSE](LICENSE) for details.

---

<sub>Built by <a href="https://github.com/Inkesk-Dozing">@Inkesk-Dozing</a>.</sub>

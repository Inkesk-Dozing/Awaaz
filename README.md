# Awaaz

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![React](https://img.shields.io/badge/React-18-20232A.svg?logo=react&logoColor=61DAFB)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6.svg?logo=typescript&logoColor=white)](package.json)
[![WebRTC](https://img.shields.io/badge/Audio-WebRTC_%2B_Web_Audio_API-brightgreen.svg)](docs/05-audio-dsp-spec.md)

**Awaaz** is a browser-native voice changer studio and lie-detector party game. Zero servers hear your voice: all DSP audio processing runs locally via the Web Audio API, and rooms connect peer-to-peer over PeerJS/WebRTC.

> Everyone speaks through voice-morphing masks (pitch + formant shifts, robot, radio, custom presets). One player sits in the hot seat while a real-time acoustic stress engine tracks jitter, shimmer, pitch drift, and hesitation. The mask hides who you are; the polygraph reads how you feel.

---

## ⚡ Quickstart

```bash
git clone https://github.com/Inkesk-Dozing/Awaaz.git
cd Awaaz
npm install
npm run dev
```

Run tests and type-checks:

```bash
npm run typecheck
npm test
npm run build
```

---

## ✨ Features (v1)

- **Voice Changer Studio:** Pitch and formant morphing, Chipmunk/Demon, Robot, Radio, independent pitch/formant sliders, and **Voice Twin Matcher** (feed 5 to 10 seconds of any voice to generate a matching DSP recipe).
- **Lie Detector Arena:** 3 to 6 players with 4-letter room codes, calibration baselines, live polygraph HUD (jitter needle, tremor strip-chart, deception bar), verdicts, voting, and scenario decks.
- **Privacy First:** P2P audio only; all analysis stays on your device with no accounts or tracking.

*Built for entertainment. Measures vocal arousal, not deception, and is not a scientific lie detector.*

---

## 📚 Documentation

Full specifications live in [`docs/`](docs/README.md):

| Doc | Topic |
| :--- | :--- |
| [Product overview](docs/01-product-overview.md) | Vision, pillars, framing |
| [Features](docs/02-features.md) | Master list, v1 vs post-v1 |
| [Roadmap](docs/03-roadmap.md) | Phase-wise plan P0 to P7 |
| [Architecture](docs/04-architecture.md) | Modules, graphs, data flow |
| [DSP spec](docs/05-audio-dsp-spec.md) | Morph + polygraph algorithms |
| [Networking](docs/06-multiplayer-net.md) | WebRTC, TURN, protocol |
| [Game design](docs/07-game-design.md) | Loop, roles, scoring |
| [Testing](docs/08-testing-strategy.md) | Unit tests, playtests |
| [Deploy & cost](docs/09-deployment-and-cost.md) | Zero-cost hosting steps |
| [Risks](docs/10-risk-register.md) | Register + assumptions |
| [Output calibration](docs/11-voice-output-calibration.md) | Broadcast mastering & gain staging |
| [VoiceStudio research](docs/research/voicestudio/README.md) | External reference notes |

---

## 🛠️ Tech Stack

Vite, React 18, TypeScript, Tone.js, SoundTouchJS, PeerJS, Zustand, and Vitest. Designed for zero-cost static deployment on Vercel or GitHub Pages.

## ⚖️ License

Apache 2.0. See [LICENSE](LICENSE) for details.

---

<sub>Built by <a href="https://github.com/Inkesk-Dozing">@Inkesk-Dozing</a>. Check out <a href="https://github.com/Inkesk-Dozing/MindSpace">MindSpace</a> and <a href="https://github.com/Inkesk-Dozing/entab-D">entab-D</a> for more browser-first tools.</sub>

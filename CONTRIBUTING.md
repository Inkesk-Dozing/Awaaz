# Contributing to Awaaz

Thanks for your interest in contributing to Awaaz! Awaaz is a browser-native, local-first AI voice and audio studio built with React, TypeScript, Web Audio API, Tone.js, PeerJS, and Vitest.

## Local Setup

```bash
git clone https://github.com/Inkesk-Dozing/Awaaz.git
cd Awaaz
npm install
npm run dev
```

## Verification Before Opening a PR

All pull requests must pass type-checking, linting, unit tests, and the subpath production build:

```bash
npm run typecheck
npm run lint
npm test
npx vite build --base=/Awaaz/
```

## Project Structure

- `src/app/` - Top-level workspace shell, navigation, and hash routing
- `src/audio/` - `AudioContextManager`, `AudioDeviceManager`, `VoiceEngine`, `MorphChain`, DSP telemetry, mastering, and WAV export
- `src/shared/` - Typed IndexedDB storage (`awaazDb`), presets, and worker utilities
- `src/ui/` - Studio, Disguise, Calibration, Polygraph HUD, and shared components
- `src/net/` & `src/game/` - PeerJS/WebRTC mesh and multiplayer game FSM
- `tests/` - Vitest unit and benchmark suites (pure math & mocked Web Audio/IDB)

## Pull Request Guidelines

- Branch from `main` using a descriptive name (`feat/...`, `fix/...`, `test/...`, `docs/...`).
- Link the related issue using `Fixes #N` or `Closes #N`.
- Add or update unit tests in `tests/` for any new logic, bug fix, or edge case.
- Keep audio processing local-first and avoid introducing duplicate `AudioContext` instances.
- Use `import.meta.env.BASE_URL` for any assets loaded from `public/` so subpath hosting works.

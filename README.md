# BM-VIS

A retro CRT-style **audio spectrum visualizer** that runs entirely in the browser — no server, no uploads.
Feed it your microphone, an audio file or a browser tab and watch the sound as a waveform, a dB spectrum,
a spectrogram or a 3D waterfall, with live readouts (dominant frequency and note, level, spectral centroid, tempo).

![Spectrum mode](docs/screenshot-spectrum.jpg)

## Features

- **Inputs:** microphone · audio file (drag & drop, play/pause/seek) · browser-tab audio (Chromium)
- **Modes:** Wave (triggered oscilloscope) · Spectrum (log-frequency bars, peak hold, dB grid) · Spectrogram ·
  3D waterfall (Three.js wireframe) · Radar
- **Telemetry:** dominant frequency + note/cents, RMS level and meter, spectral centroid, approximate BPM
- **Themes:** Analog (phosphor glow, optional persistence) and Digital, with hue / brightness / contrast controls
- **Keyboard:** `1`–`5` mode · `M` mic · `O` open file · `Space` play/pause · `T` theme · `F` fullscreen
- Settings are remembered between visits.

## Run locally

```bash
npm install
npm run dev
```

Microphone and tab capture need **HTTPS or localhost**.

```bash
npm test          # unit tests for the DSP / tempo / settings code
npm run typecheck
npm run build     # static site in dist/
```

## How it's organised

```
src/audio/   engine (AudioContext + input switching), analysis (one frame snapshot), dsp (pure math), bpm
src/viz/     one class per mode behind a shared Visualizer interface, plus theme/palette helpers
src/ui/      layout markup, settings persistence, event log
tests/       vitest — dsp, bpm, settings
```

Adding a mode means implementing `Visualizer` in `src/viz/` and registering it in `src/main.ts`.

## Notes

- Tempo detection is a rough onset-interval estimate meant for display; it can lock onto double/half time or an off-beat.
- Tab capture works in Chromium-based browsers; pick a tab and tick *Share tab audio*.

## License

MIT

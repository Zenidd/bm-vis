# BM-VIS

**Black Mesa Audio Visualizer** — a small web app that listens to your microphone and draws a time-domain waveform like an oscilloscope. Dark, neo-retro UI with **Analog** (CRT-style glow and optional persistence) and **Digital** (crisp DSO-style) themes.

## Run locally

```bash
npm install
npm run dev
```

Open the URL shown (usually `http://localhost:5173`). Use **Enable microphone** and allow access when the browser prompts. Mic input requires **HTTPS** or **localhost**.

## Build

```bash
npm run build
npm run preview   # optional: serve production build
```

## GitHub (manual remote)

If the repository was not created automatically, create an empty repo named `bm-vis` on GitHub, then:

```bash
git remote add origin https://github.com/<you>/bm-vis.git
git push -u origin main
```

## License

MIT

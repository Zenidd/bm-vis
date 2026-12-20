/** Static markup for the app shell, and typed handles to the elements main.ts wires up. */

const MODES = [
  ['wave', 'Wave'],
  ['spectrum', 'Spectrum'],
  ['spectrogram', 'Gram'],
  ['waterfall', '3D'],
  ['radar', 'Radar'],
] as const

const TEMPLATE = `
  <div class="app-root">
    <header class="top-bar">
      <div class="brand">
        <span class="brand-mark">λ</span>
        <div class="brand-text">
          <h1>BM-VIS</h1>
          <p class="tagline"><span lang="ru">Измерительный пост</span> · spectrum</p>
        </div>
      </div>
      <div class="bpm-chip" title="Approximate tempo">
        <span class="bpm-chip__code">Т-08</span>
        <div class="bpm-chip__readout">
          <span class="bpm-chip__value" id="bpm-readout" aria-live="polite">—</span>
          <span class="bpm-chip__unit" aria-hidden="true">BPM</span>
        </div>
      </div>
    </header>

    <div class="toolbar" role="toolbar" aria-label="Controls">
      <div class="segmented source-seg" role="group" aria-label="Audio source">
        <button type="button" class="seg-btn" data-source="mic" aria-pressed="false" title="Microphone (M)">Mic</button>
        <button type="button" class="seg-btn" data-source="file" aria-pressed="false" title="Open an audio file (O) — or drop one anywhere">File</button>
        <button type="button" class="seg-btn" data-source="tab" aria-pressed="false" title="Capture audio from a browser tab">Tab</button>
      </div>
      <button type="button" class="btn" id="btn-stop" disabled title="Stop input">■</button>
      <input type="file" id="file-input" accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus" hidden />

      <div class="segmented" role="group" aria-label="Display theme">
        <button type="button" class="seg-btn" data-theme="analog" aria-pressed="false" title="Analog (T)">A(nalog)</button>
        <button type="button" class="seg-btn" data-theme="digital" aria-pressed="false" title="Digital (T)">D(igital)</button>
      </div>

      <div class="segmented scope-mode-seg" role="group" aria-label="Visualization mode">
        ${MODES.map(
          ([id, label], i) =>
            `<button type="button" class="seg-btn" data-mode="${id}" aria-pressed="false" title="${label} (${i + 1})">${label}</button>`,
        ).join('')}
      </div>

      <div class="slider-group" role="group" aria-label="Display tuning">
        <label class="field field-slider">
          <span class="field-label">Gain</span>
          <input type="range" id="gain" min="0.25" max="4" step="0.05" />
        </label>
        <label class="field field-slider">
          <span class="field-label">Color</span>
          <input type="range" id="color-shift" min="-40" max="40" step="1" />
        </label>
        <label class="field field-slider">
          <span class="field-label">Brightness</span>
          <input type="range" id="brightness" min="0.7" max="1.4" step="0.01" />
        </label>
      </div>

      <label class="field field-check">
        <input type="checkbox" id="persistence" />
        <span>Retain</span>
      </label>
      <label class="field field-check">
        <input type="checkbox" id="high-contrast" />
        <span>Contrast</span>
      </label>
      <button type="button" class="btn" id="btn-fullscreen" title="Fullscreen (F)">Full</button>
    </div>

    <div class="transport is-hidden" id="transport" role="group" aria-label="Playback">
      <button type="button" class="btn btn-primary" id="btn-play" title="Play / pause (Space)">❚❚</button>
      <span class="transport__time" id="transport-time">0:00 / 0:00</span>
      <input type="range" class="transport__seek" id="transport-seek" min="0" max="1000" step="1" value="0" aria-label="Seek" />
      <span class="transport__name" id="transport-name"></span>
    </div>

    <p class="status" id="status" role="status"></p>

    <div class="main-workspace">
      <div class="scope-shell" id="scope-shell">
        <div class="crt-frame" id="crt-frame">
          <div class="crt-corner tl"></div>
          <div class="crt-corner tr"></div>
          <div class="crt-corner bl"></div>
          <div class="crt-corner br"></div>
          <div class="crt-canvas-stack">
            <canvas id="scope" class="scope-canvas" aria-label="Visualizer"></canvas>
            <canvas id="scope-3d" class="scope-canvas is-hidden" aria-label="3D spectrum"></canvas>
            <div class="scope-freq-axis is-hidden" id="scope-freq-axis" aria-hidden="true"></div>
            <div class="scanlines" aria-hidden="true"></div>
            <div class="drop-hint" id="drop-hint" aria-hidden="true">
              <span>Drop audio file</span>
            </div>
            <div class="idle-hint" id="idle-hint">
              <p>No input</p>
              <p class="idle-hint__sub">Pick <b>Mic</b>, <b>File</b> or <b>Tab</b> — or drop an audio file here</p>
            </div>
          </div>
        </div>
      </div>

      <aside class="terminal-panel" aria-label="Telemetry">
        <div class="terminal-header">
          <span class="terminal-title">TELEMETRY</span>
          <span class="terminal-sub">Т-04 · LIVE</span>
        </div>
        <dl class="readouts" id="readouts">
          <div><dt>SRC</dt><dd id="ro-src">—</dd></div>
          <div><dt>RATE</dt><dd id="ro-rate">—</dd></div>
          <div class="readouts__level">
            <dt>LVL</dt>
            <dd>
              <span id="ro-level">—</span>
              <span class="meter" aria-hidden="true"><span class="meter__rms" id="ro-meter-rms"></span><span class="meter__peak" id="ro-meter-peak"></span></span>
            </dd>
          </div>
          <div><dt>PEAK</dt><dd><span id="ro-peak">—</span> <span class="readouts__note" id="ro-note"></span></dd></div>
          <div><dt>CENT</dt><dd id="ro-centroid">—</dd></div>
        </dl>
        <div class="terminal-header terminal-header--sub">
          <span class="terminal-title">EVENTS</span>
        </div>
        <div class="terminal-body" id="terminal-out" role="log" aria-live="off"></div>
        <p class="key-hints">1–5 mode · M mic · O file · Space play · T theme · F full</p>
      </aside>
    </div>
  </div>
`

function q<T extends Element>(root: ParentNode, sel: string): T {
  const el = root.querySelector<T>(sel)
  if (!el) throw new Error(`Missing element ${sel}`)
  return el
}

export function mountLayout(app: HTMLElement) {
  app.innerHTML = TEMPLATE
  return {
    canvas2d: q<HTMLCanvasElement>(app, '#scope'),
    canvas3d: q<HTMLCanvasElement>(app, '#scope-3d'),
    freqAxis: q<HTMLElement>(app, '#scope-freq-axis'),
    crtFrame: q<HTMLElement>(app, '#crt-frame'),
    scopeShell: q<HTMLElement>(app, '#scope-shell'),
    dropHint: q<HTMLElement>(app, '#drop-hint'),
    idleHint: q<HTMLElement>(app, '#idle-hint'),
    workspace: q<HTMLElement>(app, '.main-workspace'),
    status: q<HTMLElement>(app, '#status'),
    bpm: q<HTMLElement>(app, '#bpm-readout'),
    sourceButtons: Array.from(app.querySelectorAll<HTMLButtonElement>('[data-source]')),
    stop: q<HTMLButtonElement>(app, '#btn-stop'),
    fileInput: q<HTMLInputElement>(app, '#file-input'),
    themeButtons: Array.from(app.querySelectorAll<HTMLButtonElement>('[data-theme]')),
    modeButtons: Array.from(app.querySelectorAll<HTMLButtonElement>('[data-mode]')),
    gain: q<HTMLInputElement>(app, '#gain'),
    hue: q<HTMLInputElement>(app, '#color-shift'),
    brightness: q<HTMLInputElement>(app, '#brightness'),
    persistence: q<HTMLInputElement>(app, '#persistence'),
    highContrast: q<HTMLInputElement>(app, '#high-contrast'),
    fullscreen: q<HTMLButtonElement>(app, '#btn-fullscreen'),
    transport: q<HTMLElement>(app, '#transport'),
    play: q<HTMLButtonElement>(app, '#btn-play'),
    time: q<HTMLElement>(app, '#transport-time'),
    seek: q<HTMLInputElement>(app, '#transport-seek'),
    trackName: q<HTMLElement>(app, '#transport-name'),
    log: q<HTMLElement>(app, '#terminal-out'),
    ro: {
      src: q<HTMLElement>(app, '#ro-src'),
      rate: q<HTMLElement>(app, '#ro-rate'),
      level: q<HTMLElement>(app, '#ro-level'),
      meterRms: q<HTMLElement>(app, '#ro-meter-rms'),
      meterPeak: q<HTMLElement>(app, '#ro-meter-peak'),
      peak: q<HTMLElement>(app, '#ro-peak'),
      note: q<HTMLElement>(app, '#ro-note'),
      centroid: q<HTMLElement>(app, '#ro-centroid'),
    },
  }
}

export type Layout = ReturnType<typeof mountLayout>

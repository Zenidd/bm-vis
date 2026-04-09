import './style.css'
import { getBpmLabel, resetBpmDetector, updateBpmDetector } from './audio/bpmDetector'
import { startMicrophone, type MicHandle } from './audio/mic'
import { ScopeRenderer, type ScopeTheme } from './render/scope'
import { Signal3DRenderer } from './render/signal3d'
import { startTerminalFeed } from './terminal/terminal'

const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <div class="app-root">
    <header class="top-bar">
      <div class="brand">
        <span class="brand-mark">λ</span>
        <div class="brand-text">
          <h1>BM-VIS</h1>
          <p class="tagline"><span lang="ru">Измерительный пост</span> · SIM</p>
        </div>
      </div>
      <div class="bpm-chip" title="Approx. tempo from microphone">
        <span class="bpm-chip__code">Т-08</span>
        <div class="bpm-chip__readout">
          <span class="bpm-chip__value" id="bpm-readout" aria-live="polite">—</span>
          <span class="bpm-chip__unit" aria-hidden="true">BPM</span>
        </div>
      </div>
    </header>

    <div class="toolbar" role="toolbar" aria-label="Controls">
      <button type="button" class="btn btn-primary" id="btn-mic" aria-pressed="false">
        Input
      </button>

      <div class="segmented" role="group" aria-label="Oscilloscope theme">
        <button
          type="button"
          class="seg-btn active"
          data-theme="analog"
          data-short-label="A"
          data-long-label="A(nalog)"
          aria-pressed="true"
        >
          A
        </button>
        <button
          type="button"
          class="seg-btn"
          data-theme="digital"
          data-short-label="D"
          data-long-label="D(igital)"
          aria-pressed="false"
        >
          D
        </button>
      </div>

      <div class="segmented scope-mode-seg" role="group" aria-label="Visualization mode">
        <button type="button" class="seg-btn active" data-scope-mode="signal" aria-pressed="true">Wave</button>
        <button type="button" class="seg-btn" data-scope-mode="signal3d" aria-pressed="false">3D</button>
        <button type="button" class="seg-btn" data-scope-mode="fractal" aria-pressed="false">Fractal</button>
        <button type="button" class="seg-btn" data-scope-mode="life" aria-pressed="false">Life</button>
        <button type="button" class="seg-btn" data-scope-mode="radar" aria-pressed="false">Radar</button>
      </div>

      <div class="slider-group" role="group" aria-label="Display tuning">
        <label class="field field-slider">
          <span class="field-label">Gain</span>
          <input type="range" id="gain" min="0.25" max="4" step="0.05" value="1.25" />
        </label>

        <label class="field field-slider">
          <span class="field-label">Color</span>
          <input type="range" id="color-shift" min="-40" max="40" step="1" value="0" />
        </label>

        <label class="field field-slider">
          <span class="field-label">Brightness</span>
          <input type="range" id="brightness" min="0.7" max="1.4" step="0.01" value="1" />
        </label>
      </div>

      <label class="field field-check">
        <input type="checkbox" id="persistence" checked />
        <span>Retain</span>
      </label>

      <label class="field field-check">
        <input type="checkbox" id="high-contrast" />
        <span>Contrast</span>
      </label>

      <button type="button" class="btn" id="btn-fullscreen">
        Full
      </button>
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
            <canvas id="scope" class="scope-canvas scope-canvas--2d" aria-label="Oscilloscope"></canvas>
            <canvas
              id="scope-3d"
              class="scope-canvas scope-canvas--3d is-hidden"
              aria-hidden="true"
              aria-label="3D spectrum"
            ></canvas>
            <div class="scope-freq-axis is-hidden" id="scope-freq-axis" aria-hidden="true">
              <span>20 Hz</span>
              <span>250</span>
              <span>1 k</span>
              <span>4 k</span>
              <span>16 k</span>
            </div>
            <div class="scanlines" aria-hidden="true"></div>
          </div>
        </div>
      </div>

      <aside class="terminal-panel" aria-label="System log">
        <div class="terminal-header">
          <span class="terminal-title">SYSLOG</span>
          <span class="terminal-sub">Т-04 · SITE / TELEM</span>
        </div>
        <div class="terminal-body" id="terminal-out" role="log" aria-live="off"></div>
      </aside>
    </div>
  </div>
`

const canvas = document.querySelector<HTMLCanvasElement>('#scope')!
const canvas3d = document.querySelector<HTMLCanvasElement>('#scope-3d')!
const freqAxisEl = document.querySelector<HTMLElement>('#scope-freq-axis')!
const crtFrame = document.querySelector<HTMLElement>('#crt-frame')!
const scopeShell = document.querySelector<HTMLElement>('#scope-shell')!
const btnMic = document.querySelector<HTMLButtonElement>('#btn-mic')!
const btnFs = document.querySelector<HTMLButtonElement>('#btn-fullscreen')!
const statusEl = document.querySelector<HTMLElement>('#status')!
const gainInput = document.querySelector<HTMLInputElement>('#gain')!
const colorShiftInput = document.querySelector<HTMLInputElement>('#color-shift')!
const brightnessInput = document.querySelector<HTMLInputElement>('#brightness')!
const persistenceInput = document.querySelector<HTMLInputElement>('#persistence')!
const highContrastInput = document.querySelector<HTMLInputElement>('#high-contrast')!
const terminalOut = document.querySelector<HTMLElement>('#terminal-out')!
const bpmReadout = document.querySelector<HTMLElement>('#bpm-readout')!
const themeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-theme]'))
const scopeModeButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>('.scope-mode-seg [data-scope-mode]'),
)

const renderer = new ScopeRenderer(canvas)
const signal3d = new Signal3DRenderer(canvas3d)
let mic: MicHandle | null = null
let scopeMode: 'signal' | 'fractal' | 'life' | 'signal3d' | 'radar' = 'signal'

const bpmScratch = new Float32Array(4096)

function syncScopeCanvasVisibility(): void {
  const show3d = scopeMode === 'signal3d'
  canvas.classList.toggle('is-hidden', show3d)
  canvas.setAttribute('aria-hidden', show3d ? 'true' : 'false')
  canvas3d.classList.toggle('is-hidden', !show3d)
  canvas3d.setAttribute('aria-hidden', show3d ? 'false' : 'true')
  freqAxisEl.classList.toggle('is-hidden', !show3d)
  freqAxisEl.setAttribute('aria-hidden', show3d ? 'false' : 'true')
}

function setStatus(message: string): void {
  statusEl.textContent = message
}

function syncThemeButtonLabels(): void {
  const extended =
    window.matchMedia('(min-width: 980px)').matches || window.matchMedia('(max-width: 640px)').matches
  themeButtons.forEach((btn) => {
    const shortLabel = btn.dataset.shortLabel
    const longLabel = btn.dataset.longLabel
    if (!shortLabel || !longLabel) {
      return
    }
    btn.textContent = extended ? longLabel : shortLabel
  })
}

function applyDisplayTuning(): void {
  const hue = Number.parseFloat(colorShiftInput.value)
  const bright = Number.parseFloat(brightnessInput.value)
  crtFrame.style.setProperty('--crt-hue', `${hue}deg`)
  crtFrame.style.setProperty('--crt-brightness', `${bright}`)
}

function syncPersistenceUi(): void {
  const theme = themeButtons.find((b) => b.classList.contains('active'))?.dataset.theme as
    | ScopeTheme
    | undefined
  const isAnalog = theme === 'analog'
  const isSignal = scopeMode === 'signal'
  const allow = isAnalog && isSignal
  persistenceInput.disabled = !allow
  persistenceInput.closest('.field-check')?.classList.toggle('is-disabled', !allow)
}

function applyScopeMode(mode: typeof scopeMode): void {
  scopeMode = mode
  document.body.dataset.scopeMode = mode
  renderer.reset()
  syncScopeCanvasVisibility()
  if (mode === 'signal3d') {
    signal3d.resize()
  }
  syncPersistenceUi()
}

scopeModeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const m = btn.dataset.scopeMode as typeof scopeMode
    scopeModeButtons.forEach((b) => {
      const on = b === btn
      b.classList.toggle('active', on)
      b.setAttribute('aria-pressed', String(on))
    })
    applyScopeMode(m)
  })
})

function applyTheme(theme: ScopeTheme): void {
  renderer.setTheme(theme)
  document.body.dataset.theme = theme
  renderer.reset()
  if (theme === 'digital') {
    renderer.setPersistence(false)
  } else {
    renderer.setPersistence(persistenceInput.checked)
  }
  syncPersistenceUi()
}

themeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const t = btn.dataset.theme as ScopeTheme
    themeButtons.forEach((b) => {
      const on = b === btn
      b.classList.toggle('active', on)
      b.setAttribute('aria-pressed', String(on))
    })
    applyTheme(t)
  })
})

gainInput.addEventListener('input', () => {
  renderer.setGain(Number.parseFloat(gainInput.value))
})

colorShiftInput.addEventListener('input', applyDisplayTuning)
brightnessInput.addEventListener('input', applyDisplayTuning)

persistenceInput.addEventListener('change', () => {
  renderer.setPersistence(persistenceInput.checked)
  renderer.reset()
})

highContrastInput.addEventListener('change', () => {
  const on = highContrastInput.checked
  renderer.setHighContrast(on)
  crtFrame.dataset.highContrast = on ? 'true' : 'false'
  renderer.reset()
})

function tick(): void {
  const timeMs = performance.now()
  const timeSec = timeMs * 0.001

  if (scopeMode === 'signal3d') {
    if (mic) {
      signal3d.draw(mic.analyser)
    } else {
      signal3d.drawIdle()
    }
  } else if (scopeMode === 'fractal') {
    renderer.drawFractal(timeSec)
  } else if (scopeMode === 'life') {
    renderer.drawLife(timeMs)
  } else if (scopeMode === 'radar') {
    if (mic) {
      renderer.drawRadar(mic.analyser, timeMs)
    } else {
      renderer.drawIdle()
    }
  } else if (mic) {
    renderer.draw(mic.analyser)
  } else {
    renderer.drawIdle()
  }

  if (mic) {
    updateBpmDetector(mic.analyser, timeSec, bpmScratch)
    bpmReadout.textContent = getBpmLabel(true)
  } else {
    bpmReadout.textContent = getBpmLabel(false)
  }

  requestAnimationFrame(tick)
}

function resize(): void {
  renderer.resize()
  renderer.reset()
  signal3d.resize()
}

const workspace = document.querySelector<HTMLElement>('.main-workspace')!
const ro = new ResizeObserver(() => {
  resize()
  syncThemeButtonLabels()
})
ro.observe(workspace)

window.addEventListener('orientationchange', () => {
  setTimeout(resize, 100)
})

btnMic.addEventListener('click', async () => {
  if (mic) {
    mic.stop()
    mic = null
    resetBpmDetector()
    btnMic.textContent = 'Input'
    btnMic.setAttribute('aria-pressed', 'false')
    setStatus('')
    return
  }
  setStatus('Requesting microphone…')
  try {
    mic = await startMicrophone()
    await mic.context.resume()
    btnMic.textContent = 'Off'
    btnMic.setAttribute('aria-pressed', 'true')
    setStatus('Listening. Play music or speak into the mic.')
    resize()
  } catch (e) {
    mic = null
    const msg = e instanceof Error ? e.message : 'Microphone error'
    setStatus(`Could not access microphone: ${msg}`)
  }
})

function fullscreenSupported(): boolean {
  return Boolean(scopeShell.requestFullscreen)
}

btnFs.addEventListener('click', async () => {
  if (!fullscreenSupported()) {
    setStatus('Fullscreen is not supported in this browser.')
    return
  }
  try {
    if (!document.fullscreenElement) {
      await scopeShell.requestFullscreen()
    } else {
      await document.exitFullscreen()
    }
  } catch {
    setStatus('Fullscreen request failed.')
  }
})

function syncFullscreenButton(): void {
  const fs = Boolean(document.fullscreenElement)
  btnFs.textContent = fs ? 'Exit' : 'Full'
  btnFs.setAttribute('aria-pressed', String(fs))
}

document.addEventListener('fullscreenchange', syncFullscreenButton)

if (!fullscreenSupported()) {
  btnFs.disabled = true
  btnFs.title = 'Fullscreen not supported'
}

resize()
syncThemeButtonLabels()
syncScopeCanvasVisibility()
syncPersistenceUi()
document.body.dataset.theme = 'analog'
document.body.dataset.scopeMode = 'signal'
renderer.setGain(Number.parseFloat(gainInput.value))
applyDisplayTuning()
startTerminalFeed(terminalOut)
requestAnimationFrame(tick)

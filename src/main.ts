import './style.css'
import { Analysis, type AudioFrame } from './audio/analysis'
import { AudioEngine } from './audio/engine'
import { formatDb, formatHz, hzToNote, normDb } from './audio/dsp'
import { EventLog } from './ui/eventLog'
import { mountLayout } from './ui/layout'
import { MODE_IDS, loadSettings, saveSettings, type Settings } from './ui/settings'
import { RadarView } from './viz/radar'
import { SpectrogramView } from './viz/spectrogram'
import { SpectrumView } from './viz/spectrum'
import type { ViewOptions } from './viz/theme'
import type { ModeId, Visualizer } from './viz/types'
import { WaterfallView } from './viz/waterfall'
import { WaveView } from './viz/wave'

const ui = mountLayout(document.querySelector<HTMLElement>('#app')!)
const log = new EventLog(ui.log)
const settings: Settings = loadSettings()

const ctx2d = ui.canvas2d.getContext('2d')
if (!ctx2d) throw new Error('Canvas 2D context unavailable')

const waterfall = new WaterfallView(ui.canvas3d)
const views: Record<ModeId, Visualizer> = {
  wave: new WaveView(ctx2d),
  spectrum: new SpectrumView(ctx2d),
  spectrogram: new SpectrogramView(ctx2d),
  waterfall,
  radar: new RadarView(ctx2d),
}

const engine = new AudioEngine()
const analysis = new Analysis()

if (!AudioEngine.tabCaptureSupported()) {
  const btn = ui.sourceButtons.find((b) => b.dataset.source === 'tab')
  if (btn) {
    btn.disabled = true
    btn.title = 'Tab audio capture is not supported in this browser'
  }
}

// ---------- settings → UI ----------

function viewOptions(): ViewOptions {
  return { theme: settings.theme, highContrast: settings.highContrast, persistence: settings.persistence }
}

function setPressed(buttons: HTMLButtonElement[], on: (b: HTMLButtonElement) => boolean): void {
  buttons.forEach((b) => {
    const active = on(b)
    b.classList.toggle('active', active)
    b.setAttribute('aria-pressed', String(active))
  })
}

function applyTuning(): void {
  ui.crtFrame.style.setProperty('--crt-hue', `${settings.hue}deg`)
  ui.crtFrame.style.setProperty('--crt-brightness', `${settings.brightness}`)
  ui.crtFrame.dataset.highContrast = String(settings.highContrast)
  document.body.dataset.theme = settings.theme
  document.body.dataset.scopeMode = settings.mode
  setPressed(ui.themeButtons, (b) => b.dataset.theme === settings.theme)
  const retainable = settings.theme === 'analog' && settings.mode === 'wave'
  ui.persistence.disabled = !retainable
  ui.persistence.closest('.field-check')?.classList.toggle('is-disabled', !retainable)
}

function applyMode(): void {
  const is3d = settings.mode === 'waterfall'
  ui.canvas2d.classList.toggle('is-hidden', is3d)
  ui.canvas3d.classList.toggle('is-hidden', !is3d)
  ui.freqAxis.classList.toggle('is-hidden', !is3d)
  setPressed(ui.modeButtons, (b) => b.dataset.mode === settings.mode)
  document.body.dataset.scopeMode = settings.mode
  Object.values(views).forEach((v) => v.reset())
  resize()
  applyTuning()
}

function persist(): void {
  saveSettings(settings)
}

function setMode(mode: ModeId): void {
  if (mode === settings.mode) return
  settings.mode = mode
  applyMode()
  persist()
}

function setTheme(theme: Settings['theme']): void {
  settings.theme = theme
  Object.values(views).forEach((v) => v.reset())
  applyTuning()
  persist()
}

ui.modeButtons.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode as ModeId)))
ui.themeButtons.forEach((b) => b.addEventListener('click', () => setTheme(b.dataset.theme as Settings['theme'])))

ui.gain.value = String(settings.gain)
ui.hue.value = String(settings.hue)
ui.brightness.value = String(settings.brightness)
ui.persistence.checked = settings.persistence
ui.highContrast.checked = settings.highContrast

ui.gain.addEventListener('input', () => {
  settings.gain = Number.parseFloat(ui.gain.value)
  persist()
})
ui.hue.addEventListener('input', () => {
  settings.hue = Number.parseFloat(ui.hue.value)
  applyTuning()
  persist()
})
ui.brightness.addEventListener('input', () => {
  settings.brightness = Number.parseFloat(ui.brightness.value)
  applyTuning()
  persist()
})
ui.persistence.addEventListener('change', () => {
  settings.persistence = ui.persistence.checked
  views.wave.reset()
  persist()
})
ui.highContrast.addEventListener('change', () => {
  settings.highContrast = ui.highContrast.checked
  Object.values(views).forEach((v) => v.reset())
  applyTuning()
  persist()
})

// ---------- sizing ----------

let sized = { w: 0, h: 0, dpr: 0 }

function resize(): void {
  const dpr = window.devicePixelRatio || 1
  const rect = ui.canvas2d.parentElement!.getBoundingClientRect()
  const w = Math.max(1, Math.floor(rect.width))
  const h = Math.max(1, Math.floor(rect.height))
  ui.canvas2d.width = Math.floor(w * dpr)
  ui.canvas2d.height = Math.floor(h * dpr)
  ctx2d!.setTransform(dpr, 0, 0, dpr, 0, 0)
  const size = { w, h, dpr }
  sized = size
  Object.values(views).forEach((v) => v.resize(size))
}

/** Cheap per-frame guard: the canvas buffer must always match its container and the display's pixel ratio. */
function ensureSized(): void {
  const rect = ui.canvas2d.parentElement!.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  if (
    Math.max(1, Math.floor(rect.width)) !== sized.w ||
    Math.max(1, Math.floor(rect.height)) !== sized.h ||
    dpr !== sized.dpr
  ) {
    resize()
  }
}

const sizeObserver = new ResizeObserver(resize)
sizeObserver.observe(ui.workspace)
sizeObserver.observe(ui.canvas2d.parentElement!)

// ---------- sources ----------

function setStatus(msg: string): void {
  ui.status.textContent = msg
}

function errorMessage(e: unknown): string {
  if (e instanceof DOMException) {
    if (e.name === 'NotAllowedError') return 'Permission denied.'
    if (e.name === 'NotFoundError') return 'No audio input found.'
    if (e.name === 'AbortError') return 'Cancelled.'
  }
  return e instanceof Error ? e.message : String(e)
}

async function start(kind: 'mic' | 'file' | 'tab', file?: File): Promise<void> {
  setStatus(kind === 'file' ? 'Loading file…' : kind === 'mic' ? 'Requesting microphone…' : 'Waiting for tab selection…')
  try {
    if (kind === 'mic') await engine.useMic()
    else if (kind === 'tab') await engine.useTab()
    else if (file) await engine.useFile(file)
    setStatus('')
  } catch (e) {
    const msg = errorMessage(e)
    setStatus(`Could not start ${kind}: ${msg}`)
    log.add(`${kind} failed — ${msg}`, 'error')
  }
}

function openFilePicker(): void {
  ui.fileInput.value = ''
  ui.fileInput.click()
}

ui.sourceButtons.forEach((b) =>
  b.addEventListener('click', () => {
    const kind = b.dataset.source as 'mic' | 'file' | 'tab'
    if (kind === 'file') openFilePicker()
    else void start(kind)
  }),
)
ui.fileInput.addEventListener('change', () => {
  const f = ui.fileInput.files?.[0]
  if (f) void start('file', f)
})
ui.stop.addEventListener('click', () => engine.stop())

let dragDepth = 0
window.addEventListener('dragenter', (e) => {
  if (!e.dataTransfer?.types.includes('Files')) return
  dragDepth++
  ui.dropHint.classList.add('is-active')
})
window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) ui.dropHint.classList.remove('is-active')
})
window.addEventListener('dragover', (e) => e.preventDefault())
window.addEventListener('drop', (e) => {
  e.preventDefault()
  dragDepth = 0
  ui.dropHint.classList.remove('is-active')
  const f = e.dataTransfer?.files?.[0]
  if (f) void start('file', f)
})

// ---------- transport ----------

function fmtTime(s: number): string {
  const t = Math.max(0, Math.floor(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

let seeking = false
ui.play.addEventListener('click', () => engine.togglePlay())
ui.seek.addEventListener('pointerdown', () => (seeking = true))
ui.seek.addEventListener('change', () => {
  engine.seek(Number.parseFloat(ui.seek.value) / 1000)
  seeking = false
})

engine.on((e) => {
  if (e.type === 'source') {
    const src = e.source
    setPressed(ui.sourceButtons, (b) => b.dataset.source === src?.kind)
    ui.stop.disabled = !src
    ui.transport.classList.toggle('is-hidden', src?.kind !== 'file')
    ui.idleHint.classList.toggle('is-hidden', Boolean(src))
    ui.trackName.textContent = src?.kind === 'file' ? src.label : ''
    analysis.reset()
    Object.values(views).forEach((v) => v.reset())
    if (src) {
      log.add(`input ← ${src.kind}: ${src.label}`, 'ok')
      log.add(`canvas ${sized.w}×${sized.h} @${sized.dpr}x`)
    }
    else log.add('input closed')
  } else if (e.type === 'transport') {
    ui.play.textContent = e.playing ? '❚❚' : '▶'
    ui.time.textContent = `${fmtTime(e.currentTime)} / ${fmtTime(e.duration)}`
    if (!seeking && e.duration > 0) ui.seek.value = String(Math.round((e.currentTime / e.duration) * 1000))
  } else if (e.type === 'ended-track') {
    log.add('end of file')
  }
})

// ---------- fullscreen ----------

async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await ui.scopeShell.requestFullscreen()
  } catch {
    setStatus('Fullscreen request failed.')
  }
}
ui.fullscreen.addEventListener('click', () => void toggleFullscreen())
document.addEventListener('fullscreenchange', () => {
  const fs = Boolean(document.fullscreenElement)
  ui.fullscreen.textContent = fs ? 'Exit' : 'Full'
  ui.fullscreen.setAttribute('aria-pressed', String(fs))
  resize()
})
if (!ui.scopeShell.requestFullscreen) {
  ui.fullscreen.disabled = true
  ui.fullscreen.title = 'Fullscreen not supported'
}

// ---------- keyboard ----------

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const target = e.target as HTMLElement
  if (target.matches('input[type="text"], textarea')) return
  const k = e.key.toLowerCase()
  const n = Number.parseInt(k, 10)
  if (n >= 1 && n <= MODE_IDS.length) setMode(MODE_IDS[n - 1]!)
  else if (k === 'm') void start('mic')
  else if (k === 'o') openFilePicker()
  else if (k === 't') setTheme(settings.theme === 'analog' ? 'digital' : 'analog')
  else if (k === 'f') void toggleFullscreen()
  else if (k === ' ' && engine.source?.kind === 'file') {
    e.preventDefault()
    engine.togglePlay()
  } else return
})

// ---------- readouts ----------

const METER_MIN = -60
let meterPeak = 0
let readoutAt = 0

function updateReadouts(frame: AudioFrame | null, t: number): void {
  const { ro } = ui
  ui.bpm.textContent = frame && frame.bpm > 0 ? String(frame.bpm) : frame ? '···' : '—'

  const rmsFill = frame ? normDb(frame.rmsDb, METER_MIN, 0) : 0
  meterPeak = Math.max(rmsFill, meterPeak - 0.4 / 60)
  ro.meterRms.style.width = `${rmsFill * 100}%`
  ro.meterPeak.style.left = `${meterPeak * 100}%`

  // Text readouts at ~8 Hz so numbers stay legible.
  if (t - readoutAt < 0.12) return
  readoutAt = t
  const src = engine.source
  ro.src.textContent = src ? `${src.kind.toUpperCase()}` : '—'
  ro.src.title = src?.label ?? ''
  ro.rate.textContent = src ? `${(engine.sampleRate / 1000).toFixed(1)} kHz` : '—'
  if (!frame) {
    ro.level.textContent = '—'
    ro.peak.textContent = '—'
    ro.note.textContent = ''
    ro.centroid.textContent = '—'
    return
  }
  ro.level.textContent = formatDb(frame.rmsDb)
  if (frame.dominant) {
    ro.peak.textContent = formatHz(frame.dominant.hz)
    const note = hzToNote(frame.dominant.hz)
    ro.note.textContent = note ? `${note.name} ${note.cents >= 0 ? '+' : '−'}${Math.abs(note.cents)}¢` : ''
  } else {
    ro.peak.textContent = '—'
    ro.note.textContent = ''
  }
  ro.centroid.textContent = frame.centroidHz > 0 && frame.rmsDb > -80 ? formatHz(frame.centroidHz) : '—'
}

// ---------- main loop ----------

let lastTickError = ''

function tick(): void {
  try {
    frameOnce()
  } catch (e) {
    // Never let one bad frame kill the loop: report it once in the event log and carry on.
    const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
    if (msg !== lastTickError) {
      lastTickError = msg
      log.add(`render error — ${msg}`, 'error')
      console.error(e)
    }
  }
  requestAnimationFrame(tick)
}

function frameOnce(): void {
  const t = performance.now() / 1000
  const analyser = engine.analyser
  const frame = analyser ? analysis.read(analyser, t, settings.gain) : null
  const view = views[settings.mode]
  ensureSized()
  try {
    view.render(frame, viewOptions(), t)
  } catch (e) {
    updateReadouts(frame, t) // keep telemetry alive even if a visualizer fails
    throw e
  }
  if (settings.mode === 'waterfall') {
    ui.freqAxis.replaceChildren(
      ...waterfall.axisLabels().map((l) => {
        const s = document.createElement('span')
        s.textContent = l.text
        s.style.left = `${l.x}px`
        s.style.top = `${l.y}px`
        return s
      }),
    )
  }
  updateReadouts(frame, t)
}

applyMode()
log.add('BM-VIS ready — choose an input', 'ok')
requestAnimationFrame(tick)

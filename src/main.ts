import './style.css'
import { startMicrophone, type MicHandle } from './audio/mic'
import { ScopeRenderer, type ScopeTheme } from './render/scope'

const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <div class="app-root">
    <header class="top-bar">
      <div class="brand">
        <span class="brand-mark">λ</span>
        <div class="brand-text">
          <h1>BM-VIS</h1>
          <p class="tagline">Black Mesa Audio Visualizer</p>
        </div>
      </div>
    </header>

    <div class="toolbar" role="toolbar" aria-label="Controls">
      <button type="button" class="btn btn-primary" id="btn-mic" aria-pressed="false">
        Enable microphone
      </button>

      <div class="segmented" role="group" aria-label="Oscilloscope theme">
        <button type="button" class="seg-btn active" data-theme="analog" aria-pressed="true">Analog</button>
        <button type="button" class="seg-btn" data-theme="digital" aria-pressed="false">Digital</button>
      </div>

      <label class="field">
        <span class="field-label">Gain</span>
        <input type="range" id="gain" min="0.25" max="4" step="0.05" value="1.25" />
      </label>

      <label class="field field-check">
        <input type="checkbox" id="persistence" checked />
        <span>Persistence</span>
      </label>

      <button type="button" class="btn" id="btn-fullscreen">
        Fullscreen
      </button>
    </div>

    <p class="status" id="status" role="status"></p>

    <div class="scope-shell" id="scope-shell">
      <div class="crt-frame">
        <div class="crt-corner tl"></div>
        <div class="crt-corner tr"></div>
        <div class="crt-corner bl"></div>
        <div class="crt-corner br"></div>
        <canvas id="scope" class="scope-canvas" aria-label="Oscilloscope waveform"></canvas>
        <div class="scanlines" aria-hidden="true"></div>
      </div>
    </div>
  </div>
`

const canvas = document.querySelector<HTMLCanvasElement>('#scope')!
const scopeShell = document.querySelector<HTMLElement>('#scope-shell')!
const btnMic = document.querySelector<HTMLButtonElement>('#btn-mic')!
const btnFs = document.querySelector<HTMLButtonElement>('#btn-fullscreen')!
const statusEl = document.querySelector<HTMLElement>('#status')!
const gainInput = document.querySelector<HTMLInputElement>('#gain')!
const persistenceInput = document.querySelector<HTMLInputElement>('#persistence')!
const themeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-theme]'))

const renderer = new ScopeRenderer(canvas)
let mic: MicHandle | null = null

function setStatus(message: string): void {
  statusEl.textContent = message
}

function syncPersistenceUi(): void {
  const theme = themeButtons.find((b) => b.classList.contains('active'))?.dataset.theme as
    | ScopeTheme
    | undefined
  const isAnalog = theme === 'analog'
  persistenceInput.disabled = !isAnalog
  persistenceInput.closest('.field-check')?.classList.toggle('is-disabled', !isAnalog)
}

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

persistenceInput.addEventListener('change', () => {
  renderer.setPersistence(persistenceInput.checked)
  renderer.reset()
})

function tick(): void {
  if (mic) {
    renderer.draw(mic.analyser)
  } else {
    renderer.drawIdle()
  }
  requestAnimationFrame(tick)
}

function resize(): void {
  renderer.resize()
  renderer.reset()
}

const ro = new ResizeObserver(() => {
  resize()
})
ro.observe(scopeShell)

window.addEventListener('orientationchange', () => {
  setTimeout(resize, 100)
})

btnMic.addEventListener('click', async () => {
  if (mic) {
    mic.stop()
    mic = null
    btnMic.textContent = 'Enable microphone'
    btnMic.setAttribute('aria-pressed', 'false')
    setStatus('')
    return
  }
  setStatus('Requesting microphone…')
  try {
    mic = await startMicrophone()
    btnMic.textContent = 'Stop microphone'
    btnMic.setAttribute('aria-pressed', 'true')
    setStatus('Listening. Play music or speak into the mic.')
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
  btnFs.textContent = fs ? 'Exit fullscreen' : 'Fullscreen'
  btnFs.setAttribute('aria-pressed', String(fs))
}

document.addEventListener('fullscreenchange', syncFullscreenButton)

if (!fullscreenSupported()) {
  btnFs.disabled = true
  btnFs.title = 'Fullscreen not supported'
}

resize()
syncPersistenceUi()
document.body.dataset.theme = 'analog'
renderer.setGain(Number.parseFloat(gainInput.value))
requestAnimationFrame(tick)

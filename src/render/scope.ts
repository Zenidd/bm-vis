import { fillJuliaFractal, fractalBufferSize } from './fractal'
import { countLiving, fillLifeImageData, lifeGridSize, seedLifeRandom, stepConway } from './life'
import { drawHostileRadar } from './radarHostile'

export type ScopeTheme = 'analog' | 'digital'

/** Deep green-black CRT base for phosphor style. */
const BG_ANALOG = { r: 6, g: 13, b: 6 }
const BG_DIGITAL = { r: 8, g: 14, b: 7 }

export class ScopeRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private theme: ScopeTheme = 'analog'
  private gain = 1.25
  private persistence = true
  private highContrast = false
  private readonly buffer: Float32Array

  private offscreenCanvas: HTMLCanvasElement | null = null
  private offscreenCtx: CanvasRenderingContext2D | null = null
  private fractalImageData: ImageData | null = null
  private offFractalRw = 0
  private offFractalRh = 0

  private lifeA: Uint8Array | null = null
  private lifeB: Uint8Array | null = null
  private lifeRw = 0
  private lifeRh = 0
  private lifeGen = 0

  private freqBuf: Uint8Array<ArrayBuffer> | null = null

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable')
    }
    this.ctx = ctx
    this.buffer = new Float32Array(4096)
  }

  setTheme(theme: ScopeTheme): void {
    this.theme = theme
  }

  setGain(value: number): void {
    this.gain = value
  }

  setPersistence(on: boolean): void {
    this.persistence = on
  }

  setHighContrast(on: boolean): void {
    this.highContrast = on
  }

  reset(): void {
    const { width: cw, height: ch } = this.canvas
    const dpr = window.devicePixelRatio || 1
    const w = cw / dpr
    const h = ch / dpr
    this.lifeA = null
    this.lifeB = null
    this.lifeRw = 0
    this.lifeRh = 0
    this.lifeGen = 0
    this.fullClear(w, h)
  }

  resize(): void {
    const dpr = window.devicePixelRatio || 1
    const rect = this.canvas.getBoundingClientRect()
    const w = Math.max(1, Math.floor(rect.width))
    const h = Math.max(1, Math.floor(rect.height))
    this.canvas.width = Math.floor(w * dpr)
    this.canvas.height = Math.floor(h * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.offscreenCanvas = null
    this.offscreenCtx = null
    this.fractalImageData = null
    this.offFractalRw = 0
    this.offFractalRh = 0
    this.lifeA = null
    this.lifeB = null
    this.lifeRw = 0
    this.lifeRh = 0
  }

  drawIdle(): void {
    const { width: cw, height: ch } = this.canvas
    const dpr = window.devicePixelRatio || 1
    const w = cw / dpr
    const h = ch / dpr
    this.fullClear(w, h)
    this.drawGrid(w, h)
    this.drawLabel(w, 'НЕТ СИГНАЛА')
    this.drawFlatLine(w, h, 0)
  }

  draw(analyser: AnalyserNode): void {
    const count = analyser.fftSize
    analyser.getFloatTimeDomainData(this.buffer as Float32Array<ArrayBuffer>)

    const { width: cw, height: ch } = this.canvas
    const dpr = window.devicePixelRatio || 1
    const w = cw / dpr
    const h = ch / dpr

    this.clearFrame(w, h)
    this.drawGrid(w, h)
    this.plotWaveform(w, h, count)
  }

  drawFractal(timeSec: number): void {
    const { width: cw, height: ch } = this.canvas
    const dpr = window.devicePixelRatio || 1
    const w = cw / dpr
    const h = ch / dpr
    const { rw, rh } = fractalBufferSize(w, h)
    this.ensureFractalOffscreen(rw, rh)
    fillJuliaFractal(this.fractalImageData!, rw, rh, timeSec, this.theme === 'digital')
    this.offscreenCtx!.putImageData(this.fractalImageData!, 0, 0)
    this.fullClear(w, h)
    this.ctx.imageSmoothingEnabled = true
    this.ctx.drawImage(this.offscreenCanvas!, 0, 0, rw, rh, 0, 0, w, h)
    this.drawLabel(w, 'JULIA · SIM')
  }

  drawLife(_timeMs: number): void {
    const { width: cw, height: ch } = this.canvas
    const dpr = window.devicePixelRatio || 1
    const w = cw / dpr
    const h = ch / dpr
    const { rw, rh } = lifeGridSize(w, h)
    const n = rw * rh
    if (!this.lifeA || !this.lifeB || this.lifeRw !== rw || this.lifeRh !== rh) {
      this.lifeA = new Uint8Array(new ArrayBuffer(n))
      this.lifeB = new Uint8Array(new ArrayBuffer(n))
      this.lifeRw = rw
      this.lifeRh = rh
      seedLifeRandom(this.lifeA, rw, rh)
      this.lifeGen = 0
    }
    const cur = this.lifeA
    const nxt = this.lifeB
    this.ensureFractalOffscreen(rw, rh)
    if (this.lifeGen % 2 === 0) {
      stepConway(cur, nxt, rw, rh)
      this.lifeA = nxt
      this.lifeB = cur
    }
    this.lifeGen++
    const live = this.lifeA!
    if (countLiving(live) < 12 && this.lifeGen % 40 === 0) {
      seedLifeRandom(live, rw, rh)
    }
    fillLifeImageData(this.fractalImageData!, live, rw, rh, this.theme === 'digital')
    this.offscreenCtx!.putImageData(this.fractalImageData!, 0, 0)
    this.fullClear(w, h)
    this.ctx.imageSmoothingEnabled = false
    this.ctx.drawImage(this.offscreenCanvas!, 0, 0, rw, rh, 0, 0, w, h)
    this.drawLabel(w, `LIFE gen ${this.lifeGen}`)
  }

  drawRadar(analyser: AnalyserNode, timeMs: number): void {
    const n = analyser.frequencyBinCount
    if (!this.freqBuf || this.freqBuf.length !== n) {
      this.freqBuf = new Uint8Array(new ArrayBuffer(n))
    }
    analyser.getByteFrequencyData(this.freqBuf)

    const { width: cw, height: ch } = this.canvas
    const dpr = window.devicePixelRatio || 1
    const w = cw / dpr
    const h = ch / dpr
    drawHostileRadar(this.ctx, w, h, this.freqBuf, timeMs, this.theme === 'digital')
  }

  private ensureFractalOffscreen(rw: number, rh: number): void {
    if (this.offscreenCanvas && this.offFractalRw === rw && this.offFractalRh === rh) {
      return
    }
    this.offscreenCanvas = document.createElement('canvas')
    this.offscreenCanvas.width = rw
    this.offscreenCanvas.height = rh
    const c = this.offscreenCanvas.getContext('2d', { willReadFrequently: true })
    if (!c) {
      throw new Error('offscreen 2D unavailable')
    }
    this.offscreenCtx = c
    this.fractalImageData = c.createImageData(rw, rh)
    this.offFractalRw = rw
    this.offFractalRh = rh
  }

  private clearFrame(w: number, h: number): void {
    if (this.theme === 'analog' && this.persistence) {
      const { r, g, b } = BG_ANALOG
      const a = this.highContrast ? 0.22 : 0.18
      this.ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a})`
      this.ctx.fillRect(0, 0, w, h)
    } else {
      this.fullClear(w, h)
    }
  }

  private fullClear(w: number, h: number): void {
    const { r, g, b } = this.theme === 'analog' ? BG_ANALOG : BG_DIGITAL
    this.ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
    this.ctx.fillRect(0, 0, w, h)
  }

  private drawGrid(w: number, h: number): void {
    const ctx = this.ctx
    const isDigital = this.theme === 'digital'
    const hc = this.highContrast
    ctx.save()
    ctx.lineWidth = isDigital ? 1 : hc ? 0.75 : 0.5
    ctx.strokeStyle = isDigital
      ? hc
        ? 'rgba(110, 210, 110, 0.2)'
        : 'rgba(110, 210, 110, 0.1)'
      : hc
        ? 'rgba(118, 218, 112, 0.14)'
        : 'rgba(118, 218, 112, 0.07)'
    const major = 4
    const minor = isDigital ? 8 : 6

    for (let i = 0; i <= minor; i++) {
      const x = (i / minor) * w
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    for (let i = 0; i <= major; i++) {
      const y = (i / major) * h
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }

    ctx.strokeStyle = isDigital
      ? hc
        ? 'rgba(145, 235, 135, 0.45)'
        : 'rgba(145, 235, 135, 0.22)'
      : hc
        ? 'rgba(155, 240, 145, 0.35)'
        : 'rgba(155, 240, 145, 0.16)'
    ctx.lineWidth = hc ? 1.25 : 1
    ctx.beginPath()
    ctx.moveTo(0, h / 2)
    ctx.lineTo(w, h / 2)
    ctx.stroke()
    ctx.restore()
  }

  private plotWaveform(w: number, h: number, count: number): void {
    const ctx = this.ctx
    const data = this.buffer
    const mid = h / 2
    const amp = mid * 0.92 * this.gain
    const denom = Math.max(1, count - 1)
    const hc = this.highContrast

    ctx.save()
    if (this.theme === 'analog') {
      ctx.shadowColor = hc ? 'rgba(130, 235, 120, 0.45)' : 'rgba(130, 235, 120, 0.25)'
      ctx.shadowBlur = hc ? 6 : 3
      ctx.strokeStyle = hc ? 'rgb(170, 255, 155)' : 'rgb(120, 220, 110)'
      ctx.lineWidth = hc ? 2 : 1.5
    } else {
      ctx.shadowBlur = hc ? 5 : 2
      ctx.shadowColor = 'rgba(120, 220, 110, 0.25)'
      ctx.strokeStyle = hc ? 'rgb(165, 250, 145)' : 'rgb(115, 215, 105)'
      ctx.lineWidth = hc ? 1.75 : 1.25
    }

    ctx.beginPath()
    for (let i = 0; i < count; i++) {
      const x = (i / denom) * w
      const y = mid - data[i]! * amp
      if (i === 0) {
        ctx.moveTo(x, y)
      } else {
        ctx.lineTo(x, y)
      }
    }
    ctx.stroke()
    ctx.restore()
  }

  private drawFlatLine(w: number, h: number, level: number): void {
    const ctx = this.ctx
    const mid = h / 2
    const y = mid - level * (mid * 0.92 * this.gain)
    const hc = this.highContrast
    ctx.save()
    ctx.shadowBlur = this.theme === 'analog' ? (hc ? 6 : 3) : hc ? 4 : 2
    ctx.shadowColor =
      this.theme === 'analog' ? 'rgba(130, 235, 120, 0.3)' : 'rgba(120, 220, 110, 0.25)'
    ctx.strokeStyle =
      this.theme === 'analog'
        ? hc
          ? 'rgb(170, 255, 155)'
          : 'rgb(120, 220, 110)'
        : hc
          ? 'rgb(165, 250, 145)'
          : 'rgb(115, 215, 105)'
    ctx.lineWidth = hc ? 1.75 : 1.25
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
    ctx.restore()
  }

  private drawLabel(w: number, text: string): void {
    const ctx = this.ctx
    ctx.save()
    ctx.font = '500 11px "IBM Plex Mono", ui-monospace, monospace'
    ctx.fillStyle = this.highContrast ? 'rgba(165, 225, 155, 0.55)' : 'rgba(120, 180, 115, 0.42)'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    ctx.fillText(text, w - 12, 10)
    ctx.restore()
  }
}

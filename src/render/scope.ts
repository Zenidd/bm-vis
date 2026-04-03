export type ScopeTheme = 'analog' | 'digital'

const BG_ANALOG = { r: 6, g: 8, b: 12 }
const BG_DIGITAL = { r: 5, g: 5, b: 8 }

export class ScopeRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private theme: ScopeTheme = 'analog'
  private gain = 1.25
  private persistence = true
  private readonly buffer: Float32Array

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable')
    }
    this.ctx = ctx
    this.buffer = new Float32Array(new ArrayBuffer(4096 * 4))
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

  /** Solid clear — use after theme/mode changes to avoid CRT smear carrying over. */
  reset(): void {
    const { width: cw, height: ch } = this.canvas
    const dpr = window.devicePixelRatio || 1
    const w = cw / dpr
    const h = ch / dpr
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
  }

  drawIdle(): void {
    const { width: cw, height: ch } = this.canvas
    const dpr = window.devicePixelRatio || 1
    const w = cw / dpr
    const h = ch / dpr
    this.fullClear(w, h)
    this.drawGrid(w, h)
    this.drawLabel(w, 'NO SIGNAL')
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

  private clearFrame(w: number, h: number): void {
    if (this.theme === 'analog' && this.persistence) {
      const { r, g, b } = BG_ANALOG
      this.ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.18)`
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
    ctx.save()
    ctx.lineWidth = isDigital ? 1 : 0.5
    ctx.strokeStyle = isDigital ? 'rgba(0, 220, 255, 0.12)' : 'rgba(57, 255, 20, 0.06)'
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

    ctx.strokeStyle = isDigital ? 'rgba(0, 220, 255, 0.35)' : 'rgba(57, 255, 20, 0.15)'
    ctx.lineWidth = 1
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

    ctx.save()
    if (this.theme === 'analog') {
      ctx.shadowColor = 'rgba(57, 255, 20, 0.85)'
      ctx.shadowBlur = 12
      ctx.strokeStyle = 'rgb(57, 255, 20)'
      ctx.lineWidth = 1.5
    } else {
      ctx.shadowBlur = 0
      ctx.strokeStyle = 'rgb(0, 255, 220)'
      ctx.lineWidth = 1.25
    }

    ctx.beginPath()
    for (let i = 0; i < count; i++) {
      const x = (i / denom) * w
      const y = mid - data[i] * amp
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
    ctx.save()
    ctx.shadowBlur = this.theme === 'analog' ? 8 : 0
    ctx.shadowColor = 'rgba(57, 255, 20, 0.85)'
    ctx.strokeStyle = this.theme === 'analog' ? 'rgb(57, 255, 20)' : 'rgb(0, 255, 220)'
    ctx.lineWidth = 1.25
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
    ctx.restore()
  }

  private drawLabel(w: number, text: string): void {
    const ctx = this.ctx
    ctx.save()
    ctx.font = '600 12px "Share Tech Mono", ui-monospace, monospace'
    ctx.fillStyle = 'rgba(200, 210, 220, 0.35)'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    ctx.fillText(text, w - 12, 10)
    ctx.restore()
  }
}

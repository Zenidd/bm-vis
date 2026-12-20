import type { AudioFrame } from '../audio/analysis'
import { displayMaxHz, formatHz, hzToLogPos, normDb, resampleLog } from '../audio/dsp'
import { FONT, caption, fill, freqAxisX } from './draw2d'
import { palette, rgb, type Palette, type ViewOptions } from './theme'
import type { Size, Visualizer } from './types'

const PAD_L = 38
const PAD_R = 12
const PAD_T = 28
const PAD_B = 22
/** Bar level falls at most this much per second (0…1 units). */
const RELEASE_PER_S = 1.6
const PEAK_HOLD_S = 0.9
const PEAK_FALL_PER_S = 0.5
const SEGMENT = 4
const SEGMENT_GAP = 1

/** Log-frequency bar analyser with peak-hold caps and a dB grid. */
export class SpectrumView implements Visualizer {
  readonly id = 'spectrum'
  readonly label = 'Spectrum'
  readonly surface = '2d'
  private ctx: CanvasRenderingContext2D
  private w = 1
  private h = 1
  private cols = new Float32Array(0)
  private level = new Float32Array(0)
  private peak = new Float32Array(0)
  private peakAge = new Float32Array(0)
  private lastT = 0

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx
  }

  resize(size: Size): void {
    this.w = size.w
    this.h = size.h
    const plotW = Math.max(1, this.w - PAD_L - PAD_R)
    const n = Math.max(24, Math.min(112, Math.floor(plotW / 9)))
    if (n !== this.cols.length) {
      this.cols = new Float32Array(n)
      this.level = new Float32Array(n)
      this.peak = new Float32Array(n)
      this.peakAge = new Float32Array(n)
    }
  }

  reset(): void {
    this.level.fill(0)
    this.peak.fill(0)
    this.peakAge.fill(0)
  }

  render(frame: AudioFrame | null, opts: ViewOptions, t: number): void {
    const { ctx, w, h } = this
    const pal = palette(opts)
    const dt = this.lastT ? Math.min(0.1, t - this.lastT) : 1 / 60
    this.lastT = t
    const plotW = w - PAD_L - PAD_R
    const plotH = h - PAD_T - PAD_B
    const bottom = PAD_T + plotH
    const fMax = frame ? displayMaxHz(frame.sampleRate) : 20000
    const minDb = frame?.minDb ?? -100
    const maxDb = frame?.maxDb ?? -10

    fill(ctx, w, h, pal)
    this.dbGrid(pal, minDb, maxDb, plotW, plotH)
    freqAxisX(ctx, PAD_L, plotW, PAD_T, bottom, fMax, pal)

    const n = this.cols.length
    if (frame) {
      resampleLog(frame.freqDb, frame.sampleRate, frame.fftSize, this.cols, 20, fMax)
    } else {
      this.cols.fill(-Infinity)
    }
    for (let i = 0; i < n; i++) {
      const v = normDb(this.cols[i]!, minDb, maxDb)
      this.level[i] = Math.max(v, this.level[i]! - RELEASE_PER_S * dt)
      if (this.level[i]! >= this.peak[i]!) {
        this.peak[i] = this.level[i]!
        this.peakAge[i] = 0
      } else {
        this.peakAge[i] = this.peakAge[i]! + dt
        if (this.peakAge[i]! > PEAK_HOLD_S) this.peak[i] = Math.max(0, this.peak[i]! - PEAK_FALL_PER_S * dt)
      }
    }

    this.bars(pal, opts, plotW, plotH, bottom)

    if (frame?.dominant) {
      const x = PAD_L + hzToLogPos(frame.dominant.hz, 20, fMax) * plotW
      ctx.save()
      ctx.fillStyle = pal.trace
      ctx.beginPath()
      ctx.moveTo(x, PAD_T - 2)
      ctx.lineTo(x - 4, PAD_T - 9)
      ctx.lineTo(x + 4, PAD_T - 9)
      ctx.closePath()
      ctx.fill()
      ctx.font = FONT
      ctx.textBaseline = 'bottom'
      ctx.textAlign = x > w - 80 ? 'right' : 'left'
      ctx.fillText(formatHz(frame.dominant.hz), x + (x > w - 80 ? -7 : 7), PAD_T - 3)
      ctx.restore()
    }
    caption(ctx, w, frame ? 'SPECTRUM · dBFS' : 'НЕТ СИГНАЛА', pal)
  }

  private bars(pal: Palette, opts: ViewOptions, plotW: number, plotH: number, bottom: number): void {
    const ctx = this.ctx
    const n = this.cols.length
    const slot = plotW / n
    const barW = Math.max(2, slot - (slot > 6 ? 2 : 1))
    const segStep = SEGMENT + SEGMENT_GAP
    ctx.save()
    if (opts.theme === 'analog') {
      ctx.shadowColor = pal.traceGlow
      ctx.shadowBlur = pal.glowBlur
    }
    for (let i = 0; i < n; i++) {
      const x = PAD_L + i * slot + (slot - barW) / 2
      const height = this.level[i]! * plotH
      const segs = Math.floor(height / segStep)
      for (let s = 0; s < segs; s++) {
        const y = bottom - (s + 1) * segStep + SEGMENT_GAP
        const c = pal.ramp(0.45 + 0.55 * ((s * segStep) / plotH))
        ctx.fillStyle = rgb(c)
        ctx.fillRect(x, y, barW, SEGMENT)
      }
      const p = this.peak[i]!
      if (p > 0.01) {
        ctx.fillStyle = pal.trace
        ctx.fillRect(x, bottom - p * plotH - 2, barW, 2)
      }
    }
    ctx.restore()
  }

  private dbGrid(pal: Palette, minDb: number, maxDb: number, plotW: number, plotH: number): void {
    const ctx = this.ctx
    ctx.save()
    ctx.font = FONT
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 1
    const first = Math.ceil(minDb / 10) * 10
    for (let db = first; db <= maxDb; db += 10) {
      const y = Math.round(PAD_T + plotH - normDb(db, minDb, maxDb) * plotH) + 0.5
      ctx.strokeStyle = db % 20 === 0 ? pal.gridStrong : pal.grid
      ctx.beginPath()
      ctx.moveTo(PAD_L, y)
      ctx.lineTo(PAD_L + plotW, y)
      ctx.stroke()
      if (db % 20 === 0) {
        ctx.fillStyle = pal.label
        ctx.fillText(`${db}`, PAD_L - 6, y)
      }
    }
    ctx.restore()
  }
}

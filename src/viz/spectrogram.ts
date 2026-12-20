import type { AudioFrame } from '../audio/analysis'
import { displayMaxHz, normDb, resampleLog } from '../audio/dsp'
import { caption, fill, freqAxisY } from './draw2d'
import { palette, type ViewOptions } from './theme'
import type { Size, Visualizer } from './types'

const PAD_L = 38
const PAD_R = 12
const PAD_T = 28
const PAD_B = 12
/** Pixels scrolled per rendered frame. */
const SPEED = 2

/** Scrolling time × log-frequency heat map. New audio enters on the right. */
export class SpectrogramView implements Visualizer {
  readonly id = 'spectrogram'
  readonly label = 'Spectrogram'
  readonly surface = '2d'
  private ctx: CanvasRenderingContext2D
  private w = 1
  private h = 1
  private dpr = 1
  private off: HTMLCanvasElement | null = null
  private offCtx: CanvasRenderingContext2D | null = null
  private column: ImageData | null = null
  private rows = new Float32Array(0)
  private lastTheme = ''

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx
  }

  resize(size: Size): void {
    this.w = size.w
    this.h = size.h
    this.dpr = size.dpr
    this.off = null
  }

  reset(): void {
    this.off = null
  }

  private ensure(opts: ViewOptions): void {
    const key = `${opts.theme}:${opts.highContrast}`
    const pw = Math.max(1, Math.floor((this.w - PAD_L - PAD_R) * this.dpr))
    const ph = Math.max(1, Math.floor((this.h - PAD_T - PAD_B) * this.dpr))
    if (this.off && this.off.width === pw && this.off.height === ph && key === this.lastTheme) return
    this.lastTheme = key
    const off = document.createElement('canvas')
    off.width = pw
    off.height = ph
    const c = off.getContext('2d', { willReadFrequently: false })
    if (!c) throw new Error('2D context unavailable')
    const bg = palette(opts).bg
    c.fillStyle = `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`
    c.fillRect(0, 0, pw, ph)
    this.off = off
    this.offCtx = c
    this.column = c.createImageData(SPEED, ph)
    this.rows = new Float32Array(ph)
  }

  render(frame: AudioFrame | null, opts: ViewOptions): void {
    this.ensure(opts)
    const { ctx, w, h } = this
    const off = this.off!
    const offCtx = this.offCtx!
    const col = this.column!
    const pal = palette(opts)
    const ph = off.height
    const fMax = frame ? displayMaxHz(frame.sampleRate) : 20000

    // Scroll history left.
    offCtx.drawImage(off, -SPEED, 0)

    // Paint the newest column (row 0 = top = highest frequency).
    if (frame) {
      resampleLog(frame.freqDb, frame.sampleRate, frame.fftSize, this.rows, 20, fMax)
    }
    const data = col.data
    for (let r = 0; r < ph; r++) {
      const v = frame ? normDb(this.rows[ph - 1 - r]!, frame.minDb, frame.maxDb) : 0
      const c = pal.ramp(v)
      for (let x = 0; x < SPEED; x++) {
        const i = (r * SPEED + x) * 4
        data[i] = c[0]
        data[i + 1] = c[1]
        data[i + 2] = c[2]
        data[i + 3] = 255
      }
    }
    offCtx.putImageData(col, off.width - SPEED, 0)

    fill(ctx, w, h, pal)
    const plotW = w - PAD_L - PAD_R
    const plotH = h - PAD_T - PAD_B
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(off, PAD_L, PAD_T, plotW, plotH)
    freqAxisY(ctx, PAD_L - 6, PAD_L, PAD_L + 4, PAD_T, plotH, fMax, pal)
    ctx.strokeStyle = pal.gridStrong
    ctx.lineWidth = 1
    ctx.strokeRect(PAD_L + 0.5, PAD_T + 0.5, plotW - 1, plotH - 1)
    caption(ctx, w, frame ? 'SPECTROGRAM · t →' : 'НЕТ СИГНАЛА', pal)
  }
}

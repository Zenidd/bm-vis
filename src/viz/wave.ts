import type { AudioFrame } from '../audio/analysis'
import { caption, fill } from './draw2d'
import { palette, type Palette, type ViewOptions } from './theme'
import type { Size, Visualizer } from './types'

/** Samples shown per sweep; the rest of the buffer is used to find a trigger point. */
const WINDOW = 2048

/** First rising zero-crossing in the first half of the buffer, so periodic signals stand still. */
export function findTrigger(samples: ArrayLike<number>, window: number): number {
  const limit = Math.max(1, samples.length - window)
  for (let i = 1; i < limit; i++) {
    if (samples[i - 1]! < 0 && samples[i]! >= 0) return i
  }
  return 0
}

export class WaveView implements Visualizer {
  readonly id = 'wave'
  readonly label = 'Wave'
  readonly surface = '2d'
  private w = 1
  private h = 1
  private ctx: CanvasRenderingContext2D
  private needsClear = true

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx
  }

  resize(size: Size): void {
    this.w = size.w
    this.h = size.h
    this.needsClear = true
  }

  reset(): void {
    this.needsClear = true
  }

  render(frame: AudioFrame | null, opts: ViewOptions): void {
    const { ctx, w, h } = this
    const pal = palette(opts)
    const persist = opts.theme === 'analog' && opts.persistence && frame !== null
    fill(ctx, w, h, pal, persist && !this.needsClear ? (opts.highContrast ? 0.22 : 0.18) : 1)
    this.needsClear = false
    this.grid(pal, opts)

    if (!frame) {
      this.trace(pal, opts, (x) => [x, h / 2])
      caption(ctx, w, 'НЕТ СИГНАЛА', pal)
      return
    }

    const data = frame.time
    const count = Math.min(WINDOW, data.length)
    const start = findTrigger(data, count)
    const mid = h / 2
    const amp = mid * 0.92 * frame.gain
    ctx.save()
    this.stroke(pal, opts)
    ctx.beginPath()
    for (let i = 0; i < count; i++) {
      const x = (i / (count - 1)) * w
      const y = mid - data[start + i]! * amp
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.restore()
    caption(ctx, w, `${((count / frame.sampleRate / 8) * 1000).toFixed(2)} ms/div · ×${frame.gain.toFixed(2)}`, pal)
  }

  private stroke(pal: Palette, opts: ViewOptions): void {
    const ctx = this.ctx
    ctx.shadowColor = pal.traceGlow
    ctx.shadowBlur = pal.glowBlur
    ctx.strokeStyle = pal.trace
    ctx.lineWidth = opts.theme === 'analog' ? (opts.highContrast ? 2 : 1.5) : opts.highContrast ? 1.75 : 1.25
    ctx.lineJoin = 'round'
  }

  private trace(pal: Palette, opts: ViewOptions, at: (x: number) => [number, number]): void {
    const ctx = this.ctx
    ctx.save()
    this.stroke(pal, opts)
    ctx.beginPath()
    const [x0, y0] = at(0)
    const [x1, y1] = at(this.w)
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()
    ctx.restore()
  }

  private grid(pal: Palette, opts: ViewOptions): void {
    const { ctx, w, h } = this
    const digital = opts.theme === 'digital'
    ctx.save()
    ctx.lineWidth = digital ? 1 : opts.highContrast ? 0.75 : 0.5
    ctx.strokeStyle = pal.grid
    const cols = 8
    const rows = 4
    for (let i = 0; i <= cols; i++) {
      const x = (i / cols) * w
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    for (let i = 0; i <= rows; i++) {
      const y = (i / rows) * h
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    ctx.strokeStyle = pal.gridStrong
    ctx.lineWidth = opts.highContrast ? 1.25 : 1
    ctx.beginPath()
    ctx.moveTo(0, h / 2)
    ctx.lineTo(w, h / 2)
    ctx.stroke()
    ctx.restore()
  }
}

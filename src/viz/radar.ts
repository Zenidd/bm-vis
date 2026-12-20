import type { AudioFrame } from '../audio/analysis'
import { normDb } from '../audio/dsp'
import type { ViewOptions } from './theme'
import type { Size, Visualizer } from './types'

/** Circular “threat” radar: spectrum energy becomes blips around the sweep (fiction / viz only). */
export class RadarView implements Visualizer {
  readonly id = 'radar'
  readonly label = 'Radar'
  readonly surface = '2d'
  private ctx: CanvasRenderingContext2D
  private w = 1
  private h = 1

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx
  }

  resize(size: Size): void {
    this.w = size.w
    this.h = size.h
  }

  reset(): void {}

  render(frame: AudioFrame | null, opts: ViewOptions, t: number): void {
    const { ctx, w, h } = this
    const digital = opts.theme === 'digital'
    const timeMs = t * 1000
    const cx = w * 0.5
    const cy = h * 0.5
    const R = Math.min(w, h) * 0.42

    ctx.save()
    ctx.fillStyle = digital ? 'rgb(28, 32, 38)' : 'rgb(32, 34, 36)'
    ctx.fillRect(0, 0, w, h)

    ctx.strokeStyle = digital ? 'rgba(130, 165, 178, 0.12)' : 'rgba(155, 168, 140, 0.1)'
    ctx.lineWidth = 1
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath()
      ctx.arc(cx, cy, (R * i) / 4, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(cx - R, cy)
    ctx.lineTo(cx + R, cy)
    ctx.moveTo(cx, cy - R)
    ctx.lineTo(cx, cy + R)
    ctx.stroke()

    const sweep = (timeMs * 0.0022) % (Math.PI * 2)
    const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, R)
    grd.addColorStop(0, digital ? 'rgba(180, 75, 65, 0)' : 'rgba(200, 85, 70, 0)')
    grd.addColorStop(1, digital ? 'rgba(180, 75, 65, 0.07)' : 'rgba(200, 85, 70, 0.06)')
    ctx.fillStyle = grd
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, R, sweep - 0.45, sweep + 0.02)
    ctx.closePath()
    ctx.fill()

    if (frame) {
      const use = Math.floor(frame.freqDb.length * 0.5)
      for (let i = 8; i < use; i++) {
        const v = normDb(frame.freqDb[i]!, frame.minDb, frame.maxDb) * 255
        if (v < 38) continue
        const ang = (i / use) * Math.PI * 2 + timeMs * 0.00015
        const rr = R * (0.12 + (v / 255) * 0.82)
        const pulse = 0.55 + 0.45 * Math.sin(timeMs * 0.012 + i * 0.2)
        ctx.fillStyle = `rgba(${Math.floor(210 + v * 0.12)}, ${Math.floor(55 + v * 0.25)}, ${Math.floor(45 + pulse * 25)}, ${0.4 + (v / 255) * 0.5})`
        ctx.beginPath()
        ctx.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, 2 + (v / 255) * 3, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    ctx.strokeStyle = digital ? 'rgba(150, 175, 185, 0.4)' : 'rgba(165, 175, 155, 0.38)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, Math.PI * 2)
    ctx.stroke()

    ctx.font = '500 11px "IBM Plex Mono", monospace'
    ctx.fillStyle = digital ? 'rgba(175, 190, 198, 0.55)' : 'rgba(188, 186, 178, 0.5)'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(frame ? 'TRACK · SIM' : 'TRACK · НЕТ СИГНАЛА', 10, 16)
    ctx.restore()
  }
}

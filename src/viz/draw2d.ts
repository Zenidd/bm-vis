import { axisHz, hzToLogPos } from '../audio/dsp'
import { rgb, type Palette } from './theme'

export const FONT = '500 10px "IBM Plex Mono", ui-monospace, monospace'

export const AXIS_HZ = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000] as const

export function fill(ctx: CanvasRenderingContext2D, w: number, h: number, pal: Palette, alpha = 1): void {
  ctx.fillStyle = rgb(pal.bg, alpha)
  ctx.fillRect(0, 0, w, h)
}

/** Mode caption in the top-right corner. */
export function caption(ctx: CanvasRenderingContext2D, w: number, text: string, pal: Palette): void {
  ctx.save()
  ctx.font = '500 11px "IBM Plex Mono", ui-monospace, monospace'
  ctx.fillStyle = pal.label
  ctx.textAlign = 'right'
  ctx.textBaseline = 'top'
  ctx.fillText(text, w - 12, 10)
  ctx.restore()
}

/** Vertical gridlines + labels for a horizontal log-frequency axis. */
export function freqAxisX(
  ctx: CanvasRenderingContext2D,
  x0: number,
  plotW: number,
  top: number,
  bottom: number,
  fMax: number,
  pal: Palette,
): void {
  ctx.save()
  ctx.font = FONT
  ctx.textBaseline = 'top'
  ctx.lineWidth = 1
  for (const hz of AXIS_HZ) {
    if (hz > fMax) break
    const x = Math.round(x0 + hzToLogPos(hz, 20, fMax) * plotW) + 0.5
    ctx.strokeStyle = hz === 1000 ? pal.gridStrong : pal.grid
    ctx.beginPath()
    ctx.moveTo(x, top)
    ctx.lineTo(x, bottom)
    ctx.stroke()
    ctx.fillStyle = pal.label
    ctx.textAlign = hz === 20 ? 'left' : x > x0 + plotW - 12 ? 'right' : 'center'
    ctx.fillText(axisHz(hz), x, bottom + 5)
  }
  ctx.restore()
}

/** Horizontal gridlines + labels for a log-frequency axis running bottom → top. */
export function freqAxisY(
  ctx: CanvasRenderingContext2D,
  labelX: number,
  x0: number,
  x1: number,
  top: number,
  plotH: number,
  fMax: number,
  pal: Palette,
): void {
  ctx.save()
  ctx.font = FONT
  ctx.textAlign = 'right'
  ctx.lineWidth = 1
  for (const hz of AXIS_HZ) {
    if (hz > fMax) break
    const y = Math.round(top + plotH - hzToLogPos(hz, 20, fMax) * plotH) + 0.5
    ctx.strokeStyle = pal.grid
    ctx.beginPath()
    ctx.moveTo(x0, y)
    ctx.lineTo(x1, y)
    ctx.stroke()
    ctx.fillStyle = pal.label
    ctx.textBaseline = hz === 20 ? 'bottom' : y < top + 8 ? 'top' : 'middle'
    ctx.fillText(axisHz(hz), labelX, y)
  }
  ctx.restore()
}

/** Low-res Julia set → ImageData for scope canvas. */

export function fractalBufferSize(cssW: number, cssH: number): { rw: number; rh: number } {
  const rw = Math.max(48, Math.min(200, Math.floor(cssW / 3)))
  const rh = Math.max(36, Math.min(150, Math.floor(cssH / 3)))
  return { rw, rh }
}

const MAX_IT = 48

export function fillJuliaFractal(
  imageData: ImageData,
  rw: number,
  rh: number,
  timeSec: number,
  digital: boolean,
): void {
  const d = imageData.data
  const t = timeSec
  const cRe = Math.sin(t * 0.31) * 0.62
  const cIm = Math.cos(t * 0.27) * 0.58
  const scale = 2.8 / Math.min(rw, rh)

  for (let py = 0; py < rh; py++) {
    for (let px = 0; px < rw; px++) {
      const zx0 = (px - rw * 0.5) * scale
      const zy0 = (py - rh * 0.5) * scale
      let zx = zx0
      let zy = zy0
      let i = 0
      while (i < MAX_IT && zx * zx + zy * zy < 4) {
        const x2 = zx * zx - zy * zy + cRe
        zy = 2 * zx * zy + cIm
        zx = x2
        i++
      }

      const idx = (py * rw + px) * 4
      const u = i / MAX_IT
      if (digital) {
        d[idx] = Math.floor(38 + u * 70)
        d[idx + 1] = Math.floor(88 + u * 95)
        d[idx + 2] = Math.floor(108 + u * 75)
      } else {
        d[idx] = Math.floor(32 + u * 85)
        d[idx + 1] = Math.floor(72 + u * 110)
        d[idx + 2] = Math.floor(48 + u * 55)
      }
      d[idx + 3] = 255
    }
  }
}

export type Theme = 'analog' | 'digital'

export type RGB = readonly [number, number, number]

export type ViewOptions = {
  theme: Theme
  highContrast: boolean
  /** Analog phosphor persistence on the waveform. */
  persistence: boolean
}

export type Palette = {
  bg: RGB
  grid: string
  gridStrong: string
  trace: string
  traceGlow: string
  glowBlur: number
  label: string
  /** Heat ramp for spectrogram / 3D, t in 0…1. */
  ramp: (t: number) => RGB
}

const STOPS_ANALOG: readonly (readonly [number, RGB])[] = [
  [0, [6, 13, 6]],
  [0.35, [22, 70, 24]],
  [0.65, [80, 180, 72]],
  [0.88, [160, 240, 140]],
  [1, [235, 255, 220]],
]

const STOPS_DIGITAL: readonly (readonly [number, RGB])[] = [
  [0, [8, 14, 7]],
  [0.3, [18, 60, 30]],
  [0.6, [60, 170, 90]],
  [0.85, [140, 235, 150]],
  [1, [230, 255, 235]],
]

function makeRamp(stops: readonly (readonly [number, RGB])[]): (t: number) => RGB {
  // Pre-bake 256 entries so per-pixel lookups stay cheap.
  const lut: RGB[] = []
  for (let i = 0; i < 256; i++) {
    const t = i / 255
    let k = 1
    while (k < stops.length - 1 && stops[k]![0] < t) k++
    const [t0, c0] = stops[k - 1]!
    const [t1, c1] = stops[k]!
    const u = t1 === t0 ? 0 : (t - t0) / (t1 - t0)
    lut.push([
      Math.round(c0[0] + (c1[0] - c0[0]) * u),
      Math.round(c0[1] + (c1[1] - c0[1]) * u),
      Math.round(c0[2] + (c1[2] - c0[2]) * u),
    ])
  }
  return (t) => lut[t <= 0 ? 0 : t >= 1 ? 255 : Math.round(t * 255)]!
}

const RAMP_ANALOG = makeRamp(STOPS_ANALOG)
const RAMP_DIGITAL = makeRamp(STOPS_DIGITAL)

export function palette(opts: ViewOptions): Palette {
  const hc = opts.highContrast
  if (opts.theme === 'digital') {
    return {
      bg: [8, 14, 7],
      grid: hc ? 'rgba(110, 210, 110, 0.2)' : 'rgba(110, 210, 110, 0.1)',
      gridStrong: hc ? 'rgba(145, 235, 135, 0.45)' : 'rgba(145, 235, 135, 0.22)',
      trace: hc ? 'rgb(165, 250, 145)' : 'rgb(115, 215, 105)',
      traceGlow: 'rgba(120, 220, 110, 0.25)',
      glowBlur: hc ? 5 : 2,
      label: hc ? 'rgba(165, 225, 155, 0.7)' : 'rgba(120, 180, 115, 0.55)',
      ramp: RAMP_DIGITAL,
    }
  }
  return {
    bg: [6, 13, 6],
    grid: hc ? 'rgba(118, 218, 112, 0.14)' : 'rgba(118, 218, 112, 0.07)',
    gridStrong: hc ? 'rgba(155, 240, 145, 0.35)' : 'rgba(155, 240, 145, 0.16)',
    trace: hc ? 'rgb(170, 255, 155)' : 'rgb(120, 220, 110)',
    traceGlow: hc ? 'rgba(130, 235, 120, 0.45)' : 'rgba(130, 235, 120, 0.25)',
    glowBlur: hc ? 6 : 3,
    label: hc ? 'rgba(165, 225, 155, 0.65)' : 'rgba(120, 180, 115, 0.5)',
    ramp: RAMP_ANALOG,
  }
}

export function rgb(c: RGB, alpha = 1): string {
  return alpha >= 1 ? `rgb(${c[0]}, ${c[1]}, ${c[2]})` : `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`
}

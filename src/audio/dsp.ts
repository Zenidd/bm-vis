/** Pure DSP helpers: no DOM, no Web Audio. Everything here is unit-tested. */

export const FREQ_MIN_HZ = 20
export const FREQ_MAX_HZ = 20000

/** Analysers report exact silence as −Infinity; interpolation needs a finite floor. */
const DB_FLOOR = -200

function finiteDb(v: number): number {
  return v > DB_FLOOR ? v : DB_FLOOR
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

export type NoteInfo = {
  /** e.g. "A4" */
  name: string
  /** Deviation from the nearest equal-tempered note, in cents (−50…+50). */
  cents: number
  midi: number
}

/** Upper edge of the displayed band for a given sample rate. */
export function displayMaxHz(sampleRate: number): number {
  return Math.min(FREQ_MAX_HZ, sampleRate * 0.5 * 0.99)
}

/** Position 0…1 of `hz` on a log axis from `fMin` to `fMax` (clamped). */
export function hzToLogPos(hz: number, fMin = FREQ_MIN_HZ, fMax = FREQ_MAX_HZ): number {
  if (hz <= fMin) return 0
  if (hz >= fMax) return 1
  return Math.log(hz / fMin) / Math.log(fMax / fMin)
}

/** Inverse of {@link hzToLogPos}. */
export function logPosToHz(pos: number, fMin = FREQ_MIN_HZ, fMax = FREQ_MAX_HZ): number {
  return fMin * Math.pow(fMax / fMin, pos)
}

/** FFT bin index (fractional) for a frequency. */
export function hzToBin(hz: number, sampleRate: number, fftSize: number): number {
  return (hz * fftSize) / sampleRate
}

/** Centre frequency of an FFT bin. */
export function binToHz(bin: number, sampleRate: number, fftSize: number): number {
  return (bin * sampleRate) / fftSize
}

/**
 * Resample a linear-frequency spectrum into `out.length` log-spaced columns.
 * Where a column spans several bins it takes their max (keeps narrow peaks visible in the treble);
 * where it falls between bins it interpolates (smooth bass).
 */
export function resampleLog(
  spectrum: ArrayLike<number>,
  sampleRate: number,
  fftSize: number,
  out: Float32Array,
  fMin = FREQ_MIN_HZ,
  fMax = displayMaxHz(sampleRate),
): void {
  const cols = out.length
  const maxBin = spectrum.length - 1
  if (cols === 0 || maxBin < 1) {
    out.fill(0)
    return
  }
  for (let c = 0; c < cols; c++) {
    const lo = hzToBin(logPosToHz(c / cols, fMin, fMax), sampleRate, fftSize)
    const hi = hzToBin(logPosToHz((c + 1) / cols, fMin, fMax), sampleRate, fftSize)
    if (hi - lo < 1) {
      const centre = Math.min((lo + hi) * 0.5, maxBin)
      const i0 = Math.floor(centre)
      const i1 = Math.min(i0 + 1, maxBin)
      const t = centre - i0
      const a = finiteDb(spectrum[i0]!)
      out[c] = a + (finiteDb(spectrum[i1]!) - a) * t
    } else {
      const a = Math.max(0, Math.ceil(lo))
      const b = Math.min(maxBin, Math.floor(hi))
      let m = -Infinity
      for (let i = a; i <= b; i++) {
        const v = finiteDb(spectrum[i]!)
        if (v > m) m = v
      }
      out[c] = m === -Infinity ? finiteDb(spectrum[Math.min(maxBin, a)]!) : m
    }
  }
}

/** Map a dB value into 0…1 over [minDb, maxDb] (clamped; NaN and −Infinity give 0). */
export function normDb(db: number, minDb: number, maxDb: number): number {
  if (!(db > -Infinity)) return 0
  const t = (db - minDb) / (maxDb - minDb)
  return t < 0 ? 0 : t > 1 ? 1 : t
}

/** Root-mean-square level of a time-domain block, in dBFS (−Infinity for silence). */
export function rmsDb(samples: ArrayLike<number>): number {
  const n = samples.length
  if (n === 0) return -Infinity
  let sum = 0
  for (let i = 0; i < n; i++) {
    const v = samples[i]!
    sum += v * v
  }
  return 20 * Math.log10(Math.sqrt(sum / n))
}

/** Absolute peak of a time-domain block, in dBFS. */
export function peakDb(samples: ArrayLike<number>): number {
  let m = 0
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]!)
    if (v > m) m = v
  }
  return 20 * Math.log10(m)
}

/**
 * Loudest bin between fMin and fMax, refined with parabolic interpolation on the dB values.
 * Returns null when nothing rises above `floorDb`.
 */
export function dominantFrequency(
  freqDb: ArrayLike<number>,
  sampleRate: number,
  fftSize: number,
  floorDb = -70,
  fMin = 30,
  fMax = 8000,
): { hz: number; db: number } | null {
  const maxBin = freqDb.length - 1
  const a = Math.max(1, Math.floor(hzToBin(fMin, sampleRate, fftSize)))
  const b = Math.min(maxBin - 1, Math.ceil(hzToBin(fMax, sampleRate, fftSize)))
  let best = -1
  let bestDb = floorDb
  for (let i = a; i <= b; i++) {
    const v = freqDb[i]!
    if (v > bestDb) {
      bestDb = v
      best = i
    }
  }
  if (best < 0) return null
  const l = freqDb[best - 1]!
  const c = freqDb[best]!
  const r = freqDb[best + 1]!
  const denom = l - 2 * c + r
  const offset = denom === 0 || !Number.isFinite(denom) ? 0 : (0.5 * (l - r)) / denom
  const clamped = Math.max(-0.5, Math.min(0.5, offset))
  return {
    hz: binToHz(best + clamped, sampleRate, fftSize),
    db: c - 0.25 * (l - r) * clamped,
  }
}

/** Nearest equal-tempered note (A4 = 440 Hz). */
export function hzToNote(hz: number, a4 = 440): NoteInfo | null {
  if (!(hz > 0) || !Number.isFinite(hz)) return null
  const midiFloat = 69 + 12 * Math.log2(hz / a4)
  const midi = Math.round(midiFloat)
  const cents = Math.round((midiFloat - midi) * 100)
  const octave = Math.floor(midi / 12) - 1
  const name = `${NOTE_NAMES[((midi % 12) + 12) % 12]}${octave}`
  return { name, cents, midi }
}

/**
 * Spectral centroid ("brightness") in Hz, weighting each bin by linear magnitude.
 * Returns 0 for silence.
 */
export function spectralCentroid(freqDb: ArrayLike<number>, sampleRate: number, fftSize: number): number {
  let num = 0
  let den = 0
  for (let i = 1; i < freqDb.length; i++) {
    const db = freqDb[i]!
    if (!Number.isFinite(db)) continue
    const mag = Math.pow(10, db / 20)
    num += mag * binToHz(i, sampleRate, fftSize)
    den += mag
  }
  return den > 0 ? num / den : 0
}

/** "440 Hz", "1.25 kHz" */
export function formatHz(hz: number): string {
  if (hz >= 1000) {
    const k = hz / 1000
    return `${k >= 10 ? k.toFixed(1) : k.toFixed(2)} kHz`
  }
  return `${hz >= 100 ? hz.toFixed(0) : hz.toFixed(1)} Hz`
}

/** Short axis label: "20", "250", "1k", "16k". */
export function axisHz(hz: number): string {
  return hz >= 1000 ? `${hz / 1000}k` : `${hz}`
}

/** "-12.3 dB", "-∞ dB" */
export function formatDb(db: number): string {
  return Number.isFinite(db) ? `${db.toFixed(1)} dB` : '−∞ dB'
}

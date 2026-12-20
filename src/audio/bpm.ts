/**
 * Rough tempo estimate from block energy (display only).
 * An onset is a jump in RMS above a slowly moving average; the tempo is the median
 * inter-onset interval, folded into a musical range.
 */

const MIN_GAP_S = 0.25
const MAX_INTERVALS = 16
const BPM_MIN = 70
const BPM_MAX = 180

export class BpmDetector {
  private avg = 0
  private lastOnset = -Infinity
  private readonly intervals: number[] = []
  private smoothed = 0

  reset(): void {
    this.avg = 0
    this.lastOnset = -Infinity
    this.intervals.length = 0
    this.smoothed = 0
  }

  /** Feed one block: linear RMS (0…1) and its timestamp in seconds. */
  push(rms: number, timeSec: number): void {
    const prevAvg = this.avg
    this.avg = prevAvg === 0 ? rms : prevAvg * 0.95 + rms * 0.05
    const isOnset = rms > 0.02 && rms > prevAvg * 1.35 && timeSec - this.lastOnset >= MIN_GAP_S
    if (!isOnset) return

    const dt = timeSec - this.lastOnset
    this.lastOnset = timeSec
    if (dt > 2) return
    this.intervals.push(dt)
    if (this.intervals.length > MAX_INTERVALS) this.intervals.shift()
    if (this.intervals.length < 4) return

    const bpm = foldBpm(60 / median(this.intervals))
    this.smoothed = this.smoothed === 0 ? bpm : this.smoothed * 0.8 + bpm * 0.2
  }

  /** Rounded BPM, or 0 while unknown. */
  get bpm(): number {
    return Math.round(this.smoothed)
  }
}

export function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}

/** Double or halve until the tempo sits in [BPM_MIN, BPM_MAX). */
export function foldBpm(bpm: number): number {
  if (!(bpm > 0) || !Number.isFinite(bpm)) return 0
  let b = bpm
  while (b < BPM_MIN) b *= 2
  while (b >= BPM_MAX) b /= 2
  return b
}

/** Simple RMS-peak BPM estimate from time-domain audio (for display only). */

let lastPeakT = 0
const intervals: number[] = []
let smoothedBpm = 0

export function resetBpmDetector(): void {
  lastPeakT = 0
  intervals.length = 0
  smoothedBpm = 0
}

export function updateBpmDetector(analyser: AnalyserNode, timeSec: number, scratch: Float32Array): void {
  const n = analyser.fftSize
  if (scratch.length < n) {
    return
  }
  analyser.getFloatTimeDomainData(scratch as Float32Array<ArrayBuffer>)

  let sum = 0
  for (let i = 0; i < n; i++) {
    const v = scratch[i]!
    sum += v * v
  }
  const rms = Math.sqrt(sum / n)

  const threshold = 0.07
  const minGap = 0.22
  if (rms < threshold) {
    return
  }
  if (timeSec - lastPeakT < minGap) {
    return
  }

  if (lastPeakT > 0) {
    const dt = timeSec - lastPeakT
    if (dt > 0.25 && dt < 1.4) {
      intervals.push(dt)
      while (intervals.length > 10) {
        intervals.shift()
      }
    }
  }
  lastPeakT = timeSec

  if (intervals.length >= 2) {
    const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length
    const bpm = Math.round(60 / avg)
    const clamped = Math.max(55, Math.min(195, bpm))
    smoothedBpm = smoothedBpm === 0 ? clamped : Math.round(smoothedBpm * 0.85 + clamped * 0.15)
  }
}

export function getBpmLabel(hasMic: boolean): string {
  if (!hasMic) {
    return '—'
  }
  if (smoothedBpm < 50) {
    return '···'
  }
  return String(smoothedBpm)
}

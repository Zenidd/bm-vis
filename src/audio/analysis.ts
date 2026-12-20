import { BpmDetector } from './bpm'
import { dominantFrequency, peakDb, rmsDb, spectralCentroid } from './dsp'

/** One snapshot of the analyser, shared by every visualizer and readout in a frame. */
export type AudioFrame = {
  /** Time-domain samples, −1…1, length = fftSize. */
  time: Float32Array
  /** Magnitude per bin in dBFS, length = fftSize / 2. */
  freqDb: Float32Array
  sampleRate: number
  fftSize: number
  /** Display gain (waveform multiplier). */
  gain: number
  /** Range the visualizers map to 0…1 (gain already applied as a dB offset). */
  minDb: number
  maxDb: number
  rmsDb: number
  peakDb: number
  dominant: { hz: number; db: number } | null
  centroidHz: number
  bpm: number
  /** Seconds, from performance.now(). */
  t: number
}

export class Analysis {
  private time = new Float32Array(0)
  private freqDb = new Float32Array(0)
  private readonly bpm = new BpmDetector()

  reset(): void {
    this.bpm.reset()
  }

  /** `gain` lifts the display: ×gain on the waveform, +20·log10(gain) dB on spectra. */
  read(analyser: AnalyserNode, t: number, gain: number): AudioFrame {
    const n = analyser.fftSize
    if (this.time.length !== n) {
      this.time = new Float32Array(n)
      this.freqDb = new Float32Array(n / 2)
    }
    analyser.getFloatTimeDomainData(this.time)
    analyser.getFloatFrequencyData(this.freqDb)
    const sampleRate = analyser.context.sampleRate
    const rms = rmsDb(this.time)
    this.bpm.push(Number.isFinite(rms) ? Math.pow(10, rms / 20) : 0, t)
    const lift = 20 * Math.log10(gain)
    return {
      time: this.time,
      freqDb: this.freqDb,
      sampleRate,
      fftSize: n,
      gain,
      minDb: analyser.minDecibels - lift,
      maxDb: analyser.maxDecibels - lift,
      rmsDb: rms,
      peakDb: peakDb(this.time),
      dominant: dominantFrequency(this.freqDb, sampleRate, n),
      centroidHz: spectralCentroid(this.freqDb, sampleRate, n),
      bpm: this.bpm.bpm,
      t,
    }
  }
}

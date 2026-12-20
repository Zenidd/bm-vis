import { describe, expect, it } from 'vitest'
import {
  axisHz,
  dominantFrequency,
  formatDb,
  formatHz,
  hzToLogPos,
  hzToNote,
  logPosToHz,
  normDb,
  peakDb,
  resampleLog,
  rmsDb,
  spectralCentroid,
} from '../src/audio/dsp'

const SR = 48000
const FFT = 4096

/** dB spectrum with a single peak (and a small spill into neighbours) at `hz`. */
function toneSpectrum(hz: number, floor = -100): Float32Array {
  const bins = new Float32Array(FFT / 2).fill(floor)
  const exact = (hz * FFT) / SR
  const i = Math.round(exact)
  bins[i] = -10
  bins[i - 1] = -10 - 6 - (exact - i) * 6
  bins[i + 1] = -10 - 6 + (exact - i) * 6
  return bins
}

describe('log axis', () => {
  it('maps endpoints and round-trips', () => {
    expect(hzToLogPos(20)).toBe(0)
    expect(hzToLogPos(20000)).toBe(1)
    expect(hzToLogPos(5)).toBe(0)
    expect(hzToLogPos(99999)).toBe(1)
    expect(logPosToHz(hzToLogPos(440))).toBeCloseTo(440, 6)
  })
  it('puts 632 Hz near the middle of 20 Hz–20 kHz', () => {
    expect(hzToLogPos(632.5)).toBeCloseTo(0.5, 2)
  })
})

describe('levels', () => {
  it('measures a full-scale sine as −3 dBFS RMS and 0 dBFS peak', () => {
    const s = Float32Array.from({ length: 4800 }, (_, i) => Math.sin((2 * Math.PI * 100 * i) / SR))
    expect(rmsDb(s)).toBeCloseTo(-3.01, 1)
    expect(peakDb(s)).toBeCloseTo(0, 2)
  })
  it('returns −Infinity for silence and empty input', () => {
    expect(rmsDb(new Float32Array(64))).toBe(-Infinity)
    expect(rmsDb([])).toBe(-Infinity)
  })
  it('normalises dB into 0…1 with clamping', () => {
    expect(normDb(-55, -100, -10)).toBeCloseTo(0.5)
    expect(normDb(-200, -100, -10)).toBe(0)
    expect(normDb(5, -100, -10)).toBe(1)
    expect(normDb(-Infinity, -100, -10)).toBe(0)
  })
})

describe('dominantFrequency', () => {
  it.each([110, 440, 1000, 3333])('finds %d Hz within one bin fraction', (hz) => {
    const r = dominantFrequency(toneSpectrum(hz), SR, FFT)
    expect(r).not.toBeNull()
    expect(Math.abs(r!.hz - hz)).toBeLessThan((SR / FFT) * 0.35)
  })
  it('returns null when nothing clears the floor', () => {
    expect(dominantFrequency(new Float32Array(FFT / 2).fill(-100), SR, FFT)).toBeNull()
  })
  it('ignores energy outside the search band', () => {
    expect(dominantFrequency(toneSpectrum(15000), SR, FFT)).toBeNull()
  })
})

describe('hzToNote', () => {
  it('names reference pitches', () => {
    expect(hzToNote(440)).toMatchObject({ name: 'A4', cents: 0, midi: 69 })
    expect(hzToNote(261.63)).toMatchObject({ name: 'C4', cents: 0 })
    expect(hzToNote(82.41)).toMatchObject({ name: 'E2' })
  })
  it('reports cents of detune', () => {
    const sharp = hzToNote(440 * Math.pow(2, 20 / 1200))!
    expect(sharp.name).toBe('A4')
    expect(sharp.cents).toBe(20)
    expect(hzToNote(440 * Math.pow(2, -30 / 1200))!.cents).toBe(-30)
  })
  it('rejects non-positive and non-finite input', () => {
    expect(hzToNote(0)).toBeNull()
    expect(hzToNote(-5)).toBeNull()
    expect(hzToNote(NaN)).toBeNull()
  })
})

describe('spectralCentroid', () => {
  it('sits at the frequency of a single tone', () => {
    expect(spectralCentroid(toneSpectrum(2000, -200), SR, FFT)).toBeGreaterThan(1900)
    expect(spectralCentroid(toneSpectrum(2000, -200), SR, FFT)).toBeLessThan(2100)
  })
  it('is higher for brighter spectra', () => {
    expect(spectralCentroid(toneSpectrum(6000, -200), SR, FFT)).toBeGreaterThan(
      spectralCentroid(toneSpectrum(300, -200), SR, FFT),
    )
  })
  it('is 0 when everything is −Infinity', () => {
    expect(spectralCentroid(new Float32Array(FFT / 2).fill(-Infinity), SR, FFT)).toBe(0)
  })
})

describe('resampleLog', () => {
  it('keeps a peak at the matching log column', () => {
    const out = new Float32Array(100)
    resampleLog(toneSpectrum(1000), SR, FFT, out, 20, 20000)
    const idx = out.indexOf(Math.max(...out))
    expect(idx / out.length).toBeCloseTo(hzToLogPos(1000), 1)
    expect(out[idx]).toBeCloseTo(-10, 0)
  })
  it('does not drop narrow treble peaks (max, not average)', () => {
    const out = new Float32Array(40)
    resampleLog(toneSpectrum(14000), SR, FFT, out, 20, 20000)
    expect(Math.max(...out)).toBeGreaterThan(-12)
  })
  it('never yields NaN when bins are −Infinity', () => {
    const spec = new Float32Array(FFT / 2).fill(-Infinity)
    spec[20] = -30
    const out = new Float32Array(112)
    resampleLog(spec, SR, FFT, out, 20, 20000)
    expect([...out].every((v) => Number.isFinite(v))).toBe(true)
    expect(normDb(NaN, -100, -10)).toBe(0)
  })
  it('handles an empty spectrum', () => {
    const out = new Float32Array(8).fill(1)
    resampleLog([], SR, FFT, out)
    expect([...out].every((v) => v === 0)).toBe(true)
  })
})

describe('formatting', () => {
  it('formats Hz, dB and axis labels', () => {
    expect(formatHz(440)).toBe('440 Hz')
    expect(formatHz(55.5)).toBe('55.5 Hz')
    expect(formatHz(1250)).toBe('1.25 kHz')
    expect(formatHz(12500)).toBe('12.5 kHz')
    expect(formatDb(-12.34)).toBe('-12.3 dB')
    expect(formatDb(-Infinity)).toBe('−∞ dB')
    expect(axisHz(500)).toBe('500')
    expect(axisHz(2000)).toBe('2k')
  })
})

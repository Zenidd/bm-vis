import { describe, expect, it } from 'vitest'
import { BpmDetector, foldBpm, median } from '../src/audio/bpm'

/** Feeds a pulse train at the given tempo, sampled at 60 blocks/s. */
function run(bpm: number, seconds: number): BpmDetector {
  const d = new BpmDetector()
  const period = 60 / bpm
  for (let i = 0; i < seconds * 60; i++) {
    const t = i / 60
    const phase = (t % period) / period
    d.push(phase < 0.08 ? 0.5 : 0.03, t)
  }
  return d
}

describe('BpmDetector', () => {
  it.each([90, 120, 140])('locks onto %d BPM', (bpm) => {
    expect(Math.abs(run(bpm, 20).bpm - bpm)).toBeLessThanOrEqual(4)
  })
  it('reports 0 for silence', () => {
    const d = new BpmDetector()
    for (let i = 0; i < 600; i++) d.push(0.001, i / 60)
    expect(d.bpm).toBe(0)
  })
  it('reset() clears state', () => {
    const d = run(120, 15)
    expect(d.bpm).toBeGreaterThan(0)
    d.reset()
    expect(d.bpm).toBe(0)
  })
})

describe('helpers', () => {
  it('folds tempos into 70–180', () => {
    expect(foldBpm(60)).toBe(120)
    expect(foldBpm(240)).toBe(120)
    expect(foldBpm(100)).toBe(100)
    expect(foldBpm(0)).toBe(0)
  })
  it('computes the median', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(2.5)
  })
})

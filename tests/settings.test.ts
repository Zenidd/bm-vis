import { describe, expect, it } from 'vitest'
import { DEFAULTS, loadSettings, parseSettings, saveSettings } from '../src/ui/settings'
import { findTrigger } from '../src/viz/wave'

describe('settings', () => {
  it('falls back to defaults for garbage', () => {
    expect(parseSettings(null)).toEqual(DEFAULTS)
    expect(parseSettings('x')).toEqual(DEFAULTS)
    expect(parseSettings({ mode: 'nope', theme: 3, gain: 'loud' })).toEqual(DEFAULTS)
  })
  it('clamps numbers and keeps valid values', () => {
    const s = parseSettings({ gain: 99, hue: -999, brightness: 1.1, mode: 'radar', theme: 'digital', highContrast: true })
    expect(s).toMatchObject({ gain: 4, hue: -40, brightness: 1.1, mode: 'radar', theme: 'digital', highContrast: true })
  })
  it('round-trips through storage and survives broken JSON', () => {
    const mem = new Map<string, string>()
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
    saveSettings({ ...DEFAULTS, mode: 'wave', gain: 2 }, storage)
    expect(loadSettings(storage)).toMatchObject({ mode: 'wave', gain: 2 })
    mem.set('bm-vis:settings', '{oops')
    expect(loadSettings(storage)).toEqual(DEFAULTS)
  })
})

describe('findTrigger', () => {
  it('finds the first rising zero crossing', () => {
    const s = [0.3, -0.2, -0.1, 0.2, 0.5, 0.1, ...new Array(20).fill(0)]
    expect(findTrigger(s, 4)).toBe(3)
  })
  it('returns 0 when there is none', () => {
    expect(findTrigger(new Array(32).fill(0.5), 8)).toBe(0)
  })
})

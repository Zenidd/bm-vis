import type { Theme } from '../viz/theme'
import type { ModeId } from '../viz/types'

export type Settings = {
  theme: Theme
  mode: ModeId
  gain: number
  hue: number
  brightness: number
  persistence: boolean
  highContrast: boolean
}

export const MODE_IDS: readonly ModeId[] = ['wave', 'spectrum', 'spectrogram', 'waterfall', 'radar']

export const DEFAULTS: Settings = {
  theme: 'analog',
  mode: 'spectrum',
  gain: 1.25,
  hue: 0,
  brightness: 1,
  persistence: true,
  highContrast: false,
}

const KEY = 'bm-vis:settings'

function num(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback
}

/** Accepts anything (old or hand-edited storage) and returns valid settings. */
export function parseSettings(raw: unknown): Settings {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    theme: o.theme === 'digital' || o.theme === 'analog' ? o.theme : DEFAULTS.theme,
    mode: MODE_IDS.includes(o.mode as ModeId) ? (o.mode as ModeId) : DEFAULTS.mode,
    gain: num(o.gain, 0.25, 4, DEFAULTS.gain),
    hue: num(o.hue, -40, 40, DEFAULTS.hue),
    brightness: num(o.brightness, 0.7, 1.4, DEFAULTS.brightness),
    persistence: typeof o.persistence === 'boolean' ? o.persistence : DEFAULTS.persistence,
    highContrast: typeof o.highContrast === 'boolean' ? o.highContrast : DEFAULTS.highContrast,
  }
}

export function loadSettings(storage: Pick<Storage, 'getItem'> = localStorage): Settings {
  try {
    const s = storage.getItem(KEY)
    return parseSettings(s ? JSON.parse(s) : null)
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveSettings(s: Settings, storage: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    storage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* private mode / quota: settings just won't persist */
  }
}

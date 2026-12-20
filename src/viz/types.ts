import type { AudioFrame } from '../audio/analysis'
import type { ViewOptions } from './theme'

export type ModeId = 'wave' | 'spectrum' | 'spectrogram' | 'waterfall' | 'radar'

export type Size = { w: number; h: number; dpr: number }

export interface Visualizer {
  readonly id: ModeId
  readonly label: string
  /** Which canvas it draws on. */
  readonly surface: '2d' | 'webgl'
  resize(size: Size): void
  /** Forget history (on mode/theme switch). */
  reset(): void
  /** `frame` is null when no source is active. */
  render(frame: AudioFrame | null, opts: ViewOptions, t: number): void
}

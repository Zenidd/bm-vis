/**
 * Owns the AudioContext and the single AnalyserNode every visualizer reads from,
 * and swaps the input feeding it: microphone, an audio file, or a browser tab.
 */

export type SourceKind = 'mic' | 'file' | 'tab'

export type SourceInfo = {
  kind: SourceKind
  /** Human label: device name, file name or "Tab audio". */
  label: string
}

export type EngineEvent =
  | { type: 'source'; source: SourceInfo | null }
  | { type: 'transport'; playing: boolean; currentTime: number; duration: number }
  | { type: 'ended-track' }

type Listener = (e: EngineEvent) => void

export const FFT_SIZE = 4096

export class AudioEngine {
  private ctx: AudioContext | null = null
  private analyserNode: AnalyserNode | null = null
  private silent: GainNode | null = null
  private currentSource: AudioNode | null = null
  private stream: MediaStream | null = null
  private media: HTMLAudioElement | null = null
  private objectUrl: string | null = null
  private info: SourceInfo | null = null
  private readonly listeners = new Set<Listener>()

  get analyser(): AnalyserNode | null {
    return this.info ? this.analyserNode : null
  }

  get source(): SourceInfo | null {
    return this.info
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 48000
  }

  static tabCaptureSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia)
  }

  on(fn: Listener): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(e: EngineEvent): void {
    this.listeners.forEach((fn) => fn(e))
  }

  private async ensureContext(): Promise<{ ctx: AudioContext; analyser: AnalyserNode }> {
    if (!this.ctx || !this.analyserNode || !this.silent) {
      const ctx = new AudioContext()
      const analyser = ctx.createAnalyser()
      analyser.fftSize = FFT_SIZE
      analyser.smoothingTimeConstant = 0.55
      analyser.minDecibels = -100
      analyser.maxDecibels = -10
      // Analyser → zero-gain → destination keeps the graph pulling on browsers that
      // otherwise idle an analyser with no output.
      const silent = ctx.createGain()
      silent.gain.value = 0
      analyser.connect(silent)
      silent.connect(ctx.destination)
      this.ctx = ctx
      this.analyserNode = analyser
      this.silent = silent
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume()
    return { ctx: this.ctx, analyser: this.analyserNode }
  }

  async useMic(): Promise<void> {
    const { ctx, analyser } = await this.ensureContext()
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
    this.teardown()
    const node = ctx.createMediaStreamSource(stream)
    node.connect(analyser)
    this.currentSource = node
    this.stream = stream
    const label = stream.getAudioTracks()[0]?.label || 'Microphone'
    this.setInfo({ kind: 'mic', label })
  }

  async useTab(): Promise<void> {
    // Chrome only hands out tab audio together with a video track.
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
    stream.getVideoTracks().forEach((t) => t.stop())
    const track = stream.getAudioTracks()[0]
    if (!track) {
      stream.getTracks().forEach((t) => t.stop())
      throw new Error('No audio shared. Pick a tab and tick “Share tab audio”.')
    }
    const { ctx, analyser } = await this.ensureContext()
    this.teardown()
    const node = ctx.createMediaStreamSource(new MediaStream([track]))
    node.connect(analyser)
    this.currentSource = node
    this.stream = stream
    track.addEventListener('ended', () => {
      if (this.stream === stream) this.stop()
    })
    this.setInfo({ kind: 'tab', label: track.label || 'Tab audio' })
  }

  async useFile(file: File): Promise<void> {
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|oga|flac|m4a|aac|opus|webm)$/i.test(file.name)) {
      throw new Error(`“${file.name}” is not an audio file.`)
    }
    const { ctx, analyser } = await this.ensureContext()
    this.teardown()
    const url = URL.createObjectURL(file)
    const el = new Audio()
    el.src = url
    el.preload = 'auto'
    // A media element can only be wrapped once, so each file gets a fresh element.
    const node = ctx.createMediaElementSource(el)
    node.connect(analyser)
    node.connect(ctx.destination)
    this.currentSource = node
    this.media = el
    this.objectUrl = url
    const sendTransport = (): void => {
      if (this.media !== el) return
      this.emit({
        type: 'transport',
        playing: !el.paused,
        currentTime: el.currentTime,
        duration: Number.isFinite(el.duration) ? el.duration : 0,
      })
    }
    ;['play', 'pause', 'timeupdate', 'durationchange', 'seeked'].forEach((ev) => el.addEventListener(ev, sendTransport))
    el.addEventListener('ended', () => {
      if (this.media === el) this.emit({ type: 'ended-track' })
    })
    el.addEventListener('error', () => {
      if (this.media === el) this.stop()
    })
    this.setInfo({ kind: 'file', label: file.name })
    // Some browsers refuse autoplay after an async gap; the user can still press play.
    await el.play().catch(sendTransport)
  }

  togglePlay(): void {
    const el = this.media
    if (!el) return
    if (el.paused) void el.play()
    else el.pause()
  }

  /** Seek to a fraction 0…1 of the current file. */
  seek(fraction: number): void {
    const el = this.media
    if (!el || !Number.isFinite(el.duration)) return
    el.currentTime = Math.max(0, Math.min(1, fraction)) * el.duration
  }

  stop(): void {
    this.teardown()
    this.setInfo(null)
  }

  private setInfo(info: SourceInfo | null): void {
    this.info = info
    this.emit({ type: 'source', source: info })
  }

  private teardown(): void {
    try {
      this.currentSource?.disconnect()
    } catch {
      /* already disconnected */
    }
    this.currentSource = null
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    if (this.media) {
      this.media.pause()
      this.media.removeAttribute('src')
      this.media.load()
      this.media = null
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl)
      this.objectUrl = null
    }
  }
}

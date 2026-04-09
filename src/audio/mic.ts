export type MicHandle = {
  context: AudioContext
  analyser: AnalyserNode
  stop: () => void
}

export async function startMicrophone(): Promise<MicHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  })

  const context = new AudioContext()
  await context.resume()

  const source = context.createMediaStreamSource(stream)
  const analyser = context.createAnalyser()
  analyser.fftSize = 4096
  analyser.smoothingTimeConstant = 0.2

  /** Route analyser to destination at zero gain so the graph runs (required on several browsers). */
  const silentOut = context.createGain()
  silentOut.gain.value = 0
  source.connect(analyser)
  analyser.connect(silentOut)
  silentOut.connect(context.destination)

  const stop = (): void => {
    try {
      source.disconnect()
      analyser.disconnect()
      silentOut.disconnect()
    } catch {
      /* already torn down */
    }
    stream.getTracks().forEach((t) => t.stop())
    void context.close()
  }

  return { context, analyser, stop }
}

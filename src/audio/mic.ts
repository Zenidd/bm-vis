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
  analyser.smoothingTimeConstant = 0.35

  source.connect(analyser)

  const stop = (): void => {
    source.disconnect()
    analyser.disconnect()
    stream.getTracks().forEach((t) => t.stop())
    void context.close()
  }

  return { context, analyser, stop }
}

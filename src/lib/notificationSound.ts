export function playNotificationSound() {
  try {
    const AudioCtx = window.AudioContext
    const ctx = new AudioCtx()
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = 880
    gain.gain.value = 0.15
    oscillator.connect(gain)
    gain.connect(ctx.destination)
    oscillator.start()
    oscillator.stop(ctx.currentTime + 0.25)
    oscillator.onended = () => void ctx.close()
  } catch {
    // Audio not available (e.g. no user gesture yet) -- silently skip.
  }
}

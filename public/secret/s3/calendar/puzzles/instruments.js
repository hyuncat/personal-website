import { rhythm } from './score.js'

// Each MS Basic recording has 25 isolated keys, two seconds each, from C4.
// Decode only the voices the player selects. The Web Audio clock keeps the
// eighths even when the browser is busy painting the score.
export function instruments(report) {
  let context
  const buffers = new Map()
  let track
  let frame
  let generation = 0

  function prepare(voice) {
    if (!buffers.has(voice)) {
      const file = new URL(`../sounds/${voice}.mp3`, import.meta.url)
      const bytes = fetch(file)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .catch(() => null)
      buffers.set(voice, { bytes })
    }
    return buffers.get(voice)
  }

  function stop() {
    generation++
    cancelAnimationFrame(frame)
    if (!track) return
    track.gain.setTargetAtTime(0, context.currentTime, 0.005)
    track = null
  }

  async function play(voice, notes, { follow, sustain, freePlay } = {}) {
    const current = generation
    report('')
    try {
      // Resume inside the user gesture, including when the first fetch is pending.
      context ??= new AudioContext()
      const sample = prepare(voice)
      sample.decoded ??= sample.bytes.then(
        (data) => data && context.decodeAudioData(data),
      )
      const [buffer] = await Promise.all([sample.decoded, context.resume()])
      if (current !== generation) return
      if (!buffer) throw Error()
      const out = follow ? (track = context.createGain()) : context.destination
      if (follow) out.connect(context.destination)
      const eighth = 0.34
      const start = context.currentTime + 0.008
      const durations = rhythm(notes, freePlay)
      notes.forEach((pitch, i) => {
        if (!durations[i]) return
        const when = start + i * eighth
        const hold = follow
          ? durations[i] * eighth - 0.045
          : sustain
            ? 4 * eighth
            : 0.42
        const release = voice === 'flute' || voice === 'violin' ? 0.12 : 0.43
        const source = context.createBufferSource()
        source.buffer = buffer
        const env = context.createGain()
        env.gain.setValueAtTime(1, when + hold)
        env.gain.exponentialRampToValueAtTime(0.0001, when + hold + release)
        source.connect(env).connect(out)
        source.start(when, (pitch - 60) * 2, hold + release)
      })
      if (!follow) return
      const slots = durations.reduce((sum, n) => sum + n, 0)
      let active = -1
      function update() {
        const slot = Math.floor((context.currentTime - start) / eighth)
        if (slot >= slots) return follow(-1)
        const i = Math.min(notes.length - 1, slot)
        if (i !== active) follow(i)
        active = i
        frame = requestAnimationFrame(update)
      }
      update()
    } catch {
      buffers.delete(voice)
      if (current !== generation) return
      report('Sound unavailable. Try again or reopen the calendar.')
      follow?.(-1)
    }
  }

  function dispose() {
    stop()
    context?.close()
  }
  return { prepare, play, stop, dispose }
}

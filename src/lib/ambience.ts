/** A quiet generative pad (Web Audio, no files). Starts only after a user gesture. */
let ctx: AudioContext | null = null
let master: GainNode | null = null
const oscillators: { node: OscillatorNode; ratio: number }[] = []
const LEVEL = 0.05
/** Root note per chapter, in Hz. */
const ROOTS = [55, 61.74, 65.41, 48.99, 73.42, 58.27, 65.41, 55]
let on = false

function ramp(v: number, seconds: number) {
  if (!ctx || !master) return
  master.gain.cancelScheduledValues(ctx.currentTime)
  master.gain.setTargetAtTime(v, ctx.currentTime, seconds)
}

function build() {
  ctx = new AudioContext()
  master = ctx.createGain()
  master.gain.value = 0
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 420
  const lfo = ctx.createOscillator()
  const depth = ctx.createGain()
  lfo.frequency.value = 0.06
  depth.gain.value = 180
  lfo.connect(depth).connect(filter.frequency)
  lfo.start()
  for (const [ratio, detune, level] of [
    [1, -4, 0.5],
    [1.5, 5, 0.28],
    [2, -7, 0.3],
    [3, 8, 0.12],
    [4, 3, 0.07],
  ]) {
    const node = ctx.createOscillator()
    node.type = 'sawtooth'
    node.frequency.value = ROOTS[0] * ratio
    node.detune.value = detune
    const gain = ctx.createGain()
    gain.gain.value = level
    node.connect(gain).connect(filter)
    node.start()
    oscillators.push({ node, ratio })
  }
  filter.connect(master).connect(ctx.destination)
}

export const ambience = {
  start() {
    if (!ctx) build()
    on = true
    void ctx?.resume()
    ramp(LEVEL, 2)
  },
  stop() {
    on = false
    ramp(0, 0.4)
  },
  /** Lower the pad while the voice is speaking. */
  duck(speaking: boolean) {
    if (on) ramp(speaking ? LEVEL * 0.45 : LEVEL, 0.6)
  },
  chapter(c: number) {
    if (!ctx) return
    const now = ctx.currentTime
    for (const { node, ratio } of oscillators) node.frequency.setTargetAtTime((ROOTS[c] ?? 55) * ratio, now, 1.8)
  },
}

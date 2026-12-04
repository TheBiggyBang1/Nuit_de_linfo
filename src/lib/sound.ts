/**
 * The museum's mix: score, room tones, transitions and voice on one Web Audio graph.
 * Nothing plays, and no audio context exists, before a visitor's gesture calls `start`.
 *
 *   score ─ carve ─ duck ─┐
 *   rooms ──────── duck ──┤
 *   transitions ──────────┼─ limiter ─ out
 *   voice ────────────────┘
 *
 * Each hall has two stems on the same chords, `past` and `future`, always in step; the
 * turn of time is a crossfade between them. Files come from scripts/audio/score.py.
 */
import { TURN } from '@/config/acts'
import { CHAPTERS } from '@/config/chapters'
import { journey, milestoneAt } from '@/state/journey'
import { getState, useStore } from '@/state/store'
import { smooth } from './math'

/** Seconds between two starts of a loop; files are longer, so their ends overlap. */
const STEM_PERIOD = 48
const ROOM_PERIOD = 16
const ROOM_FADE = 4
/** Journey jumps larger than this are cuts made by a control, not travel. */
const JUMP = 0.06

const url = (name: string) => `${import.meta.env.BASE_URL}audio/${name}.mp3`
const score = (name: string) => `score/${name}`

type RoomTone = 'hush' | 'wind' | 'mars' | 'rocket' | 'heart' | 'hum' | 'neural' | 'nature'

/** Which room tones are heard, and how loudly, at a moment of the visit. */
function roomsAt(chapter: number, act: number, t: number): Partial<Record<RoomTone, number>> {
  switch (CHAPTERS[chapter].id) {
    case 'prologue':
      return act === 0 ? { hush: 1 } : { hush: 0.5, wind: 0.5 }
    case 'ai':
      return t < TURN ? { hush: 0.5, hum: 0.5 } : { hum: 0.5, neural: 0.9 }
    case 'medicine':
      return t < TURN ? { heart: 1 } : { heart: 0.7, neural: 0.5 }
    case 'space':
      // the engines swell until touchdown, then stop
      if (act === 0) return { wind: 0.6, rocket: smooth(0, 0.14, t) ** 1.5 * (1 - smooth(0.15, 0.158, t)) }
      if (act === 2) return { hush: 1 }
      return { mars: act === 1 ? 1 : 0.7 }
    case 'energy':
      return t < TURN ? { wind: 1 } : { hum: 1, wind: 0.3 }
    case 'body':
      return t < TURN ? { neural: 0.8, hush: 0.4 } : { neural: 0.6, heart: 0.8 }
    case 'environment':
      return act === 0 ? { hush: 1 } : act === 1 ? { mars: 0.4, wind: 0.8 } : { nature: 1, wind: 0.25 }
    default:
      return { hush: 0.8, nature: 0.35 * smooth(0.5, 1, t) }
  }
}

// ── files ────────────────────────────────────────────────────────────────────

const bytes = new Map<string, Promise<ArrayBuffer | null>>()
const buffers = new Map<string, Promise<AudioBuffer | null>>()

function fetchBytes(name: string) {
  let p = bytes.get(name)
  if (!p) {
    p = fetch(url(name))
      // a dev server may answer a missing file with the page itself
      .then((r) => (r.ok && !r.headers.get('content-type')?.includes('html') ? r.arrayBuffer() : null))
      .catch(() => null)
    bytes.set(name, p)
  }
  return p
}

let ctx: AudioContext | null = null

function load(name: string) {
  let p = buffers.get(name)
  if (!p) {
    p = fetchBytes(name)
      .then((b) => (b && ctx ? ctx.decodeAudioData(b) : null))
      .catch(() => null)
      .then((buffer) => {
        bytes.delete(name)
        if (!buffer) buffers.delete(name)
        return buffer
      })
    buffers.set(name, p)
  }
  return p
}

// ── graph ────────────────────────────────────────────────────────────────────

interface Graph {
  out: GainNode
  score: GainNode
  carve: BiquadFilterNode
  scoreDuck: GainNode
  rooms: GainNode
  roomsDuck: GainNode
  fx: GainNode
  voice: GainNode
}
let graph: Graph | null = null

function build() {
  ctx = new AudioContext()
  const gain = (v: number) => new GainNode(ctx!, { gain: v })
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -7, knee: 5, ratio: 12, attack: 0.003, release: 0.18 })
  const out = gain(0)
  limiter.connect(out).connect(ctx.destination)
  // a dip where consonants live, only while someone speaks
  const carve = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 2100, Q: 0.7, gain: 0 })
  graph = { out, carve, score: gain(1.5), scoreDuck: gain(1), rooms: gain(1), roomsDuck: gain(1), fx: gain(0.9), voice: gain(1.25) }
  graph.score.connect(carve).connect(graph.scoreDuck).connect(limiter)
  graph.rooms.connect(graph.roomsDuck).connect(limiter)
  graph.fx.connect(limiter)
  graph.voice.connect(limiter)
}

function glide(param: AudioParam, v: number, tau: number) {
  if (!ctx) return
  param.cancelScheduledValues(ctx.currentTime)
  param.setTargetAtTime(v, ctx.currentTime, tau)
}

function duck(speaking: boolean) {
  if (!graph) return
  glide(graph.scoreDuck.gain, speaking ? 0.4 : 1, speaking ? 0.22 : 0.9)
  glide(graph.roomsDuck.gain, speaking ? 0.55 : 1, speaking ? 0.22 : 0.9)
  glide(graph.carve.gain, speaking ? -4.5 : 0, speaking ? 0.22 : 0.9)
}

// ── loops ────────────────────────────────────────────────────────────────────

/** A file restarted every `period` seconds over its own tail. */
class Loop {
  readonly gain: GainNode
  private playing = new Set<AudioBufferSourceNode>()
  private next = 0
  private level = 0
  private dead = false

  constructor(
    private buffer: AudioBuffer,
    private period: number,
    to: AudioNode,
    at: number,
    offset = 0,
  ) {
    this.gain = new GainNode(ctx!, { gain: 0 })
    this.gain.connect(to)
    this.start(at, offset)
    this.next = at + period - offset
  }

  private start(at: number, offset = 0) {
    const s = new AudioBufferSourceNode(ctx!, { buffer: this.buffer })
    s.connect(this.gain)
    s.start(at, offset)
    s.onended = () => this.playing.delete(s)
    this.playing.add(s)
  }

  /** Books the next pass a little ahead of time. */
  tick() {
    if (this.dead || ctx!.currentTime < this.next - 1) return
    this.start(Math.max(this.next, ctx!.currentTime))
    this.next += this.period
  }

  to(v: number, tau: number) {
    if (Math.abs(v - this.level) < 0.004) return
    this.level = v
    glide(this.gain.gain, v, tau)
  }

  end(tau: number) {
    if (this.dead) return
    this.dead = true
    glide(this.gain.gain, 0, tau)
    window.setTimeout(() => {
      for (const s of this.playing) s.stop()
      this.gain.disconnect()
    }, tau * 6000)
  }
}

interface Cue {
  chapter: number
  past?: Loop
  future?: Loop
}
let cue: Cue | null = null
const rooms = new Map<RoomTone, Loop | 'loading' | 'missing'>()
let nextHall = 0

const stemsOf = (chapter: number) => {
  const ch = CHAPTERS[chapter]
  if (!ch) return []
  return ch.kind === 'exhibition' ? [score(`${ch.id}-past`), score(`${ch.id}-future`)] : [score(`${ch.id}-past`)]
}

function enterHall(chapter: number) {
  cue?.past?.end(1.3)
  cue?.future?.end(1.3)
  const mine: Cue = { chapter }
  cue = mine
  // decoded stems are large: keep this hall and the next
  const keep = new Set([...stemsOf(chapter), ...stemsOf(chapter + 1)])
  for (const name of buffers.keys()) if (/^score\/\w+-(past|future)$/.test(name) && !keep.has(name)) buffers.delete(name)

  void Promise.all(stemsOf(chapter).map(load)).then(([past, future]) => {
    if (cue !== mine || !ctx || !graph) return
    const at = ctx.currentTime + 0.1
    if (past) mine.past = new Loop(past, STEM_PERIOD, graph.score, at)
    if (future) mine.future = new Loop(future, STEM_PERIOD, graph.score, at)
    mix(0.7)
  })
  window.clearTimeout(nextHall)
  nextHall = window.setTimeout(() => stemsOf(chapter + 1).forEach((s) => void load(s)), 5000)
}

function mix(tau: number) {
  if (!cue) return
  const { t } = journey
  const turned = cue.future ? smooth(TURN - 0.05, TURN + 0.05, t) : 0
  cue.past?.to(Math.cos(turned * Math.PI * 0.42), tau)
  cue.future?.to(Math.sin((turned * Math.PI) / 2), tau)
}

function mixRooms() {
  if (!ctx || !graph) return
  const want = roomsAt(journey.chapter, journey.act, journey.t)
  for (const [tone, loop] of rooms) {
    if (typeof loop === 'string') continue
    if (want[tone] === undefined) {
      loop.end(0.7)
      rooms.delete(tone)
      buffers.delete(score(`bed-${tone}`))
    } else {
      loop.to(want[tone], tone === 'rocket' ? 0.1 : 0.6)
      loop.tick()
    }
  }
  for (const tone of Object.keys(want) as RoomTone[]) {
    if (rooms.has(tone)) continue
    rooms.set(tone, 'loading')
    void load(score(`bed-${tone}`)).then((buffer) => {
      if (!buffer) return void rooms.set(tone, 'missing')
      rooms.delete(tone)
      if (!ctx || !graph || !on) return
      rooms.set(tone, new Loop(buffer, ROOM_PERIOD, graph.rooms, ctx.currentTime, ROOM_FADE))
    })
  }
}

// ── transitions ──────────────────────────────────────────────────────────────

type Effect = 'whoosh' | 'riser' | 'impact' | 'entrance' | 'chime'
const EFFECTS: Effect[] = ['whoosh', 'riser', 'impact', 'entrance', 'chime']

async function effect(name: Effect, level = 1, offset = 0, side = 0) {
  const buffer = await load(score(`fx-${name}`))
  if (!buffer || !ctx || !graph || !on) return null
  const gain = new GainNode(ctx, { gain: level })
  const s = new AudioBufferSourceNode(ctx, { buffer })
  s.connect(gain).connect(new StereoPannerNode(ctx, { pan: side })).connect(graph.fx)
  s.start(0, offset)
  return gain
}

/** Seconds a guided tour takes from the end of the past to the turn of time. */
const RISER_LEAD = 2.5
const RISER_LENGTH = 3.2
let riser: Promise<GainNode | null> | null = null

function endRiser() {
  void riser?.then((g) => g && glide(g.gain, 0, 0.03))
  riser = null
}

let was = { t: 0, chapter: -1, act: 0 }

/** Compares this moment with the last one and sounds whatever was crossed. */
function listen() {
  const now = { t: journey.t, chapter: journey.chapter, act: journey.act }
  const before = was
  was = now
  if (now.chapter !== before.chapter) {
    enterHall(now.chapter)
    endRiser()
    if (before.chapter >= 0) void effect('whoosh', 0.8)
    void effect('entrance')
    return
  }
  mix(0.25)
  cue?.past?.tick()
  cue?.future?.tick()
  const moved = now.t - before.t
  if (Math.abs(moved) > JUMP || moved === 0) return
  const crossed = (x: number) => before.t < x && now.t >= x
  const ch = CHAPTERS[now.chapter]
  if (now.act !== before.act) {
    const turning = ch.kind === 'exhibition' && crossed(TURN)
    endRiser()
    void effect(turning ? 'impact' : 'whoosh', turning ? 1 : 0.9)
  }
  if (ch.kind !== 'exhibition') return
  if (crossed(0.47)) riser = effect('riser', 0.8, getState().playing ? RISER_LENGTH - RISER_LEAD : 0.4)
  for (const era of ['past', 'future'] as const)
    ch[era].milestones.forEach((_, i, list) => {
      if (crossed(milestoneAt(era, i, list))) void effect('chime', 0.9, 0, era === 'past' ? -0.35 : 0.35)
    })
}

// ── voice ────────────────────────────────────────────────────────────────────

let speaking: { source: AudioBufferSourceNode; gain: GainNode } | null = null
let line = 0

function hush() {
  line++
  duck(false)
  if (!speaking || !ctx) return
  const { source, gain } = speaking
  speaking = null
  glide(gain.gain, 0, 0.06)
  source.stop(ctx.currentTime + 0.4)
}

/** True once the recorded line has been delivered, false when there is nothing to play. */
async function say(id: string, seconds: number): Promise<boolean> {
  hush()
  const mine = line
  const buffer = await load(`voice/${id}`)
  if (!buffer || !ctx || !graph) return false
  if (mine !== line) return true
  const source = new AudioBufferSourceNode(ctx, { buffer })
  const gain = new GainNode(ctx)
  source.connect(gain).connect(graph.voice)
  speaking = { source, gain }
  duck(true)
  source.start()
  return new Promise((done) => {
    // the file ends with its reverberation: the line is over before it
    window.setTimeout(() => {
      if (mine === line) duck(false)
      done(true)
    }, seconds * 1000 + 150)
  })
}

// ── control ──────────────────────────────────────────────────────────────────

let on = false
let timer = 0
let sleep = 0

export const sound = {
  /** Call from a visitor's gesture: browsers only let audio begin there. */
  start() {
    if (!ctx) build()
    window.clearTimeout(sleep)
    void ctx!.resume()
    if (on) return
    on = true
    was = { ...was, chapter: -1 }
    glide(graph!.out.gain, 1, 0.5)
    EFFECTS.forEach((e) => void load(score(`fx-${e}`)))
    timer = window.setInterval(() => {
      listen()
      mixRooms()
    }, 60)
  },

  stop() {
    if (!on || !graph) return
    on = false
    window.clearInterval(timer)
    hush()
    endRiser()
    glide(graph.out.gain, 0, 0.15)
    cue?.past?.end(0.3)
    cue?.future?.end(0.3)
    cue = null
    for (const loop of rooms.values()) if (typeof loop !== 'string') loop.end(0.3)
    rooms.clear()
    sleep = window.setTimeout(() => void ctx?.suspend(), 2200)
  },

  say,
  hush,
  duck,

  /** Fetch a line before it is needed. */
  prepare(id: string) {
    if (ctx) void load(`voice/${id}`)
  },

  /** What is sounding now, for `?debug`. */
  state: () => ({ on, context: ctx?.state, hall: cue?.chapter, stems: [cue?.past, cue?.future].map((l) => l?.gain.gain.value.toFixed(2)), rooms: [...rooms.keys()], speaking: Boolean(speaking), duck: graph?.scoreDuck.gain.value.toFixed(2) }),
}

// the first sounds are fetched while the title is on screen, so Begin answers at once
useStore.subscribe((s, prev) => {
  if (s.phase === 'opening' && prev.phase === 'loading' && !s.muted)
    [...stemsOf(0), score('fx-entrance'), score('bed-hush'), 'voice/prologue-01'].forEach((n) => void fetchBytes(n))
})

/**
 * Turns the data-driven shots into camera paths, one per act. Inside an act the move is a single
 * unbroken monotone cubic (no overshoot, natural easing); between acts the film cuts.
 * Channels: position xyz, target xyz, fov, side (-1 subject left … +1 subject right), roll.
 */
import { ACTS, TURN } from '@/config/acts'
import { CHAPTERS, CHAPTER_RANGE, type Exhibition, type Vec3 } from '@/config/chapters'
import { SEGMENTS } from '@/config/narration'
import { HALL_POSITION } from '@/config/world'

export const CHANNELS = 8
type Key = { p: number; v: number[] }
interface Path {
  keys: Key[]
  tangents: Float64Array[]
}

const SIDE: Record<string, number> = { intro: 1, past: 1, why: 1, shift: 0, future: -1, impact: -1 }

function tangentsOf(keys: Key[]): Float64Array[] {
  const N = keys.length
  return Array.from({ length: CHANNELS }, (_, c) => {
    const d = new Float64Array(N - 1)
    const m = new Float64Array(N)
    for (let i = 0; i < N - 1; i++) d[i] = (keys[i + 1].v[c] - keys[i].v[c]) / (keys[i + 1].p - keys[i].p)
    m[0] = d[0]
    m[N - 1] = d[N - 2]
    for (let i = 1; i < N - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0
      else {
        const h0 = keys[i].p - keys[i - 1].p
        const h1 = keys[i + 1].p - keys[i].p
        const w1 = 2 * h1 + h0
        const w2 = h1 + 2 * h0
        m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
      }
    }
    return m
  })
}

const PATHS: Path[][] = ACTS.map((acts, chapter) => {
  const hall = HALL_POSITION[CHAPTERS[chapter].id]
  const [gs, ge] = CHAPTER_RANGE[chapter]
  const { actShots } = CHAPTERS[chapter] as Exhibition
  return acts.map(([from, to], act) => {
    const keys: Key[] = []
    const own = actShots?.[act]
    if (own) {
      const { pos, target: g, drift = pos, fov = 45 } = own
      const key = (t: number, [x, y, z]: Vec3): Key => ({
        p: gs + (ge - gs) * t,
        v: [hall.x + x, hall.y + y, hall.z + z, hall.x + g[0], hall.y + g[1], hall.z + g[2], fov, to <= TURN ? 1 : -1],
      })
      keys.push(key(from, pos), key(to, drift))
      return { keys, tangents: tangentsOf(keys) }
    }
    for (const seg of SEGMENTS) {
      if (seg.chapter !== chapter) continue
      let [a, b] = seg.local
      const shift = seg.trigger === 'shift'
      // the shift beat ends at the cut; what follows belongs to the future's first shot
      if (shift) b = TURN
      if (seg.trigger === 'future') a = TURN
      if (b <= from + 1e-4 || a >= to - 1e-4) continue
      const { position: s, target: g, drift: d, fov } = seg.camera
      const side = SIDE[seg.trigger] ?? 0
      const len = b - a
      const first = a <= from + 1e-4
      const last = b >= to - 1e-4
      const at = (k: number, pos: number[]): Key => ({
        p: gs + (ge - gs) * (a + len * k),
        v: [hall.x + pos[0], hall.y + pos[1], hall.z + pos[2], hall.x + g[0], hall.y + g[1], hall.z + g[2], fov, side],
      })
      keys.push(at(first ? 0 : 0.24, s), at(last ? 1 : 0.9, d))
    }
    return { keys, tangents: tangentsOf(keys) }
  })
})

/** Samples the path of one act into `out` (length CHANNELS). */
export function sampleCamera(chapter: number, act: number, p: number, out: Float64Array) {
  const { keys, tangents } = PATHS[chapter][act]
  let lo = 0
  let hi = keys.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (keys[mid].p <= p) lo = mid
    else hi = mid
  }
  const k0 = keys[lo]
  const k1 = keys[hi]
  const h = k1.p - k0.p
  const u = Math.min(1, Math.max(0, (p - k0.p) / h))
  const u2 = u * u
  const u3 = u2 * u
  for (let c = 0; c < CHANNELS; c++) {
    const t = tangents[c]
    out[c] = (2 * u3 - 3 * u2 + 1) * k0.v[c] + (u3 - 2 * u2 + u) * h * t[lo] + (-2 * u3 + 3 * u2) * k1.v[c] + (u3 - u2) * h * t[hi]
  }
}

/**
 * Turns the data-driven shots into one continuous camera path.
 * Channels: position xyz, target xyz, fov, side (-1 subject left … +1 subject right).
 * Monotone cubic interpolation: no overshoot, and natural easing at every held shot.
 */
import { SEGMENTS } from '@/config/narration'
import { CHAPTERS } from '@/config/chapters'
import { HALL_POSITION } from '@/config/world'

export const CHANNELS = 8
type Key = { p: number; v: number[] }

const SIDE: Record<string, number> = { intro: 0, past: 1, why: 1, shift: 0, future: -1, impact: -1 }

function buildKeys(): Key[] {
  const keys: Key[] = []
  SEGMENTS.forEach((seg, i) => {
    const hall = HALL_POSITION[seg.chapterId]
    const [start, end] = seg.range
    const len = end - start
    const { position, target, drift, fov } = seg.camera
    const side = SIDE[seg.trigger] ?? 0
    const key = (p: number, pos: number[], tgt: number[], s = side): Key => ({
      p,
      v: [hall.x + pos[0], hall.y + pos[1], hall.z + pos[2], hall.x + tgt[0], hall.y + tgt[1], hall.z + tgt[2], fov, s],
    })
    const isExhibition = CHAPTERS[seg.chapter].kind === 'exhibition'
    const leaving = seg.trigger === 'impact'
    const arriving = seg.trigger === 'intro'

    const a = i === 0 ? 0 : arriving ? 0.52 : 0.26
    const b = leaving ? 0.66 : i === SEGMENTS.length - 1 ? 1 : 0.96
    keys.push(key(start + len * a, position, target))
    keys.push(key(start + len * b, drift, target))

    const next = CHAPTERS[seg.chapter + 1]
    if (leaving && isExhibition && next?.kind === 'exhibition') {
      // leave through the rear opening of the hall, then down the promenade
      const n = HALL_POSITION[next.id]
      const dir = Math.sign(drift[0]) || 1
      const ahead = [n.x - hall.x, 4.6, n.z - hall.z]
      keys.push(key(start + len * 0.86, [dir * 5.5, 5, -19], [ahead[0] * 0.7, ahead[1], ahead[2] * 0.7], -0.3))
      keys.push(key(end, [ahead[0] * 0.5, 4.2, ahead[2] * 0.5], ahead, 0))
    }
  })
  return keys
}

const keys = buildKeys()
const N = keys.length

/** Fritsch–Carlson tangents, one set per channel. */
const tangents: Float64Array[] = Array.from({ length: CHANNELS }, (_, c) => {
  const d = new Float64Array(N - 1)
  const m = new Float64Array(N)
  for (let i = 0; i < N - 1; i++) d[i] = (keys[i + 1].v[c] - keys[i].v[c]) / (keys[i + 1].p - keys[i].p)
  m[0] = d[0]
  m[N - 1] = 0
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

/** Samples the path into `out` (length CHANNELS). */
export function sampleCamera(p: number, out: Float64Array) {
  let lo = 0
  let hi = N - 1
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
    out[c] =
      (2 * u3 - 3 * u2 + 1) * k0.v[c] +
      (u3 - 2 * u2 + u) * h * t[lo] +
      (-2 * u3 + 3 * u2) * k1.v[c] +
      (u3 - u2) * h * t[hi]
  }
}

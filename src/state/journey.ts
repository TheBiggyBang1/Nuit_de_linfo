/**
 * Per-frame journey state. Deliberately outside React: it changes every frame and is
 * read inside useFrame. Anything that should re-render UI lives in `store.ts` instead.
 */
import { actAt } from '@/config/acts'
import { CHAPTERS, CHAPTER_RANGE, type Milestone } from '@/config/chapters'
import { clamp01, damp } from '@/lib/math'

export const journey = {
  /** Scroll position, 0..1. */
  target: 0,
  /** Smoothed position the camera actually uses. */
  p: 0,
  velocity: 0,
  chapter: 0,
  /** Progress inside the active chapter. */
  t: 0,
  /** Act of the active chapter: which place the visitor is in. */
  act: 0,
  /** Progress inside every chapter, clamped. */
  local: new Float32Array(CHAPTERS.length),
  /** Opening reveal, 0 = black, 1 = Earth and stars present. */
  opening: 0,
  /** Scales ambient motion; low in reduced-motion mode. */
  motion: 1,
  time: 0,
  /** Year shown on the timeline. */
  year: 2006,
  pointer: { x: 0, y: 0 },
}

function resolve() {
  const p = journey.p
  let c = 0
  for (let i = 0; i < CHAPTER_RANGE.length; i++) {
    const [s, e] = CHAPTER_RANGE[i]
    journey.local[i] = clamp01((p - s) / (e - s))
    if (p >= s) c = i
  }
  journey.chapter = c
  journey.t = journey.local[c]
  journey.act = actAt(c, journey.t)
  journey.year = yearAt(c, journey.t)
}

export function snapJourney() {
  journey.p = journey.target
  resolve()
}

export function stepJourney(dt: number, reduced: boolean) {
  const before = journey.p
  journey.p = reduced ? journey.target : damp(journey.p, journey.target, 3.2, dt)
  journey.velocity = dt > 0 ? (journey.p - before) / dt : 0
  journey.motion = reduced ? 0.12 : 1
  journey.time += dt * journey.motion
  resolve()
}

/**
 * Each exhibition crosses the whole dial: 2006–2026 while the past is told, then one sweep
 * to 2046 when time turns. The prologue waits at 2006 and the finale rests on 2046.
 */
/** Chapter-local position at which a milestone appears. */
export const milestoneAt = (era: 'past' | 'future', i: number, list: Milestone[]) =>
  list[i].at ?? (era === 'past' ? 0.175 + (0.14 * i) / list.length : 0.585 + (0.15 * i) / list.length)

/** The dial reaches each documented year exactly as its milestone appears. */
const DIALS: [number, number][][] = CHAPTERS.map((ch) =>
  ch.kind === 'passage'
    ? []
    : [
        [0.12, 2006],
        ...ch.past.milestones.map((m, i, all): [number, number] => [milestoneAt('past', i, all), m.year]),
        [0.36, 2026],
        [0.47, 2026],
        [0.57, 2046],
      ],
)

export function yearAt(chapter: number, t: number): number {
  const ch = CHAPTERS[chapter]
  if (ch.kind === 'passage') return ch.id === 'prologue' ? 2006 : 2046
  const dial = DIALS[chapter]
  if (t <= dial[0][0]) return 2006
  for (let i = 1; i < dial.length; i++) {
    const [t0, y0] = dial[i - 1]
    const [t1, y1] = dial[i]
    if (t <= t1) return y0 + (y1 - y0) * ((t - t0) / (t1 - t0))
  }
  return 2046
}

/** Chapter-local position for a year on the dial (inverse of `yearAt`). */
export function progressForYear(chapter: number, year: number): number {
  const dial = DIALS[chapter]
  for (let i = 1; i < dial.length; i++) {
    const [t0, y0] = dial[i - 1]
    const [t1, y1] = dial[i]
    if (year <= y1) return y1 === y0 ? t1 : t0 + (t1 - t0) * ((year - y0) / (y1 - y0))
  }
  return 0.57
}

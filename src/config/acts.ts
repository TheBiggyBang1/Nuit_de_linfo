/** Each chapter is a sequence of acts: places the camera reaches through a cut, never by walking. */
import { CHAPTERS } from './chapters'
import { SEGMENTS } from './narration'

/** Moment, inside every exhibition, when the past gives way to the future. */
export const TURN = 0.52

const gate = SEGMENTS.find((s) => s.id === 'prologue-04')?.local[0] ?? 0.5

/** Chapter-local positions of the cuts. */
export const CUTS: number[][] = CHAPTERS.map((c) => {
  if (c.id === 'prologue') return [gate]
  if (c.kind === 'passage') return []
  if (c.id === 'space') return [0.215, 0.305, TURN]
  return c.id === 'environment' ? [0.35, TURN] : [TURN]
})

/** [start, end] of every act, chapter-local. */
export const ACTS: [number, number][][] = CUTS.map((cuts) => {
  const edges = [0, ...cuts, 1]
  return edges.slice(1).map((e, i) => [edges[i], e] as [number, number])
})

export function actAt(chapter: number, t: number) {
  const acts = ACTS[chapter]
  let a = acts.length - 1
  while (a > 0 && t < acts[a][0]) a--
  return a
}

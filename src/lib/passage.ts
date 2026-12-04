/** How deep the camera is inside a cut, and which kind. Updated once per frame by the camera. */
import { CUTS, TURN } from '@/config/acts'
import { CHAPTERS } from '@/config/chapters'
import { journey } from '@/state/journey'
import { smooth } from './math'

export const passage = {
  /** 0 in a scene, 1 at the cut itself. */
  w: 0,
  /** -1 approaching the cut, +1 leaving it. */
  side: 1,
  /** 0 a change of place, 1 the turn from past to future. */
  turn: 0,
  /** Black, for endings. */
  dip: 0,
}

const END = 0.045

export function updatePassage(reduced: boolean) {
  const { chapter: c, t } = journey
  let w = 0
  let side = 1
  let turn = 0
  if (c > 0 && t < END) w = 1 - smooth(0, END, t)
  if (c < CHAPTERS.length - 1 && t > 1 - END) {
    w = smooth(1 - END, 1, t)
    side = -1
  }
  for (const cut of CUTS[c]) {
    const isTurn = cut === TURN
    const k = 1 - smooth(0.004, isTurn ? 0.05 : 0.3 / CHAPTERS[c].weight, Math.abs(t - cut))
    if (k > w) {
      w = k
      side = t < cut ? -1 : 1
      turn = isTurn ? 1 : 0
    }
  }
  passage.w = reduced ? 0 : w
  passage.side = side
  passage.turn = turn
  passage.dip = CHAPTERS[c].id === 'finale' ? 0.75 * smooth(0.86, 0.99, t) : 0
}

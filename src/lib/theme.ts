/** Blended atmosphere for the current point of the journey. */
import { Color, Vector3 } from 'three'
import { CHAPTERS } from '@/config/chapters'
import { HALL_POSITION, THEMES } from '@/config/world'
import { journey } from '@/state/journey'
import { lerp, smooth } from './math'

const COLOR_KEYS = ['accent', 'accent2', 'background', 'fog', 'key', 'fill', 'rim', 'hemiSky', 'hemiGround', 'nebula', 'dust'] as const
const NUMBER_KEYS = ['fogDensity', 'keyIntensity', 'hemi', 'nebulaStrength', 'practical'] as const

type Colors = Record<(typeof COLOR_KEYS)[number], Color>
type Numbers = Record<(typeof NUMBER_KEYS)[number], number>

const table = CHAPTERS.map((c) => {
  const t = THEMES[c.id]
  const colors = Object.fromEntries(COLOR_KEYS.map((k) => [k, new Color(t[k])])) as Colors
  const numbers = Object.fromEntries(NUMBER_KEYS.map((k) => [k, t[k]])) as Numbers
  return { colors, numbers }
})

export const mood = {
  ...(Object.fromEntries(COLOR_KEYS.map((k) => [k, new Color()])) as Colors),
  ...(Object.fromEntries(NUMBER_KEYS.map((k) => [k, 0])) as Numbers),
  /** Point the light rig is centred on. */
  focus: new Vector3(),
  /** Offset of the key light; low and lateral in space, high and frontal in the halls. */
  sun: new Vector3(13, 21, 14),
  /** Light on the horizon: Martian dusk, dawn over the restored landscape. */
  horizon: new Color(),
  horizonStrength: 0,
}

const HORIZON: Partial<Record<string, { color: Color; peak: number }>> = {
  space: { color: new Color('#b5522a'), peak: 0.5 },
  energy: { color: new Color('#ff8a3a'), peak: 0.28 },
  environment: { color: new Color('#ffc988'), peak: 0.85 },
}
const HALL_SUN = new Vector3(13, 21, 14)
const SPACE_SUN = new Vector3(26, 9, 2)
const BLACK = new Color(0, 0, 0)

export function updateMood() {
  const c = journey.chapter
  const t = journey.t
  let a = c
  let b = c
  let k = 0
  const leave = CHAPTERS[c].kind === 'exhibition' ? 0.9 : 0.82
  if (t > leave && c < CHAPTERS.length - 1) {
    b = c + 1
    k = 0.5 * smooth(leave, 1, t)
  } else if (t < 0.06 && c > 0) {
    a = c - 1
    k = 0.5 + 0.5 * smooth(0, 0.06, t)
  }
  const A = table[a]
  const B = table[b]
  for (const key of COLOR_KEYS) mood[key].lerpColors(A.colors[key], B.colors[key], k)
  for (const key of NUMBER_KEYS) mood[key] = lerp(A.numbers[key], B.numbers[key], k)
  mood.focus.lerpVectors(HALL_POSITION[CHAPTERS[a].id], HALL_POSITION[CHAPTERS[b].id], k)

  const id = CHAPTERS[c].id
  const orbital = id === 'prologue' ? 1 - smooth(0.4, 0.75, t) : id === 'finale' ? smooth(0.02, 0.12, t) : 0
  mood.sun.lerpVectors(HALL_SUN, SPACE_SUN, orbital)

  const h = HORIZON[CHAPTERS[c].id]
  if (h) {
    mood.horizon.copy(h.color)
    mood.horizonStrength = h.peak * smooth(0.49, 0.66, t) * (1 - smooth(0.95, 1, t))
    mood.fog.lerp(h.color, mood.horizonStrength * 0.16)
  } else {
    mood.horizon.copy(BLACK)
    mood.horizonStrength = 0
  }
  if (CHAPTERS[c].id === 'finale') {
    // the world dims under the closing words
    const dim = 1 - 0.85 * smooth(0.72, 0.94, t)
    mood.keyIntensity *= dim
    mood.hemi *= dim
    mood.nebulaStrength *= dim
  }
}

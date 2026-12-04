/** Light of the current act, written into the shared atmosphere uniforms once per frame. */
import { Color, Vector3 } from 'three'
import { ACTS } from '@/config/acts'
import { CHAPTERS } from '@/config/chapters'
import { SKIES, type Sky } from '@/config/skies'
import { HALL_POSITION, THEMES } from '@/config/world'
import { journey } from '@/state/journey'
import { AIR } from './air'
import { lerp, smooth } from './math'

const NUMBERS = ['gain', 'glow', 'core', 'disc', 'discGain', 'fog', 'fall', 'fogMax', 'stars', 'nebula', 'clouds', 'mist', 'keyGain', 'rimGain', 'hemi', 'water', 'ripple', 'shafts', 'exposure', 'dust'] as const
const COLORS = ['zenith', 'mid', 'horizon', 'sunColor', 'cloud', 'cloudLit', 'key', 'rim', 'hemiSky', 'hemiGround', 'waterColor'] as const
type Nums = Record<(typeof NUMBERS)[number], number>
type Cols = Record<(typeof COLORS)[number], Color>

const direction = (azimuth: number, elevation: number) => {
  const a = (azimuth * Math.PI) / 180
  const e = (elevation * Math.PI) / 180
  return new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))
}

const parse = (sky: Sky) => ({
  n: Object.fromEntries(NUMBERS.map((k) => [k, sky[k]])) as Nums,
  c: Object.fromEntries(COLORS.map((k) => [k, new Color(sky[k])])) as Cols,
  sun: direction(...sky.sun),
  key: direction(...(sky.keyFrom ?? sky.sun)),
})
const table = CHAPTERS.map((c) => SKIES[c.id].map(([a, b]) => [parse(a), parse(b ?? a)]))
const themes = CHAPTERS.map((c) => ({ accent: new Color(THEMES[c.id].accent), accent2: new Color(THEMES[c.id].accent2), dust: new Color(THEMES[c.id].dust) }))

export const mood = {
  ...(Object.fromEntries(NUMBERS.map((k) => [k, 0])) as Nums),
  ...(Object.fromEntries(COLORS.map((k) => [k, new Color()])) as Cols),
  accent: new Color(),
  accent2: new Color(),
  dustColor: new Color(),
  sun: new Vector3(0, 0.1, -1),
  keyDir: new Vector3(0, 1, 0),
  /** Origin of the hall the visitor is in. */
  origin: new Vector3(),
  /** Point the key light and its shadow are centred on; scenes may move it. */
  focus: new Vector3(),
  focusSize: 40,
  /** Extra light from an exhibit on its surroundings: colour, strength, place. */
  glowColor: new Color(),
  glowGain: 0,
  glowAt: new Vector3(),
}

const put = (a: Float32Array, c: Color, gain: number) => {
  a[0] = c.r * gain
  a[1] = c.g * gain
  a[2] = c.b * gain
}

export function updateMood() {
  const c = journey.chapter
  const act = Math.min(journey.act, table[c].length - 1)
  const [A, B] = table[c][act]
  const [from, to] = ACTS[c][act]
  const k = smooth(0, 1, (journey.t - from) / Math.max(0.001, to - from))
  for (const key of NUMBERS) mood[key] = lerp(A.n[key], B.n[key], k)
  for (const key of COLORS) mood[key].lerpColors(A.c[key], B.c[key], k)
  mood.sun.lerpVectors(A.sun, B.sun, k).normalize()
  mood.keyDir.lerpVectors(A.key, B.key, k).normalize()
  mood.accent.copy(themes[c].accent)
  mood.accent2.copy(themes[c].accent2)
  mood.dustColor.copy(themes[c].dust)
  mood.origin.copy(HALL_POSITION[CHAPTERS[c].id])
  mood.focus.copy(mood.origin)
  mood.focusSize = 40
  mood.glowGain = 0

  let light = journey.opening
  if (CHAPTERS[c].id === 'finale') light *= 1 - 0.8 * smooth(0.78, 0.97, journey.t)
  mood.keyGain *= light
  mood.rimGain *= light
  mood.hemi *= light
  mood.discGain *= light
  mood.core *= light

  put(AIR.airZenith.value, mood.zenith, mood.gain * light)
  put(AIR.airMid.value, mood.mid, mood.gain * light)
  put(AIR.airHorizon.value, mood.horizon, mood.gain * light)
  put(AIR.airSunColor.value, mood.sunColor, 1)
  mood.sun.toArray(AIR.airSun.value)
  AIR.airGlow.value.set([mood.glow * light, mood.core, (mood.disc * Math.PI) / 180, mood.discGain])
  AIR.airFog.value.set([mood.fog, mood.fall, mood.origin.y, mood.fogMax])
}

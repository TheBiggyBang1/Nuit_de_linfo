/**
 * The light of every act, as data. Each act is one or two frames: how it opens and how it ends.
 * Angles are in degrees: azimuth 0 is straight ahead of the camera, positive to the right.
 */
import type { ChapterId } from './world'

export interface Sky {
  zenith: string
  mid: string
  horizon: string
  /** Multiplies the three sky colours. */
  gain: number
  sun: [azimuth: number, elevation: number]
  sunColor: string
  /** Wide and tight glow around the sun, then its disc (degrees, brightness). */
  glow: number
  core: number
  disc: number
  discGain: number
  fog: number
  /** How fast haze thins with height. */
  fall: number
  fogMax: number
  stars: number
  nebula: number
  clouds: number
  cloud: string
  cloudLit: string
  /** Drifting sheets of mist. */
  mist: number
  key: string
  keyGain: number
  /** Direction of the key light when it is not the sun. */
  keyFrom?: [azimuth: number, elevation: number]
  rim: string
  rimGain: number
  hemiSky: string
  hemiGround: string
  hemi: number
  /** Still water at the foot of the world. */
  water: number
  waterColor: string
  ripple: number
  /** Light shafts cast by bright things in frame. */
  shafts: number
  exposure: number
  dust: number
}

const NIGHT: Sky = {
  zenith: '#01020a', mid: '#040b24', horizon: '#12306e', gain: 1,
  sun: [0, 3], sunColor: '#6fa8ff', glow: 0.25, core: 0, disc: 0, discGain: 0,
  fog: 0.006, fall: 0.06, fogMax: 0.96, stars: 1, nebula: 0.15, clouds: 0, cloud: '#02040c', cloudLit: '#2a4a90', mist: 0.4,
  key: '#a9c8ff', keyGain: 1.4, rim: '#5b9cff', rimGain: 2, hemiSky: '#27427f', hemiGround: '#04060f', hemi: 0.5,
  water: 1, waterColor: '#01040c', ripple: 1, shafts: 0.35, exposure: 1, dust: 0.6,
}
const ORBIT: Sky = {
  ...NIGHT, zenith: '#000005', mid: '#000006', horizon: '#010208', glow: 0.02, core: 0.07, disc: 0.45, discGain: 40, sun: [24, 4], sunColor: '#fff2dd',
  fog: 0, stars: 1, nebula: 0.12, mist: 0, water: 0, key: '#fff4e2', keyGain: 4.2, rim: '#6aa8ff', rimGain: 0.4, hemi: 0.05, shafts: 0.5, dust: 0.15,
}
const s = (base: Sky, patch: Partial<Sky>): Sky => ({ ...base, ...patch })

const AI = s(NIGHT, { zenith: '#01030c', mid: '#040d24', horizon: '#1d4272', glow: 0.22, sunColor: '#5f97e8', fog: 0.0075, fall: 0.07, hemi: 0.4, nebula: 0.06, mist: 0.6, stars: 0.8 })
const MED: Sky = s(NIGHT, {
  zenith: '#6fa9bb', mid: '#9fd0dc', horizon: '#e2f7fa', gain: 0.62, sun: [0, 62], sunColor: '#f4ffff', glow: 0.7, core: 1.6,
  fog: 0.022, fall: 0.012, fogMax: 1, stars: 0, nebula: 0, mist: 1, key: '#ffffff', keyGain: 4.4, rim: '#c8fbff', rimGain: 2.4,
  hemiSky: '#bfe9f2', hemiGround: '#2d4f58', hemi: 0.9, waterColor: '#12323a', ripple: 0.7, shafts: 0.6, dust: 1, exposure: 1.1,
})
const DEEP = s(ORBIT, { nebula: 1.15, sun: [-38, 20], keyFrom: [-115, 28], sunColor: '#ffe3c0', core: 0.2, disc: 0, discGain: 0, key: '#ffe2c0', keyGain: 3.6, rim: '#7f74d8', rimGain: 1.1, hemiSky: '#3b2d70', hemiGround: '#1a0a12', hemi: 0.25, shafts: 0.25 })
/** A Florida coast after dark, with the last of the light on the sea. */
const COAST = s(NIGHT, {
  zenith: '#03050f', mid: '#0a1630', horizon: '#3d5478', gain: 0.75, sun: [-26, 2], sunColor: '#7d93c8', glow: 0.3, core: 0, fog: 0.0055, fall: 0.06, stars: 0.75, nebula: 0.05, clouds: 0.35, cloud: '#05080f', cloudLit: '#3a4a6a', mist: 0.5,
  key: '#d6e0f6', keyGain: 2.3, keyFrom: [-115, 34], rim: '#8fb0ff', rimGain: 1.6, hemiSky: '#3a5080', hemiGround: '#0a0c12', hemi: 0.55, waterColor: '#02060d', ripple: 1.1, shafts: 0.3, dust: 0.3,
})
const MARS: Sky = s(NIGHT, {
  zenith: '#3a2419', mid: '#7a4627', horizon: '#c98653', gain: 0.5, sun: [-14, 9], sunColor: '#ffd9ae', glow: 0.95, core: 1.6, disc: 0.55, discGain: 10,
  fog: 0.009, fall: 0.05, fogMax: 1, stars: 0, nebula: 0, mist: 0.9, key: '#ffc792', keyGain: 3.6, rim: '#ffb27a', rimGain: 1.2, hemiSky: '#a86b45', hemiGround: '#3b1a0d', hemi: 0.75, water: 0, shafts: 0.5, dust: 1.2,
})
const BLUE_DUSK: Sky = s(MARS, {
  zenith: '#07070f', mid: '#1c1620', horizon: '#6d4a44', gain: 0.34, sun: [10, 3.4], sunColor: '#7fb8ff', glow: 0.42, core: 0.7, disc: 0.5, discGain: 14,
  fog: 0.006, stars: 0.9, shafts: 0.2, key: '#a9cdff', keyGain: 1.5, rim: '#7fb2ff', rimGain: 1.5, hemiSky: '#4a3f58', hemiGround: '#1d0f0c', hemi: 0.5, dust: 0.8,
})
const DAWN: Sky = s(NIGHT, {
  zenith: '#162238', mid: '#4a3d45', horizon: '#e08a48', gain: 0.46, sun: [6, 3], sunColor: '#ffa858', glow: 0.8, core: 0.95, disc: 1.5, discGain: 8,
  fog: 0.011, fall: 0.05, fogMax: 1, stars: 0.15, nebula: 0, clouds: 0.75, cloud: '#1d1a24', cloudLit: '#ff9a52', mist: 1, key: '#ffc283', keyGain: 3.2, rim: '#ffb46a', rimGain: 1.6,
  hemiSky: '#7d6a6a', hemiGround: '#1a120e', hemi: 0.55, waterColor: '#0a0a0e', shafts: 0.85, dust: 0.8,
})
const STAR_NIGHT: Sky = s(NIGHT, {
  zenith: '#020411', mid: '#081431', horizon: '#2b4a8c', gain: 0.9, sun: [0, 10], sunColor: '#ffb26b', glow: 0.5, core: 0.5, fog: 0.0065, stars: 0.7, mist: 0.7, key: '#ffb877', keyGain: 2.4, keyFrom: [0, 30], rim: '#5f9cff', rimGain: 2, hemi: 0.5, shafts: 0.7,
})
const VOID: Sky = s(NIGHT, {
  zenith: '#020109', mid: '#0a0420', horizon: '#23104a', gain: 0.9, sun: [20, 4], sunColor: '#c23ad0', glow: 0.24, fog: 0.0085, fall: 0.07, stars: 0.35, nebula: 0.2, mist: 0.7, key: '#9feaff', keyGain: 1.6, keyFrom: [-50, 30], rim: '#ff5fd2', rimGain: 2.6, hemiSky: '#2a3a78', hemiGround: '#1a0618', hemi: 0.4, shafts: 0.45,
})
const DRY: Sky = s(NIGHT, {
  zenith: '#4b4a44', mid: '#6f675a', horizon: '#a89678', gain: 0.5, sun: [12, 16], sunColor: '#fff0cf', glow: 0.5, core: 1, disc: 1, discGain: 2.5, fog: 0.013, fall: 0.03, fogMax: 1, stars: 0, nebula: 0, clouds: 0.9, cloud: '#4a453c', cloudLit: '#b3a284', mist: 1,
  key: '#e9d9b8', keyGain: 1.7, rim: '#ffe9c4', rimGain: 0.6, hemiSky: '#9a9484', hemiGround: '#3a3226', hemi: 0.8, water: 0, shafts: 0.35, dust: 1.4,
})
const GOLDEN: Sky = s(NIGHT, {
  zenith: '#4f86a8', mid: '#9fb6a8', horizon: '#ffd9a0', gain: 0.62, sun: [-16, 13], sunColor: '#ffd596', glow: 0.95, core: 1.8, disc: 1.2, discGain: 8, fog: 0.0085, fall: 0.05, fogMax: 0.97, stars: 0, nebula: 0, clouds: 0.6, cloud: '#8fa0a0', cloudLit: '#ffe9c8', mist: 0.9,
  key: '#ffdda6', keyGain: 4.2, rim: '#ffe0ae', rimGain: 1.2, hemiSky: '#b7d3c0', hemiGround: '#3b4a26', hemi: 1.05, waterColor: '#16302c', ripple: 0.7, shafts: 0.9, dust: 1.2,
})

export const SKIES: Record<ChapterId, [Sky, Sky?][]> = {
  prologue: [
    [ORBIT, s(ORBIT, { sun: [10, 2] })],
    [
      s(NIGHT, { zenith: '#030818', mid: '#0c2146', horizon: '#3a659c', gain: 0.6, sun: [0, 5], sunColor: '#bcd6ff', glow: 0.32, core: 0.3, fog: 0.0065, mist: 1, stars: 0.7, shafts: 0.4, rimGain: 1 }),
      s(NIGHT, { zenith: '#050d22', mid: '#153260', horizon: '#6c93c4', gain: 0.65, sun: [0, 8], sunColor: '#e6f0ff', glow: 0.45, core: 0.7, fog: 0.007, mist: 1, stars: 0.5, shafts: 0.5, rimGain: 1 }),
    ],
  ],
  ai: [
    [s(AI, { horizon: '#16345e', glow: 0.12 }), AI],
    [s(AI, { horizon: '#28508c', glow: 0.25, nebula: 0.1 }), s(AI, { zenith: '#06102c', mid: '#173a78', horizon: '#6f8cc0', sunColor: '#ffd0a0', glow: 0.4, sun: [18, 3], nebula: 0.1, stars: 0.5 })],
  ],
  medicine: [
    [s(MED, { gain: 0.4, fog: 0.024 }), MED],
    [MED, s(MED, { horizon: '#fff3df', mid: '#a9cdd0', gain: 0.7, sunColor: '#fff4e0', glow: 0.9 })],
  ],
  space: [[COAST], [MARS, s(MARS, { sun: [-10, 6] })], [DEEP], [BLUE_DUSK, s(BLUE_DUSK, { sun: [8, 1.8], gain: 0.28, stars: 1 })]],
  energy: [
    [s(DAWN, { sun: [8, -1], gain: 0.34, discGain: 6 }), s(DAWN, { sun: [3, 8], gain: 0.62 })],
    [s(STAR_NIGHT, { gain: 0.5 }), s(STAR_NIGHT, { horizon: '#5a7ab8', gain: 1 })],
  ],
  body: [[s(VOID, { gain: 0.6 }), VOID], [s(VOID, { horizon: '#164a68', sunColor: '#3af0ff', rim: '#ff6fd8' }), s(VOID, { horizon: '#7a4a6a', mid: '#221338', sunColor: '#ffc0a8', glow: 0.55 })]],
  environment: [
    [s(ORBIT, { sun: [-34, 12], nebula: 0.2, discGain: 0, disc: 0, core: 0.1 })],
    [DRY, s(DRY, { gain: 0.58 })],
    [s(GOLDEN, { sun: [-20, 6], gain: 0.5 }), GOLDEN],
  ],
  finale: [[
    s(NIGHT, { zenith: '#01020a', mid: '#050d28', horizon: '#1c3e7d', sun: [-30, 8], sunColor: '#9cc6ff', glow: 0.2, fog: 0.004, mist: 0.5, key: '#eef4ff', keyGain: 3.2, hemi: 0.3, shafts: 0.4 }),
    s(NIGHT, { zenith: '#01020a', mid: '#0b1634', horizon: '#c98a5a', gain: 0.8, sun: [0, 1], sunColor: '#ffc890', glow: 0.5, core: 0.8, fog: 0.005, mist: 0.6, key: '#ffe6c8', keyGain: 3, hemi: 0.3, shafts: 0.6 }),
  ]],
}

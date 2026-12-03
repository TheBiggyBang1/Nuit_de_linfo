import { Vector3 } from 'three'

export type ChapterId = 'prologue' | 'ai' | 'medicine' | 'space' | 'energy' | 'body' | 'environment' | 'finale'

/** Position of every hall along the museum's floating promenade. */
export const HALL_POSITION: Record<ChapterId, Vector3> = {
  prologue: new Vector3(0, 0, 60),
  ai: new Vector3(0, 0, -30),
  medicine: new Vector3(-16, 0, -120),
  space: new Vector3(10, 0, -212),
  energy: new Vector3(-12, 0, -304),
  body: new Vector3(14, 0, -394),
  environment: new Vector3(0, 0, -486),
  finale: new Vector3(0, 78, -600),
}

export const OPENING_EARTH = new Vector3(0, 17, 170)
export const GATE_POSITION = new Vector3(0, 0, 42)

/** Per-hall atmosphere. Colours are lerped along the journey. */
export interface Theme {
  accent: string
  accent2: string
  background: string
  fog: string
  fogDensity: number
  key: string
  keyIntensity: number
  fill: string
  rim: string
  hemiSky: string
  hemiGround: string
  hemi: number
  nebula: string
  nebulaStrength: number
  dust: string
  /** Strength of the coloured gallery lights around the dais. */
  practical: number
}

export const THEMES: Record<ChapterId, Theme> = {
  prologue: {
    accent: '#8fc7ff', accent2: '#b9a4ff', background: '#02040b', fog: '#050916', fogDensity: 0.0065,
    key: '#dfeaff', keyIntensity: 2.2, fill: '#3a6cff', rim: '#8fc7ff',
    hemiSky: '#2a3d66', hemiGround: '#05060c', hemi: 0.5, nebula: '#22408f', nebulaStrength: 0.4, dust: '#a9c6ff', practical: 1,
  },
  ai: {
    accent: '#4d9bff', accent2: '#7fd4ff', background: '#030714', fog: '#061230', fogDensity: 0.014,
    key: '#bcd6ff', keyIntensity: 1.7, fill: '#2560ff', rim: '#4da3ff',
    hemiSky: '#20407f', hemiGround: '#04060f', hemi: 0.8, nebula: '#12399f', nebulaStrength: 0.5, dust: '#7db5ff', practical: 1,
  },
  medicine: {
    accent: '#a5f1ff', accent2: '#ffffff', background: '#04101a', fog: '#0b2636', fogDensity: 0.014,
    key: '#ffffff', keyIntensity: 2.9, fill: '#55d9ff', rim: '#c9f8ff',
    hemiSky: '#6fb7cf', hemiGround: '#0a1a24', hemi: 0.75, nebula: '#14698a', nebulaStrength: 0.45, dust: '#d7fbff', practical: 1,
  },
  space: {
    accent: '#a78bff', accent2: '#ff9d6e', background: '#010106', fog: '#05030f', fogDensity: 0.0055,
    key: '#fff1de', keyIntensity: 3.6, fill: '#5a36ff', rim: '#9d7bff',
    hemiSky: '#2a2054', hemiGround: '#160806', hemi: 0.4, nebula: '#4a24a8', nebulaStrength: 0.75, dust: '#cdbcff', practical: 0.6,
  },
  energy: {
    accent: '#ffb44d', accent2: '#4aa8ff', background: '#0a0604', fog: '#1d0f06', fogDensity: 0.0125,
    key: '#ffd9a3', keyIntensity: 3.0, fill: '#2d78ff', rim: '#ffb44d',
    hemiSky: '#6a4420', hemiGround: '#050b18', hemi: 0.6, nebula: '#8a4510', nebulaStrength: 0.5, dust: '#ffd08a', practical: 1,
  },
  body: {
    accent: '#3af0ff', accent2: '#ff5fd2', background: '#070412', fog: '#120a28', fogDensity: 0.0135,
    key: '#d8f6ff', keyIntensity: 1.9, fill: '#ff3fc4', rim: '#2fe9ff',
    hemiSky: '#2b3f70', hemiGround: '#1a0618', hemi: 0.7, nebula: '#7a1a7c', nebulaStrength: 0.5, dust: '#9ff6ff', practical: 1,
  },
  environment: {
    accent: '#57e3a0', accent2: '#ffdca3', background: '#03100b', fog: '#0b2a1e', fogDensity: 0.011,
    key: '#ffe2b0', keyIntensity: 3.4, fill: '#37c98a', rim: '#ffdca3',
    hemiSky: '#8fc7a4', hemiGround: '#102015', hemi: 1.25, nebula: '#1c6e4c', nebulaStrength: 0.5, dust: '#ffe9b8', practical: 0.3,
  },
  finale: {
    accent: '#cfe4ff', accent2: '#ffe0b5', background: '#010207', fog: '#020410', fogDensity: 0.003,
    key: '#fff4e0', keyIntensity: 3.2, fill: '#4d7dff', rim: '#cfe4ff',
    hemiSky: '#1c2b50', hemiGround: '#020308', hemi: 0.35, nebula: '#243f8f', nebulaStrength: 0.5, dust: '#cfe0ff', practical: 0.6,
  },
}

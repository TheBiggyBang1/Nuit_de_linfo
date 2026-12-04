import { Vector3 } from 'three'

export type ChapterId = 'prologue' | 'ai' | 'medicine' | 'space' | 'energy' | 'body' | 'environment' | 'finale'

const ORDER: ChapterId[] = ['prologue', 'ai', 'medicine', 'space', 'energy', 'body', 'environment', 'finale']

/** Every hall is its own world. Only one is ever in view; the camera crosses between them in a cut. */
export const HALL_POSITION = Object.fromEntries(ORDER.map((id, i) => [id, new Vector3(0, 0, -i * 400)])) as Record<ChapterId, Vector3>

/** Signature colours of a hall, used by the interface and the exhibits. */
export interface Theme {
  accent: string
  accent2: string
  dust: string
}

export const THEMES: Record<ChapterId, Theme> = {
  prologue: { accent: '#a9d0ff', accent2: '#cbbcff', dust: '#a9c6ff' },
  ai: { accent: '#5aa2ff', accent2: '#9fdcff', dust: '#7db5ff' },
  medicine: { accent: '#b9f6ff', accent2: '#ffffff', dust: '#f2ffff' },
  space: { accent: '#b6a0ff', accent2: '#ffb084', dust: '#e2b08c' },
  energy: { accent: '#ffbe62', accent2: '#5fb2ff', dust: '#ffd08a' },
  body: { accent: '#4ff0ff', accent2: '#ff74d8', dust: '#c79cff' },
  environment: { accent: '#7ff0b4', accent2: '#ffdca3', dust: '#ffe9b8' },
  finale: { accent: '#d6e7ff', accent2: '#ffe0b5', dust: '#cfe0ff' },
}

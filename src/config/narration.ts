/**
 * Structured narration, derived from CHRONOS_cinematic_narration.txt.
 * The TXT file is imported raw and sliced by paragraph and line, so the spoken and
 * subtitled words are always the file's own words. Never retype narration here.
 */
import raw from '../../CHRONOS_cinematic_narration.txt?raw'
import type { AssetId } from './assets'
import { BEAT_SPAN, CHAPTERS, CHAPTER_RANGE, type BeatKind, type Exhibition, type Passage, type Vec3 } from './chapters'
import type { ChapterId } from './world'

export type AnimationTrigger = BeatKind | 'travel' | 'arrive' | 'welcome' | 'return' | 'orbit' | 'fade' | 'close'

export interface NarrationSegment {
  /** Scene identifier; also the key used in public/audio/manifest.json. */
  id: string
  index: number
  chapter: number
  chapterId: ChapterId
  exhibitionTitle: string
  /** Verbatim line from the TXT; empty for silent beats. */
  text: string
  assets: AssetId[]
  camera: { position: Vec3; target: Vec3; drift: Vec3; fov: number }
  trigger: AnimationTrigger
  /** Seconds. */
  durationEstimate: number
  /** Position inside the chapter. */
  local: [number, number]
  /** Position in the whole journey. */
  range: [number, number]
}

const paragraphs: string[][] = raw
  .split(/\r?\n\s*\r?\n/)
  .map((p) =>
    p
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean),
  )
  .filter((p) => p.length > 0)

/** Paragraph index of each exhibition inside the TXT. */
const EXHIBITION_PARAGRAPH: Partial<Record<ChapterId, number>> = {
  ai: 5,
  medicine: 6,
  space: 7,
  energy: 8,
  body: 9,
  environment: 10,
}

const PROLOGUE_LINES = paragraphs.slice(1, 5).flat()
const FINALE_LINES = paragraphs.slice(11).flat()

if (paragraphs.length !== 17) {
  console.warn(`[CHRONOS] narration file has ${paragraphs.length} paragraphs, expected 17. Check config/narration.ts.`)
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length
/** Calm documentary delivery is about 2.3 words per second. */
const estimate = (text: string, floor: number) => Math.max(floor, words(text) / 2.3 + 1.6)

const SILENT_BEAT_SECONDS: Record<BeatKind, number> = { intro: 6, past: 0, why: 12, shift: 5, future: 0, impact: 0 }
const EXHIBIT_LINE: Partial<Record<BeatKind, number>> = { past: 0, future: 1, impact: 2 }

function exhibitionSegments(ch: Exhibition, c: number): NarrationSegment[] {
  const lines = paragraphs[EXHIBITION_PARAGRAPH[ch.id] ?? -1] ?? []
  const [gs, ge] = CHAPTER_RANGE[c]
  return (Object.keys(BEAT_SPAN) as BeatKind[]).map((kind) => {
    const line = EXHIBIT_LINE[kind]
    const text = line === undefined ? '' : (lines[line] ?? '')
    const local = ch.beats?.[kind] ?? BEAT_SPAN[kind]
    const shot = ch.shots[kind]
    return {
      id: `${ch.id}-${kind}`,
      index: 0,
      chapter: c,
      chapterId: ch.id,
      exhibitionTitle: ch.title,
      text,
      assets: ch.assets,
      camera: { position: shot.pos, target: shot.target, drift: shot.drift ?? shot.pos, fov: shot.fov ?? 45 },
      trigger: kind,
      durationEstimate: text ? estimate(text, (9 * (local[1] - local[0])) / (BEAT_SPAN[kind][1] - BEAT_SPAN[kind][0])) : SILENT_BEAT_SECONDS[kind],
      local,
      range: [gs + (ge - gs) * local[0], gs + (ge - gs) * local[1]] as [number, number],
    }
  })
}

const PASSAGE_TRIGGERS: Record<'prologue' | 'finale', AnimationTrigger[]> = {
  prologue: ['travel', 'travel', 'travel', 'arrive', 'arrive', 'welcome'],
  finale: ['return', 'orbit', 'orbit', 'orbit', 'orbit', 'orbit', 'fade', 'fade', 'close', 'close'],
}

function passageSegments(ch: Passage, c: number): NarrationSegment[] {
  const lines = ch.id === 'prologue' ? PROLOGUE_LINES : FINALE_LINES
  const triggers = PASSAGE_TRIGGERS[ch.id as 'prologue' | 'finale']
  const [gs, ge] = CHAPTER_RANGE[c]
  // share the chapter between its lines in proportion to their length
  const weights = lines.map((l) => words(l) + 5)
  const sum = weights.reduce((a, b) => a + b, 0)
  let acc = 0
  return lines.map((text, i) => {
    const from = acc / sum
    acc += weights[i]
    const local: [number, number] = [from, acc / sum]
    const shot = ch.shots[Math.min(i, ch.shots.length - 1)]
    return {
      id: `${ch.id}-${String(i + 1).padStart(2, '0')}`,
      index: 0,
      chapter: c,
      chapterId: ch.id,
      exhibitionTitle: ch.title,
      text,
      assets: ch.assets,
      camera: { position: shot.pos, target: shot.target, drift: shot.drift ?? shot.pos, fov: shot.fov ?? 45 },
      trigger: triggers[Math.min(i, triggers.length - 1)],
      durationEstimate: estimate(text, 4.5),
      local,
      range: [gs + (ge - gs) * local[0], gs + (ge - gs) * local[1]] as [number, number],
    }
  })
}

export const SEGMENTS: NarrationSegment[] = CHAPTERS.flatMap((ch, c) =>
  ch.kind === 'exhibition' ? exhibitionSegments(ch, c) : passageSegments(ch, c),
).map((s, index) => ({ ...s, index }))

export function segmentAt(p: number): NarrationSegment {
  for (let i = SEGMENTS.length - 1; i >= 0; i--) if (p >= SEGMENTS[i].range[0]) return SEGMENTS[i]
  return SEGMENTS[0]
}

/** Every narration line of a chapter, for the text version. */
export const linesOf = (id: ChapterId) => SEGMENTS.filter((s) => s.chapterId === id && s.text).map((s) => s.text)

/** The two closing sentences, as separate lines for the final title card. */
export const CLOSING_LINES = (paragraphs.at(-1)?.at(-1) ?? '').match(/[^.]+\./g)?.map((s) => s.trim()) ?? []

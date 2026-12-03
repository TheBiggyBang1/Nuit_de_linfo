import { create } from 'zustand'
import type { AssetId } from '@/config/assets'
import { detectTier, type Tier } from '@/config/quality'

export type Phase = 'loading' | 'opening' | 'journey'
export type Mode = '3d' | 'text'

interface State {
  phase: Phase
  mode: Mode
  webgl: boolean
  chapter: number
  segment: number
  playing: boolean
  /** Voice-over and ambience both follow this switch. */
  muted: boolean
  subtitles: boolean
  reducedMotion: boolean
  tier: Tier
  /** The tier may be lowered automatically until the visitor picks one. */
  autoTier: boolean
  menuOpen: boolean
  /** Black veil used to cover long jumps. */
  veil: boolean
  fullscreen: boolean
  loadProgress: number
  loadLabel: string
  assetErrors: AssetId[]
  set: (patch: Partial<Omit<State, 'set'>>) => void
}

const read = (k: string) => {
  try {
    return localStorage.getItem('chronos:' + k)
  } catch {
    return null
  }
}
const write = (k: string, v: string) => {
  try {
    localStorage.setItem('chronos:' + k, v)
  } catch {
    // storage unavailable (private mode)
  }
}

const webgl = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(gl)
  } catch {
    return false
  }
})()

const params = new URLSearchParams(location.search)
const isTier = (t: string | null): t is Tier => t === 'high' || t === 'medium' || t === 'low'
const forcedTier = params.get('quality')
const savedTier = read('tier')
const chosenTier = isTier(forcedTier) ? forcedTier : isTier(savedTier) ? savedTier : null

export const useStore = create<State>((set) => ({
  phase: 'loading',
  mode: !webgl || params.get('mode') === 'text' ? 'text' : '3d',
  webgl,
  chapter: 0,
  segment: 0,
  playing: false,
  muted: read('muted') === '1',
  subtitles: read('subtitles') !== '0',
  reducedMotion: read('reduced') ? read('reduced') === '1' : matchMedia('(prefers-reduced-motion: reduce)').matches,
  tier: chosenTier ?? detectTier(),
  autoTier: !chosenTier,
  menuOpen: false,
  veil: false,
  fullscreen: false,
  loadProgress: 0,
  loadLabel: '',
  assetErrors: [],
  set: (patch) => set(patch),
}))

export const getState = useStore.getState

useStore.subscribe((s, prev) => {
  if (s.muted !== prev.muted) write('muted', s.muted ? '1' : '0')
  if (s.subtitles !== prev.subtitles) write('subtitles', s.subtitles ? '1' : '0')
  if (s.reducedMotion !== prev.reducedMotion) write('reduced', s.reducedMotion ? '1' : '0')
  if (s.tier !== prev.tier && !s.autoTier) write('tier', s.tier)
})

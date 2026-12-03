/** The single place that converts between journey progress and page scroll. */
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { CHAPTER_RANGE } from '@/config/chapters'
import { journey, snapJourney } from '@/state/journey'
import { getState } from '@/state/store'

gsap.registerPlugin(ScrollTrigger)

export const scrollMax = () => Math.max(1, document.documentElement.scrollHeight - window.innerHeight)

export function scrollToProgress(p: number) {
  window.scrollTo(0, p * scrollMax())
  journey.target = p
}

let jumping: gsap.core.Tween | null = null

/** Cut to another moment behind a short veil. */
export function jumpTo(p: number, then?: () => void) {
  const { set } = getState()
  set({ veil: true, menuOpen: false })
  jumping?.kill()
  jumping = gsap.delayedCall(0.55, () => {
    scrollToProgress(p)
    snapJourney()
    then?.()
    gsap.delayedCall(0.25, () => set({ veil: false }))
  })
}

/** Arrive slightly inside a chapter so its title card is already forming. */
export const chapterStart = (c: number) => {
  const [s, e] = CHAPTER_RANGE[c]
  return c === 0 ? 0 : s + (e - s) * 0.03
}

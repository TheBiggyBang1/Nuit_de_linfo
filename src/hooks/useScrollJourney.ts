import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useEffect, type RefObject } from 'react'
import { narration } from '@/lib/narrationEngine'
import { scrollMax } from '@/lib/scroll'
import { journey, snapJourney } from '@/state/journey'
import { getState, useStore } from '@/state/store'

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'])

/** Binds page scroll to the journey, and hands control back the moment a visitor scrolls. */
export function useScrollJourney(spacer: RefObject<HTMLElement | null>) {
  const phase = useStore((s) => s.phase)

  useEffect(() => {
    document.documentElement.classList.toggle('locked', phase !== 'journey')
    return () => document.documentElement.classList.remove('locked')
  }, [phase])

  useEffect(() => {
    const st = ScrollTrigger.create({
      trigger: spacer.current,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => {
        // during the guided tour the narration owns the position
        const { playing, phase: now, veil } = getState()
        if (!playing && !veil && now === 'journey') journey.target = self.progress
      },
    })
    // coming back from the text version: restore the page to the journey
    window.scrollTo(0, journey.target * scrollMax())
    snapJourney()

    const release = () => {
      if (getState().playing && !getState().menuOpen) narration.pause(true)
    }
    const onKey = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key) && !(e.target instanceof HTMLInputElement)) release()
    }
    window.addEventListener('wheel', release, { passive: true })
    window.addEventListener('touchmove', release, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      st.kill()
      window.removeEventListener('wheel', release)
      window.removeEventListener('touchmove', release)
      window.removeEventListener('keydown', onKey)
    }
  }, [spacer])
}

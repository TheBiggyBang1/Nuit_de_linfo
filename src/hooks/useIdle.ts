import { useEffect } from 'react'

/** Marks the page idle after a few seconds without input, so the controls can dim. */
export function useIdle(ms = 3500) {
  useEffect(() => {
    const c = document.documentElement.classList
    let id = 0
    const wake = () => {
      c.remove('idle')
      window.clearTimeout(id)
      id = window.setTimeout(() => c.add('idle'), ms)
    }
    wake()
    const events = ['pointermove', 'pointerdown', 'keydown', 'focusin'] as const
    events.forEach((e) => window.addEventListener(e, wake, { passive: true }))
    return () => {
      window.clearTimeout(id)
      c.remove('idle')
      events.forEach((e) => window.removeEventListener(e, wake))
    }
  }, [ms])
}

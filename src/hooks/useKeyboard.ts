import { useEffect } from 'react'
import { CHAPTERS } from '@/config/chapters'
import { actions } from '@/lib/actions'
import { getState } from '@/state/store'

export const SHORTCUTS: [string, string][] = [
  ['Space', 'Play or pause the guided tour'],
  ['N', 'Skip to the next passage'],
  ['← →', 'Previous or next exhibition'],
  ['1 – 6', 'Go to an exhibition'],
  ['M', 'Sound on or off'],
  ['C', 'Subtitles on or off'],
  ['F', 'Fullscreen'],
  ['R', 'Restart the journey'],
]

export function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { phase, menuOpen, chapter } = getState()
      if (phase !== 'journey' || menuOpen || e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target as HTMLElement
      if (el.closest('input, select, textarea')) return
      const onButton = Boolean(el.closest('button, a'))
      const key = e.key.toLowerCase()
      if (key === ' ' && !onButton) {
        e.preventDefault()
        actions.togglePlay()
      } else if (key === 'arrowright') actions.goToChapter(Math.min(CHAPTERS.length - 1, chapter + 1))
      else if (key === 'arrowleft') actions.goToChapter(Math.max(0, chapter - 1))
      else if (/^[1-6]$/.test(key)) actions.goToChapter(Number(key))
      else if (key === 'n') actions.skip()
      else if (key === 'm') actions.toggleMute()
      else if (key === 'c') actions.toggleSubtitles()
      else if (key === 'f') actions.toggleFullscreen()
      else if (key === 'r') actions.restart()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

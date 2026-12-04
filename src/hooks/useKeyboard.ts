import { useEffect } from 'react'
import { CHAPTERS } from '@/config/chapters'
import { actions } from '@/lib/actions'
import { getState } from '@/state/store'

export const SHORTCUTS: [string, string][] = [
  ['Espace', 'Lancer ou suspendre la visite guidée'],
  ['N', 'Aller au passage suivant'],
  ['← →', 'Salle précédente ou suivante'],
  ['1 – 6', 'Aller à une salle'],
  ['M', 'Activer ou couper le son'],
  ['C', 'Afficher ou masquer les sous-titres'],
  ['F', 'Plein écran'],
  ['R', 'Recommencer le voyage'],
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

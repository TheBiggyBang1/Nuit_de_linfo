import { useEffect } from 'react'
import { CHAPTERS } from '@/config/chapters'
import { THEMES } from '@/config/world'
import { useStore } from '@/state/store'

/** Gives the interface the colour of the current hall. */
export function useAccent() {
  const chapter = useStore((s) => s.chapter)
  useEffect(() => {
    const t = THEMES[CHAPTERS[chapter].id]
    document.documentElement.style.setProperty('--accent', t.accent)
    document.documentElement.style.setProperty('--accent2', t.accent2)
  }, [chapter])
}

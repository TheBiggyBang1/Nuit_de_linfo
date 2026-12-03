import { useEffect } from 'react'
import { journey } from '@/state/journey'

/** Normalised pointer position, for the camera's parallax. */
export function usePointer() {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      journey.pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      journey.pointer.y = 1 - (e.clientY / window.innerHeight) * 2
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [])
}

import { Component, lazy, Suspense, useEffect, useRef, type ReactNode } from 'react'
import { Hud } from '@/components/ui/Hud'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { Opening } from '@/components/ui/Opening'
import { CutFade, Veil } from '@/components/ui/Veil'
import { TOTAL_WEIGHT } from '@/config/chapters'
import { useAccent } from '@/hooks/useAccent'
import { useKeyboard } from '@/hooks/useKeyboard'
import { usePointer } from '@/hooks/usePointer'
import { useScrollJourney } from '@/hooks/useScrollJourney'
import { getState, useStore } from '@/state/store'

const Experience = lazy(() => import('@/components/three/Experience'))
const TextMuseum = lazy(() => import('@/components/ui/TextMuseum'))

/** Any unrecoverable 3D failure lands on the text museum, never on a blank page. */
class CanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.error('[CHRONOS] 3D view failed, switching to the text museum', error)
    getState().set({ mode: 'text' })
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** Scroll distance per unit of chapter weight. */
const VH_PER_WEIGHT = 62

function Museum3D() {
  const phase = useStore((s) => s.phase)
  const spacer = useRef<HTMLDivElement>(null)
  useScrollJourney(spacer)
  useKeyboard()
  usePointer()
  useAccent()

  return (
    <>
      <a
        href="?mode=text"
        className="fixed left-4 top-4 z-50 -translate-y-24 rounded-md bg-void px-4 py-3 text-ink focus:translate-y-0"
        onClick={(e) => {
          e.preventDefault()
          getState().set({ mode: 'text' })
        }}
      >
        Read the text version of the museum
      </a>
      <CanvasBoundary>
        <Suspense fallback={null}>
          <Experience />
        </Suspense>
      </CanvasBoundary>
      <CutFade />
      <div ref={spacer} style={{ height: `${TOTAL_WEIGHT * VH_PER_WEIGHT}vh` }} aria-hidden />
      {phase === 'journey' && <Hud />}
      {phase === 'opening' && <Opening />}
      <LoadingScreen />
      <Veil />
    </>
  )
}

export function App() {
  const mode = useStore((s) => s.mode)
  const reduced = useStore((s) => s.reducedMotion)
  useEffect(() => {
    const c = document.documentElement.classList
    c.toggle('still', reduced)
    c.toggle('motion-ok', !reduced)
    c.toggle('reading', mode === 'text')
  }, [reduced, mode])
  if (mode === 'text') {
    return (
      <Suspense fallback={null}>
        <TextMuseum />
      </Suspense>
    )
  }
  return <Museum3D />
}

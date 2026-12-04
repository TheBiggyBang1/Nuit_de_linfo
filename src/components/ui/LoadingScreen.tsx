import { useEffect, useRef, useState } from 'react'
import { CHAPTERS } from '@/config/chapters'
import { useTicker } from '@/hooks/useTicker'
import { loadAsset, progressOf } from '@/lib/assetLoader'
import { useStore } from '@/state/store'

const FIRST = CHAPTERS[0].assets
/** Share of the bar given to code and fonts; the rest is bytes of the first models. */
const CODE_SHARE = 0.25

/** Real progress: 3D code, fonts, then the bytes of the models the opening needs. */
export function LoadingScreen() {
  const phase = useStore((s) => s.phase)
  const set = useStore((s) => s.set)
  const code = useRef(0)
  const shown = useRef(0)
  const done = useRef(false)
  const bar = useRef<HTMLDivElement>(null)
  const pct = useRef<HTMLSpanElement>(null)
  const [label, setLabel] = useState('Préparation du musée')
  const [gone, setGone] = useState(phase !== 'loading')

  useEffect(() => {
    let cancelled = false
    void (async () => {
      await import('@/components/three/Experience').then(() => (code.current += CODE_SHARE * 0.7))
      await document.fonts.ready.then(() => (code.current += CODE_SHARE * 0.3))
      if (cancelled) return
      setLabel('Arrivée de la Terre')
      // a failed model must not trap the visitor here
      await Promise.allSettled(FIRST.map(loadAsset))
      if (cancelled) return
      setLabel('Ouverture des portes')
      done.current = true
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useTicker(() => {
    if (phase !== 'loading') return
    const real = done.current ? 1 : code.current + (1 - CODE_SHARE) * progressOf(FIRST)
    shown.current += (real - shown.current) * 0.12
    if (done.current && shown.current > 0.985) {
      shown.current = 1
      set({ phase: 'opening' })
      window.setTimeout(() => setGone(true), 1400)
    }
    if (bar.current) bar.current.style.transform = `scaleX(${shown.current})`
    if (pct.current) pct.current.textContent = String(Math.round(shown.current * 100)).padStart(3, '0')
  })

  if (gone) return null
  return (
    <div
      role="progressbar"
      aria-label="Chargement du musée"
      aria-valuetext={label}
      className={`fixed inset-0 z-40 grid place-items-center bg-black transition-opacity duration-[1300ms] ${phase === 'loading' ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
    >
      <div className="w-[min(22rem,76vw)]">
        <p className="wordmark text-center text-xl text-ink">CHRONOS</p>
        <div className="mt-10 h-px w-full bg-white/15">
          <div ref={bar} className="h-px origin-left scale-x-0 bg-white" />
        </div>
        <div className="label mt-4 flex justify-between text-mist">
          <span>{label}</span>
          <span ref={pct}>000</span>
        </div>
      </div>
    </div>
  )
}

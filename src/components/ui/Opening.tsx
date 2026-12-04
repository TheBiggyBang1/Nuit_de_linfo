import { gsap } from 'gsap'
import { BookOpen, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { actions } from '@/lib/actions'
import { narration } from '@/lib/narrationEngine'
import { sound } from '@/lib/sound'
import { journey } from '@/state/journey'
import { getState, useStore } from '@/state/store'

/** Darkness, stars, Earth, title, invitation. */
export function Opening() {
  const reduced = useStore((s) => s.reducedMotion)
  const muted = useStore((s) => s.muted)
  const [leaving, setLeaving] = useState(false)
  const at = (s: number) => ({ animationDelay: reduced ? '0s' : `${s}s` })

  useEffect(() => {
    const tween = gsap.to(journey, { opening: 1, duration: reduced ? 0.6 : 7, ease: 'power2.inOut' })
    return () => void tween.kill()
  }, [reduced])

  const begin = () => {
    setLeaving(true)
    // inside the click, where browsers allow audio to begin
    if (!muted) sound.start()
    gsap.to(journey, { opening: 1, duration: 1.4, ease: 'power2.out', overwrite: true })
    window.setTimeout(
      () => {
        journey.opening = 1
        getState().set({ phase: 'journey' })
        narration.play()
      },
      reduced ? 200 : 1400,
    )
  }

  return (
    <main className={`pointer-events-none fixed inset-0 z-20 text-center transition-opacity duration-1000 ${leaving ? 'opacity-0' : ''}`}>
      <div className="stage flex flex-col items-center justify-center px-6 pb-[20vh] max-sm:justify-start max-sm:pb-0 max-sm:pt-[12vh]">
        <p className="rise label legible !text-sm text-ink" style={at(4.2)}>
          2006 — 2046
        </p>
        <h1 className="track wordmark legible mt-6 text-[clamp(2.2rem,9.6vw,9rem)] leading-none text-white max-sm:mr-[-0.26em] max-sm:!tracking-[0.26em]" style={at(2.2)}>
          CHRONOS
        </h1>
        <p className="rise legible mt-7 text-[clamp(1rem,1.7vw,1.4rem)] font-light text-ink" style={at(3.4)}>
          Le musée des accomplissements de l’humanité
        </p>
      </div>
      <div className="pointer-events-auto absolute inset-x-0 bottom-0 flex h-[var(--bar-bottom)] flex-col items-center justify-center gap-3 px-6 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:px-10">
        <p className="rise hidden max-w-sm text-left font-serif text-[1.05rem] italic leading-snug text-ink sm:block" style={at(4.9)}>
          Traversez vingt ans d’accomplissements, et vingt ans de possibles.
        </p>
        <button type="button" className="rise cta text-base" style={at(5.5)} onClick={begin} disabled={leaving}>
          Commencer le voyage
        </button>
        <div className="rise flex items-center justify-end gap-6 text-sm text-ink" style={at(6)}>
          <button type="button" className="flex cursor-pointer items-center gap-2 py-2 hover:text-white" aria-pressed={!muted} onClick={() => getState().set({ muted: !muted })}>
            {muted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
            Son {muted ? 'coupé' : 'activé'}
          </button>
          <button type="button" className="flex cursor-pointer items-center gap-2 py-2 hover:text-white" onClick={actions.readText}>
            <BookOpen size={16} aria-hidden />
            Version texte
          </button>
        </div>
      </div>
    </main>
  )
}

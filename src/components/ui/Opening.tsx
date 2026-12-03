import { gsap } from 'gsap'
import { BookOpen, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { actions } from '@/lib/actions'
import { narration } from '@/lib/narrationEngine'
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
    <main className={`pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between py-[8vh] text-center transition-opacity duration-1000 ${leaving ? 'opacity-0' : ''}`}>
      <div className="mt-[5vh] px-6">
        <h1 className="track wordmark legible text-[clamp(2rem,8.6vw,7.5rem)] leading-none text-white max-sm:mr-[-0.26em] max-sm:!tracking-[0.26em]" style={at(2.2)}>
          CHRONOS
        </h1>
        <p className="rise legible mt-6 text-[clamp(1rem,1.7vw,1.4rem)] font-light text-ink" style={at(3.4)}>
          The Museum of Humanity’s Achievements
        </p>
        <p className="rise label legible mt-5 !text-sm text-ink" style={at(4.2)}>
          2006 — 2046
        </p>
      </div>
      <div className="pointer-events-auto px-6">
        <p className="rise legible mx-auto mb-8 max-w-md font-serif text-lg italic text-white" style={at(4.9)}>
          Travel through twenty years of achievements, and twenty years of possibilities.
        </p>
        <button type="button" className="rise cta text-base" style={at(5.5)} onClick={begin} disabled={leaving}>
          Begin the Journey
        </button>
        <div className="rise mt-6 flex items-center justify-center gap-6 text-sm text-ink" style={at(6)}>
          <button type="button" className="legible flex cursor-pointer items-center gap-2 py-2 hover:text-white" aria-pressed={!muted} onClick={() => getState().set({ muted: !muted })}>
            {muted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
            Voice-over {muted ? 'off' : 'on'}
          </button>
          <button type="button" className="legible flex cursor-pointer items-center gap-2 py-2 hover:text-white" onClick={actions.readText}>
            <BookOpen size={16} aria-hidden />
            Text version
          </button>
        </div>
      </div>
    </main>
  )
}

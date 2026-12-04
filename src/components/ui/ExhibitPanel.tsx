import { useRef, type ReactNode } from 'react'
import { CHAPTERS, type Exhibition, type Milestone } from '@/config/chapters'
import { SEGMENTS, type NarrationSegment } from '@/config/narration'
import { useLagged } from '@/hooks/useLagged'
import { useTicker } from '@/hooks/useTicker'
import { journey, milestoneAt } from '@/state/journey'
import { useStore } from '@/state/store'

export const PAST_LABEL = 'PASSÉ — Les accomplissements de l’humanité'
export const FUTURE_LABEL = 'FUTUR — Les possibles de l’humanité'
type Era = 'past' | 'future'

/** The text of an exhibition, set as film titles. The past sits lower left, the future mirrors it lower right. */
export function ExhibitPanel() {
  const segment = useStore((s) => s.segment)
  const { value: seg, key, leaving } = useLagged(SEGMENTS[segment], segment)
  const ch = CHAPTERS[seg.chapter]
  if (ch.kind !== 'exhibition') return null
  return (
    <div key={key} className={`absolute inset-0 ${leaving ? 'leaving' : ''}`}>
      <Beat seg={seg} ch={ch} />
    </div>
  )
}

function Beat({ seg, ch }: { seg: NarrationSegment; ch: Exhibition }) {
  switch (seg.trigger) {
    case 'intro':
      return (
        <div className="flex h-full flex-col justify-end px-5 pb-7 sm:px-14 sm:pb-12">
          <div aria-hidden className="burn burn-left" />
          <div className="relative">
            <p className="rise label legible !text-sm" style={{ color: 'var(--accent)' }}>
              Salle {String(ch.number).padStart(2, '0')}
            </p>
            <h2 className="track legible mt-3 max-w-[9ch] text-balance text-[clamp(2.4rem,7vw,6.6rem)] font-extralight leading-[0.95] tracking-[-0.01em] text-white" style={{ animationDelay: '0.2s' }}>
              {ch.title}
            </h2>
            <p className="rise legible mt-4 font-serif text-[clamp(1.05rem,1.7vw,1.5rem)] italic text-ink" style={{ animationDelay: '0.7s' }}>
              {ch.subtitle}
            </p>
          </div>
        </div>
      )
    case 'past':
      return (
        <Side era="past" headline={ch.past.headline}>
          <Milestones era="past" items={ch.past.milestones} />
        </Side>
      )
    case 'why':
      return (
        <Side era="past" headline="Pourquoi c’était décisif">
          <Statement text={ch.why} />
        </Side>
      )
    case 'shift':
      return <YearCounter />
    case 'future':
      return (
        <Side era="future" headline={ch.future.headline}>
          <Milestones era="future" items={ch.future.milestones} />
        </Side>
      )
    case 'impact':
      return (
        <Side era="future" headline="Ce que cela changerait dans nos vies">
          <Statement text={ch.impact} />
        </Side>
      )
    default:
      return null
  }
}

function Side({ era, headline, children }: { era: Era; headline: string; children: ReactNode }) {
  const future = era === 'future'
  return (
    <div className={`flex h-full items-end px-5 pb-5 sm:px-14 sm:pb-10 ${future ? 'md:justify-end md:text-right' : ''}`}>
      <div aria-hidden className={`burn ${future ? 'burn-right' : 'burn-left'}`} />
      <section className="relative w-full max-w-[34rem]">
        <p className="rise label legible" style={{ color: future ? 'var(--accent)' : '#e6ecfa' }}>
          {future ? FUTURE_LABEL : PAST_LABEL}
        </p>
        <div
          className={`drawx mt-3 h-px w-56 ${future ? 'md:ml-auto' : ''}`}
          style={{ background: future ? 'repeating-linear-gradient(90deg, var(--accent) 0 8px, transparent 8px 14px)' : '#e6ecfa' }}
        />
        <h3 className="rise legible mt-3 text-balance font-serif text-[clamp(1.1rem,1.5vw,1.4rem)] italic leading-tight text-ink" style={{ animationDelay: '0.15s' }}>
          {headline}
        </h3>
        {children}
        <p className="rise legible mt-4 text-xs text-ink" style={{ animationDelay: '0.8s' }}>
          {future ? 'Un scénario spéculatif, imaginé par ce musée.' : 'Histoire documentée.'}
        </p>
      </section>
    </div>
  )
}

function Statement({ text }: { text: string }) {
  return (
    <p className="rise legible mt-4 text-pretty text-[clamp(1.1rem,1.65vw,1.6rem)] font-light leading-snug text-white" style={{ animationDelay: '0.35s' }}>
      {text}
    </p>
  )
}

/** One achievement at a time, its year as the title. */
function Milestones({ era, items }: { era: Era; items: Milestone[] }) {
  const list = useRef<HTMLOListElement>(null)
  useTicker(() => {
    const rows = list.current?.children
    if (!rows) return
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] as HTMLElement
      const past = i + 1 < items.length && journey.t >= milestoneAt(era, i + 1, items)
      row.dataset.on = String(journey.t >= milestoneAt(era, i, items) && !past)
      row.dataset.gone = String(past)
    }
  })
  return (
    <ol ref={list} className="grid items-end">
      {items.map((m) => (
        <li key={m.year} className="milestone legible col-start-1 row-start-1">
          <p className="text-[clamp(3.6rem,8.4vw,8rem)] font-extralight tabular-nums leading-[1.05] tracking-[-0.03em] text-white">{m.year}</p>
          <p className="mt-1 text-[clamp(1.1rem,1.6vw,1.5rem)] leading-snug text-white">{m.title}</p>
          <p className="mt-1 text-pretty text-[clamp(0.9rem,1.1vw,1.05rem)] font-light leading-snug text-ink">{m.text}</p>
        </li>
      ))}
    </ol>
  )
}

/** The dial turning from now into what might be. */
function YearCounter() {
  const ref = useRef<HTMLParagraphElement>(null)
  useTicker(() => {
    if (ref.current) ref.current.textContent = String(Math.round(journey.year))
  })
  return (
    <div className="relative flex h-full flex-col items-center justify-center text-center" aria-hidden>
      <div className="burn burn-center" />
      <p ref={ref} className="relative text-[clamp(5rem,19vw,17rem)] font-extralight tabular-nums leading-none text-white/90">
        2026
      </p>
      <p className="rise label legible relative mt-4 !text-sm text-white">{FUTURE_LABEL}</p>
    </div>
  )
}

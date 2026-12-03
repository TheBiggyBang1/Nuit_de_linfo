import { useRef, type ReactNode } from 'react'
import { CHAPTERS, type Exhibition, type Milestone } from '@/config/chapters'
import { SEGMENTS, type NarrationSegment } from '@/config/narration'
import { useLagged } from '@/hooks/useLagged'
import { useTicker } from '@/hooks/useTicker'
import { journey, milestoneAt } from '@/state/journey'
import { useStore } from '@/state/store'

export const PAST_LABEL = 'PAST — Humanity’s achievements'
export const FUTURE_LABEL = 'FUTURE — Humanity’s possibilities'
type Era = 'past' | 'future'

/** The text of an exhibition. The past sits on the left, the future mirrors it on the right. */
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
        <div className="flex h-full flex-col items-center justify-center pb-[8vh] text-center">
          <p className="rise label legible !text-sm" style={{ color: 'var(--accent)' }}>
            Exhibition {String(ch.number).padStart(2, '0')}
          </p>
          <h2 className="track legible mt-5 px-6 text-[clamp(2rem,6vw,5.2rem)] font-extralight leading-none tracking-[0.02em] text-white" style={{ animationDelay: '0.2s' }}>
            {ch.title}
          </h2>
          <p className="rise legible mt-6 font-serif text-[clamp(1.1rem,1.8vw,1.5rem)] italic text-ink" style={{ animationDelay: '0.7s' }}>
            {ch.subtitle}
          </p>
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
        <Side era="past" headline="Why it mattered">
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
        <Side era="future" headline="How it could improve life">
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
    <div className={`flex h-full items-end px-5 max-md:pb-28 sm:px-8 md:items-center ${future ? 'md:justify-end md:pr-24' : ''}`}>
      <div aria-hidden className={`scrim ${future ? 'scrim-right' : 'scrim-left'}`} />
      <section className="relative w-full max-w-[25rem] md:-mt-8">
        <p className="rise label legible" style={{ color: future ? 'var(--accent)' : '#e6ecfa' }}>
          {future ? FUTURE_LABEL : PAST_LABEL}
        </p>
        <div
          className="drawx mt-3 h-px w-full"
          style={{ background: future ? 'repeating-linear-gradient(90deg, var(--accent) 0 8px, transparent 8px 14px)' : 'linear-gradient(90deg, #e6ecfa, transparent)' }}
        />
        <h3 className="rise legible mt-4 text-balance text-[clamp(1.3rem,2.2vw,2rem)] font-light leading-tight text-white" style={{ animationDelay: '0.15s' }}>
          {headline}
        </h3>
        <div className="mt-5 max-md:mt-3">{children}</div>
        <p className="rise legible mt-5 text-xs text-ink max-md:mt-2" style={{ animationDelay: '0.8s' }}>
          {future ? 'A speculative scenario, imagined by this museum.' : 'Documented history.'}
        </p>
      </section>
    </div>
  )
}

function Statement({ text }: { text: string }) {
  return (
    <p className="rise legible max-w-[24rem] text-pretty text-[clamp(0.96rem,1.2vw,1.12rem)] font-light leading-relaxed text-ink" style={{ animationDelay: '0.35s' }}>
      {text}
    </p>
  )
}

function Milestones({ era, items }: { era: Era; items: Milestone[] }) {
  const list = useRef<HTMLOListElement>(null)
  useTicker(() => {
    const rows = list.current?.children
    if (!rows) return
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] as HTMLElement
      row.dataset.on = String(journey.t >= milestoneAt(era, i, items.length))
      // phones show one milestone at a time
      row.dataset.over = String(i + 1 < items.length && journey.t >= milestoneAt(era, i + 1, items.length))
    }
  })
  return (
    <ol ref={list} className="max-md:grid">
      {items.map((m) => (
        <li key={m.year} className="milestone grid grid-cols-[3.4rem_1fr] gap-3 py-2 max-md:col-start-1 max-md:row-start-1 max-md:data-[over=true]:!opacity-0">
          <span className="label legible pt-[0.28rem] !text-xs" style={{ color: era === 'future' ? 'var(--accent)' : '#fff' }}>
            {m.year}
          </span>
          <div className="legible">
            <p className="text-[0.98rem] leading-snug text-white">{m.title}</p>
            <p className="mt-0.5 text-sm font-light leading-snug text-ink/90">{m.text}</p>
          </div>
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
    <div className="flex h-full flex-col items-center justify-center pb-[6vh] text-center" aria-hidden>
      <p ref={ref} className="legible text-[clamp(5rem,19vw,17rem)] font-extralight tabular-nums leading-none text-white/90">
        2026
      </p>
      <p className="rise label legible mt-4 !text-sm text-white">{FUTURE_LABEL}</p>
    </div>
  )
}

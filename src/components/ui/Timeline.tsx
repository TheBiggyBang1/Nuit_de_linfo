import { useRef } from 'react'
import { CHAPTERS } from '@/config/chapters'
import { useTicker } from '@/hooks/useTicker'
import { actions } from '@/lib/actions'
import { journey, milestoneAt, progressForYear } from '@/state/journey'
import { useStore } from '@/state/store'

const START = 2006
const END = 2046
const x = (year: number) => ((year - START) / (END - START)) * 100

/** The persistent dial, 2006 to 2046, carrying the current hall's milestones. */
export function Timeline() {
  const chapter = useStore((s) => s.chapter)
  const ch = CHAPTERS[chapter]
  const head = useRef<HTMLDivElement>(null)
  const fill = useRef<HTMLDivElement>(null)
  const year = useRef<HTMLSpanElement>(null)
  const range = useRef<HTMLInputElement>(null)
  const marks = useRef<HTMLDivElement>(null)

  useTicker(() => {
    const p = x(journey.year)
    if (head.current) head.current.style.left = `${p}%`
    if (fill.current) fill.current.style.transform = `scaleX(${p / 100})`
    // under the playhead, but never past either end of the dial
    if (year.current) {
      year.current.style.left = `${p}%`
      year.current.style.transform = `translateX(${-p}%)`
    }
    const text = String(Math.round(journey.year))
    if (year.current && year.current.textContent !== text) year.current.textContent = text
    if (range.current && document.activeElement !== range.current) range.current.value = text
    for (const el of marks.current?.children ?? []) {
      const m = el as HTMLElement
      m.dataset.on = String(journey.t >= Number(m.dataset.at))
    }
  })

  const exhibition = ch.kind === 'exhibition'
  const milestones = exhibition
    ? (['past', 'future'] as const).flatMap((era) =>
        ch[era].milestones.map((m, i, list) => ({ ...m, era, at: milestoneAt(era, i, list.length) })),
      )
    : []

  return (
    <div className="pointer-events-auto relative px-6 pb-2 sm:px-8">
      <div className="relative h-7">
        {/* documented years are solid, imagined years are dashed */}
        <div aria-hidden className="absolute left-0 top-1/2 h-px w-1/2 bg-white/40" />
        <div aria-hidden className="absolute left-1/2 top-1/2 h-px w-1/2" style={{ background: 'repeating-linear-gradient(90deg, rgb(255 255 255 / .45) 0 5px, transparent 5px 10px)' }} />
        <div ref={fill} aria-hidden className="absolute inset-x-0 top-1/2 h-px origin-left" style={{ background: 'var(--accent)' }} />
        {[2006, 2016, 2026, 2036, 2046].map((y) => (
          <div key={y} aria-hidden className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-white/60" style={{ left: `${x(y)}%` }} />
        ))}
        <div ref={head} aria-hidden className="pointer-events-none absolute top-1/2 z-10" style={{ left: 0 }}>
          <div className="h-4 w-px -translate-y-1/2 bg-white" style={{ boxShadow: '0 0 14px 1px var(--accent)' }} />
        </div>
        <label className="sr-only" htmlFor="year-range">
          Year on the timeline
        </label>
        <input
          id="year-range"
          ref={range}
          type="range"
          min={START}
          max={END}
          step={1}
          defaultValue={START}
          disabled={!exhibition}
          className="year-range absolute inset-0"
          onChange={(e) => actions.goToLocal(chapter, progressForYear(chapter, Number(e.target.value)) + 0.004)}
        />
        <div ref={marks}>
          {milestones.map((m) => (
            <button
              key={`${m.era}${m.year}`}
              type="button"
              data-at={m.at}
              title={`${m.year} — ${m.title}`}
              aria-label={`${m.era === 'past' ? 'Past' : 'Future scenario'}, ${m.year}: ${m.title}`}
              className="group absolute top-1/2 z-20 grid size-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center"
              style={{ left: `${x(m.year)}%` }}
              onClick={() => actions.goToLocal(chapter, m.at + 0.006)}
            >
              <span className="block size-2 rotate-45 border border-[var(--accent)] bg-void transition-colors duration-500 group-data-[on=true]:bg-[var(--accent)]" />
            </button>
          ))}
        </div>
      </div>
      <div className="label relative h-4 text-haze" aria-hidden>
        <span className="chrome chrome-gone">
          <span className="absolute left-0">2006</span>
          <span className="absolute left-1/4 -translate-x-1/2">PAST</span>
          <span className="absolute left-1/2 -translate-x-1/2">2026</span>
          <span className="absolute left-3/4 -translate-x-1/2">FUTURE</span>
          <span className="absolute right-0">2046</span>
        </span>
        {/* the current year, masking whichever label it passes */}
        <span ref={year} className="absolute left-0 bg-void px-2 text-white">
          2006
        </span>
      </div>
    </div>
  )
}

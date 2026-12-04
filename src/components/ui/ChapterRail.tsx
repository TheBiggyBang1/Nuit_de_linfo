import { useRef } from 'react'
import { CHAPTERS } from '@/config/chapters'
import { useTicker } from '@/hooks/useTicker'
import { actions } from '@/lib/actions'
import { journey } from '@/state/journey'
import { useStore } from '@/state/store'

/** Global progress, and direct access to every hall: one short line per chapter. */
export function ChapterRail() {
  const chapter = useStore((s) => s.chapter)
  const list = useRef<HTMLUListElement>(null)
  useTicker(() => {
    const fills = list.current?.querySelectorAll<HTMLElement>('[data-fill]')
    fills?.forEach((el, i) => (el.style.transform = `scaleX(${i < journey.chapter ? 1 : i === journey.chapter ? journey.t : 0})`))
  })
  return (
    <nav aria-label="Exhibitions" className="pointer-events-auto absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 lg:block">
      <ul ref={list} className="flex gap-2">
        {CHAPTERS.map((c, i) => (
          <li key={c.id}>
            <button type="button" className="group relative flex h-8 w-9 cursor-pointer items-center" aria-label={c.title} aria-current={i === chapter ? 'step' : undefined} onClick={() => actions.goToChapter(i)}>
              <span className="relative block h-px w-full bg-white/25 transition-all group-hover:h-[3px]">
                <span data-fill className="absolute inset-0 origin-left" style={{ background: 'var(--accent)' }} />
              </span>
              <span className="pointer-events-none absolute left-1/2 top-7 z-30 -translate-x-1/2 whitespace-nowrap rounded bg-black/80 px-2 py-1 text-xs text-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                {c.title}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}

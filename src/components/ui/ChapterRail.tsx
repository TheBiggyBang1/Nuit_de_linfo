import { useRef } from 'react'
import { CHAPTERS } from '@/config/chapters'
import { useTicker } from '@/hooks/useTicker'
import { actions } from '@/lib/actions'
import { journey } from '@/state/journey'
import { useStore } from '@/state/store'

/** Global progress and direct access to every hall. */
export function ChapterRail() {
  const chapter = useStore((s) => s.chapter)
  const fill = useRef<HTMLDivElement>(null)
  useTicker(() => {
    if (fill.current) fill.current.style.transform = `scaleY(${Math.min(1, (journey.chapter + journey.t) / (CHAPTERS.length - 1))})`
  })
  return (
    <nav aria-label="Exhibitions" className="pointer-events-auto absolute right-5 top-1/2 hidden -translate-y-1/2 sm:right-8 md:block">
      <div aria-hidden className="absolute bottom-4 right-[5px] top-4 w-px bg-white/20">
        <div ref={fill} className="h-full w-px origin-top" style={{ background: 'var(--accent)' }} />
      </div>
      <ul className="relative flex flex-col gap-1">
        {CHAPTERS.map((c, i) => {
          const here = i === chapter
          return (
            <li key={c.id}>
              <button
                type="button"
                className="group relative flex h-8 w-6 cursor-pointer items-center justify-end"
                aria-label={c.title}
                aria-current={here ? 'step' : undefined}
                onClick={() => actions.goToChapter(i)}
              >
                <span className="pointer-events-none absolute right-6 whitespace-nowrap rounded bg-black/60 px-2 py-1 text-xs text-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  {c.title}
                </span>
                <span
                  className="block size-[11px] shrink-0 rounded-full border transition-all duration-500"
                  style={{
                    borderColor: i <= chapter ? 'var(--accent)' : 'rgb(255 255 255 / .4)',
                    background: here ? 'var(--accent)' : 'var(--color-void)',
                    boxShadow: here ? '0 0 14px var(--accent)' : 'none',
                  }}
                />
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

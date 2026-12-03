import { EXHIBITIONS, chapterIndex } from '@/config/chapters'
import { CLOSING_LINES, SEGMENTS, type NarrationSegment } from '@/config/narration'
import { actions } from '@/lib/actions'

/** The closing words, then the way back in. */
export function EndCard({ segment }: { segment: NarrationSegment }) {
  const last = segment.index === SEGMENTS.length - 1
  if (!last) {
    return (
      <div className="absolute inset-0 flex items-center justify-center px-6 text-center">
        <p className="track wordmark legible text-[clamp(2rem,7vw,6rem)] text-white max-sm:mr-[-0.26em] max-sm:!tracking-[0.26em]">{segment.text}</p>
      </div>
    )
  }
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
      <p className="text-balance text-[clamp(1.7rem,4.4vw,3.9rem)] font-extralight leading-tight text-white">
        {CLOSING_LINES.map((line, i) => (
          <span key={line} className="rise legible block" style={{ animationDelay: `${0.4 + i * 1.4}s` }}>
            {line}
          </span>
        ))}
      </p>
      <div className="rise pointer-events-auto mt-12" style={{ animationDelay: '3.2s' }}>
        <button type="button" className="cta" onClick={actions.restart}>
          Restart the journey
        </button>
        <p className="legible mt-9 text-sm text-ink">Or revisit an exhibition</p>
        <ul className="mt-2 flex max-w-2xl flex-wrap justify-center gap-x-7">
          {EXHIBITIONS.map((x) => (
            <li key={x.id}>
              <button
                type="button"
                className="legible cursor-pointer py-2 text-ink underline decoration-white/30 underline-offset-8 transition-colors hover:decoration-white"
                onClick={() => actions.goToChapter(chapterIndex(x.id))}
              >
                {x.title}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

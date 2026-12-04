import { CHAPTERS } from '@/config/chapters'
import { SEGMENTS } from '@/config/narration'
import { useLagged } from '@/hooks/useLagged'
import { useStore } from '@/state/store'

/** Cinematic subtitles: words arrive at the pace of the narration. */
export function Subtitles() {
  const on = useStore((s) => s.subtitles)
  const segment = useStore((s) => s.segment)
  const { value: seg, key, leaving } = useLagged(SEGMENTS[segment], segment)
  // the closing lines are the end card itself
  if (!on || !seg.text || seg.trigger === 'close') return <div className="flex-1" />
  const passage = CHAPTERS[seg.chapter].kind === 'passage'
  const words = seg.text.split(' ')
  const pace = Math.min(0.24, (seg.durationEstimate * 0.62) / words.length)
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center px-6 pt-2">
      <p
        key={key}
        className={`text-balance text-center font-serif leading-snug text-white ${leaving ? 'leaving' : ''} ${
          passage ? 'max-w-4xl text-[clamp(1.2rem,2.1vw,1.9rem)] italic' : 'max-w-5xl text-[clamp(1rem,1.4vw,1.3rem)]'
        }`}
      >
        {words.map((w, i) => (
          <span key={i} className="word" style={{ animationDelay: `${0.35 + i * pace}s` }}>
            {i < words.length - 1 ? w + ' ' : w}
          </span>
        ))}
      </p>
    </div>
  )
}

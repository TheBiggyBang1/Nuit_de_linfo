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
  if (!on || !seg.text || seg.trigger === 'close') return null
  const passage = CHAPTERS[seg.chapter].kind === 'passage'
  const words = seg.text.split(' ')
  const pace = Math.min(0.24, (seg.durationEstimate * 0.62) / words.length)
  return (
    <div className={`relative mt-auto flex justify-center px-6 ${passage ? 'pb-[6vh]' : 'pb-3 sm:pb-5'}`}>
      <p
        key={key}
        className={`legible text-balance text-center font-serif text-white ${leaving ? 'leaving' : ''} ${
          passage ? 'max-w-3xl text-[clamp(1.35rem,2.7vw,2.3rem)] italic leading-snug' : 'max-w-2xl text-[clamp(1.02rem,1.5vw,1.3rem)] leading-snug'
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

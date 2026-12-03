import { SEGMENTS } from '@/config/narration'
import { useIdle } from '@/hooks/useIdle'
import { useStore } from '@/state/store'
import { EndCard } from './EndCard'
import { ExhibitPanel } from './ExhibitPanel'
import { Menu } from './Menu'
import { Subtitles } from './Subtitles'
import { Timeline } from './Timeline'
import { TopBar } from './TopBar'

/** Controls and subtitles live in the two bars; only film titles enter the picture. */
export function Hud() {
  const seg = SEGMENTS[useStore((s) => s.segment)]
  useIdle()
  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      <TopBar />
      <main className="stage overflow-hidden">
        <ExhibitPanel />
        {seg.trigger === 'close' && <EndCard segment={seg} />}
      </main>
      <footer className="absolute inset-x-0 bottom-0 flex h-[var(--bar-bottom)] flex-col">
        <Subtitles />
        <Timeline />
      </footer>
      <Menu />
      {/* announces each scene to screen readers */}
      <p className="sr-only" aria-live="polite">
        {seg.trigger === 'intro' ? `Exhibition: ${seg.exhibitionTitle}.` : seg.text}
      </p>
    </div>
  )
}

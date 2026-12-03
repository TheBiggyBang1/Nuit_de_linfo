import { SEGMENTS } from '@/config/narration'
import { useStore } from '@/state/store'
import { ChapterRail } from './ChapterRail'
import { EndCard } from './EndCard'
import { ExhibitPanel } from './ExhibitPanel'
import { Menu } from './Menu'
import { Subtitles } from './Subtitles'
import { Timeline } from './Timeline'
import { TopBar } from './TopBar'

/** The whole interface, kept to the edges so the exhibits own the screen. */
export function Hud() {
  const seg = SEGMENTS[useStore((s) => s.segment)]
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col">
      <div aria-hidden className="scrim-floor" />
      <div className="relative z-20">
        <TopBar />
      </div>
      <main className="relative flex min-h-0 flex-1 flex-col">
        <ExhibitPanel />
        {seg.trigger === 'close' && <EndCard segment={seg} />}
        <Subtitles />
      </main>
      <Timeline />
      <ChapterRail />
      <Menu />
      {/* announces each scene to screen readers */}
      <p className="sr-only" aria-live="polite">
        {seg.trigger === 'intro' ? `Exhibition: ${seg.exhibitionTitle}.` : seg.text}
      </p>
    </div>
  )
}

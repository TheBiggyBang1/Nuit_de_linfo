/** Everything a visitor can do, callable from any control or shortcut. */
import { CHAPTER_RANGE } from '@/config/chapters'
import { journey } from '@/state/journey'
import { getState } from '@/state/store'
import { narration } from './narrationEngine'
import { chapterStart } from './scroll'

export const actions = {
  togglePlay: () => narration.toggle(),
  skip: () => narration.skip(),
  toggleMute: () => narration.setMuted(!getState().muted),
  toggleSubtitles: () => getState().set({ subtitles: !getState().subtitles }),
  goToChapter: (c: number) => narration.goTo(chapterStart(c)),
  /** Seek inside an exhibition, in chapter-local progress. */
  goToLocal: (c: number, t: number) => {
    const [s, e] = CHAPTER_RANGE[c]
    narration.goTo(s + (e - s) * t)
  },
  restart: () => narration.goTo(0, true),
  /** Leave the journey and return to the opening title. */
  returnToOpening: () => {
    narration.stop()
    const { set } = getState()
    set({ veil: true, menuOpen: false })
    window.setTimeout(() => {
      journey.target = journey.p = 0
      window.scrollTo(0, 0)
      set({ phase: 'opening', chapter: 0, segment: 0 })
      window.setTimeout(() => set({ veil: false }), 250)
    }, 550)
  },
  toggleFullscreen: () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen?.().catch(() => undefined)
  },
  readText: () => {
    narration.stop()
    getState().set({ mode: 'text', menuOpen: false })
    window.scrollTo(0, 0)
  },
}

document.addEventListener('fullscreenchange', () => getState().set({ fullscreen: Boolean(document.fullscreenElement) }))

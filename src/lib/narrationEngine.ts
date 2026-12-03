/**
 * Narration controller. Two behaviours share one voice:
 *  - guided: plays each segment, scrolling the journey through it at narration pace
 *  - free:   the visitor scrolls, and the voice follows whichever segment is active
 * Prerecorded files listed in public/audio/manifest.json replace speech synthesis.
 */
import { gsap } from 'gsap'
import { SEGMENTS, segmentAt, type NarrationSegment } from '@/config/narration'
import { journey } from '@/state/journey'
import { getState, useStore } from '@/state/store'
import { ambience } from './ambience'
import { jumpTo, scrollToProgress } from './scroll'

type Manifest = Record<string, string>

let manifest: Manifest = {}
fetch(import.meta.env.BASE_URL + 'audio/manifest.json')
  .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : {}))
  .then((m) => {
    manifest = m
  })
  .catch(() => {
    // no manifest: speech synthesis remains
  })

const canSpeak = typeof speechSynthesis !== 'undefined'

let voice: SpeechSynthesisVoice | null = null
function pickVoice() {
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural|premium|enhanced/i.test(v.name) ? 8 : 0) +
    (/uk english male|daniel|ryan|guy|christopher|brian|andrew/i.test(v.name) ? 4 : 0) +
    (/en[-_]gb/i.test(v.lang) ? 2 : 0) +
    (v.localService ? 1 : 0)
  voice =
    speechSynthesis
      .getVoices()
      .filter((v) => v.lang.toLowerCase().startsWith('en'))
      .sort((a, b) => score(b) - score(a))[0] ?? null
}
if (canSpeak) {
  pickVoice()
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice)
}

let audio: HTMLAudioElement | null = null
let speechToken = 0

function stopVoice() {
  speechToken++
  audio?.pause()
  audio = null
  if (canSpeak) speechSynthesis.cancel()
  ambience.duck(false)
}

/** Resolves when the line has been delivered, or at once if there is nothing to say. */
function speak(seg: NarrationSegment): Promise<void> {
  stopVoice()
  const token = speechToken
  if (!seg.text || getState().muted) return Promise.resolve()
  return new Promise((done) => {
    const finish = () => {
      window.clearTimeout(guard)
      if (token === speechToken) ambience.duck(false)
      done()
    }
    // some engines never fire `end`; never let that freeze the tour
    const guard = window.setTimeout(finish, (seg.durationEstimate * 1.6 + 4) * 1000)
    ambience.duck(true)

    const file = manifest[seg.id]
    if (file) {
      audio = new Audio(import.meta.env.BASE_URL + 'audio/' + encodeURIComponent(file))
      audio.onended = finish
      audio.onerror = finish
      audio.play().catch(finish)
      return
    }
    if (!canSpeak) return finish()
    const u = new SpeechSynthesisUtterance(seg.text)
    u.lang = voice?.lang ?? 'en-GB'
    if (voice) u.voice = voice
    u.rate = 0.9
    u.pitch = 0.92
    u.onend = finish
    u.onerror = finish
    speechSynthesis.speak(u)
  })
}

let run = 0
let tween: gsap.core.Tween | null = null
let spoken = -1

const wait = (s: number) => new Promise<void>((r) => window.setTimeout(r, s * 1000))

async function playFrom(index: number) {
  const id = ++run
  for (let i = index; i < SEGMENTS.length; i++) {
    const seg = SEGMENTS[i]
    const [start, end] = seg.range
    const from = Math.min(end, Math.max(start, journey.target))
    const proxy = { p: from }
    tween?.kill()
    spoken = i
    const travel = new Promise<void>((r) => {
      tween = gsap.to(proxy, {
        // stop a hair before the boundary so the next segment starts only on its turn
        p: end - 2e-5,
        duration: Math.max(1.2, (seg.durationEstimate * (end - from)) / (end - start)),
        ease: 'none',
        onUpdate: () => scrollToProgress(proxy.p),
        onComplete: r,
        onInterrupt: r,
      })
    })
    // the camera needs a moment to arrive before the voice begins
    const said = wait(seg.text ? 0.7 : 0).then(() => (id === run ? speak(seg) : undefined))
    await Promise.all([travel, said])
    if (id !== run) return
    if (seg.text) await wait(0.5)
    if (id !== run) return
    if (i + 1 < SEGMENTS.length) scrollToProgress(SEGMENTS[i + 1].range[0] + 2e-5)
  }
  getState().set({ playing: false })
}

export const narration = {
  play() {
    const { set, muted } = getState()
    if (!muted) ambience.start()
    set({ playing: true })
    void playFrom(segmentAt(journey.target).index)
  },

  /** `keepVoice` lets the current line finish when a visitor simply starts scrolling. */
  pause(keepVoice = false) {
    run++
    tween?.kill()
    tween = null
    if (!keepVoice) stopVoice()
    if (getState().playing) getState().set({ playing: false })
  },

  toggle() {
    if (getState().playing) this.pause()
    else if (journey.target > 0.995) this.goTo(0, true)
    else this.play()
  },

  setMuted(muted: boolean) {
    getState().set({ muted })
    if (muted) {
      stopVoice()
      ambience.stop()
    } else if (getState().phase === 'journey') {
      ambience.start()
      const seg = segmentAt(journey.target)
      spoken = seg.index
      void speak(seg)
    }
  },

  /** Cut to a moment; the guided tour continues from there if it was running. */
  goTo(p: number, forcePlay = false) {
    const resume = forcePlay || getState().playing
    this.pause()
    spoken = -1
    jumpTo(p, () => {
      if (resume) this.play()
    })
  },

  /** Skip to the next passage of the narration. */
  skip() {
    const next = SEGMENTS[segmentAt(journey.target).index + 1]
    if (next) this.goTo(next.range[0] + 2e-5)
  },

  stop() {
    this.pause()
    ambience.stop()
  },
}

// free mode: the voice follows the active segment once the visitor settles on it
let settle = 0
useStore.subscribe((s, prev) => {
  if (s.segment === prev.segment || s.phase !== 'journey' || s.mode !== '3d') return
  window.clearTimeout(settle)
  if (s.playing || s.muted) return
  stopVoice()
  settle = window.setTimeout(() => {
    const now = getState()
    if (now.playing || now.muted || now.veil || now.segment === spoken) return
    spoken = now.segment
    void speak(SEGMENTS[now.segment])
  }, 650)
})

window.addEventListener('pagehide', stopVoice)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) narration.stop()
})

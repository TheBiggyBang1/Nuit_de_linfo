import { Captions, CaptionsOff, Maximize, Menu, Minimize, Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX } from 'lucide-react'
import type { ReactNode } from 'react'
import { CHAPTERS } from '@/config/chapters'
import { actions } from '@/lib/actions'
import { getState, useStore } from '@/state/store'
import { ChapterRail } from './ChapterRail'

interface ControlProps {
  label: string
  onClick: () => void
  children: ReactNode
  off?: boolean
  expanded?: boolean
  className?: string
}

function Control({ label, onClick, children, off, expanded, className = '' }: ControlProps) {
  return (
    <button type="button" className={`icon-btn ${className}`} title={label} aria-label={label} aria-expanded={expanded} data-off={off} onClick={onClick}>
      {children}
    </button>
  )
}

const icon = { size: 18, strokeWidth: 1.5, 'aria-hidden': true } as const

export function TopBar() {
  const chapter = useStore((s) => s.chapter)
  const playing = useStore((s) => s.playing)
  const muted = useStore((s) => s.muted)
  const subtitles = useStore((s) => s.subtitles)
  const fullscreen = useStore((s) => s.fullscreen)
  const menuOpen = useStore((s) => s.menuOpen)
  const ch = CHAPTERS[chapter]
  return (
    <header className="chrome absolute inset-x-0 top-0 z-20 flex h-[var(--bar-top)] items-center justify-between gap-4 px-4 sm:px-8">
      <div className="flex min-w-0 items-baseline gap-9">
        <button type="button" onClick={actions.returnToOpening} className="wordmark pointer-events-auto cursor-pointer py-2 text-sm text-white" title="Revenir à l’ouverture">
          CHRONOS
        </button>
        <p className="label hidden truncate text-ink md:block">
          {ch.kind === 'exhibition' ? `${String(ch.number).padStart(2, '0')}/06  ${ch.title}` : ch.title}
        </p>
      </div>
      <ChapterRail />
      <nav aria-label="Commandes de la narration et de l’affichage" className="pointer-events-auto flex items-center">
        <Control label={playing ? 'Suspendre la visite guidée' : 'Lancer la visite guidée'} onClick={actions.togglePlay}>
          {playing ? <Pause {...icon} /> : <Play {...icon} />}
        </Control>
        <Control label="Aller au passage suivant" onClick={actions.skip}>
          <SkipForward {...icon} />
        </Control>
        <Control label={muted ? 'Activer le son' : 'Couper le son'} off={muted} onClick={actions.toggleMute}>
          {muted ? <VolumeX {...icon} /> : <Volume2 {...icon} />}
        </Control>
        <Control label={subtitles ? 'Masquer les sous-titres' : 'Afficher les sous-titres'} off={!subtitles} onClick={actions.toggleSubtitles}>
          {subtitles ? <Captions {...icon} /> : <CaptionsOff {...icon} />}
        </Control>
        <Control label="Recommencer le voyage" className="max-sm:!hidden" onClick={actions.restart}>
          <RotateCcw {...icon} />
        </Control>
        <Control label={fullscreen ? 'Quitter le plein écran' : 'Plein écran'} className="max-sm:!hidden" onClick={actions.toggleFullscreen}>
          {fullscreen ? <Minimize {...icon} /> : <Maximize {...icon} />}
        </Control>
        <Control label="Salles et réglages" expanded={menuOpen} onClick={() => getState().set({ menuOpen: true })}>
          <Menu {...icon} />
        </Control>
      </nav>
    </header>
  )
}

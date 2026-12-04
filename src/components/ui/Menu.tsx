import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { ASSETS, SOUND_CREDITS } from '@/config/assets'
import { CHAPTERS } from '@/config/chapters'
import type { Tier } from '@/config/quality'
import { THEMES } from '@/config/world'
import { SHORTCUTS } from '@/hooks/useKeyboard'
import { actions } from '@/lib/actions'
import { narration } from '@/lib/narrationEngine'
import { getState, useStore } from '@/state/store'

const TIERS: [Tier, string][] = [
  ['high', 'Haut'],
  ['medium', 'Équilibré'],
  ['low', 'Léger'],
]

/** Exhibition index and settings. A native modal dialog, so focus and Escape just work. */
export function Menu() {
  const open = useStore((s) => s.menuOpen)
  const chapter = useStore((s) => s.chapter)
  const tier = useStore((s) => s.tier)
  const reduced = useStore((s) => s.reducedMotion)
  const errors = useStore((s) => s.assetErrors)
  const ref = useRef<HTMLDialogElement>(null)
  const close = () => getState().set({ menuOpen: false })

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      narration.pause(true)
      d.showModal()
    } else if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog ref={ref} className="museum-menu pointer-events-auto" aria-label="Salles et réglages" onClose={close}>
      <div className="mx-auto flex min-h-full max-w-6xl flex-col px-6 py-6 sm:px-10 sm:py-8">
        <div className="flex items-center justify-between">
          <p className="wordmark text-sm">CHRONOS</p>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={close}>
            <X size={20} strokeWidth={1.5} aria-hidden />
          </button>
        </div>

        <div className="mt-8 grid flex-1 gap-12 lg:grid-cols-[1.5fr_1fr]">
          <nav aria-label="Toutes les salles">
            <ul>
              {CHAPTERS.map((c, i) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="group flex w-full cursor-pointer items-baseline gap-5 border-b border-white/10 py-3 text-left sm:py-4"
                    aria-current={i === chapter ? 'step' : undefined}
                    onClick={() => {
                      close()
                      actions.goToChapter(i)
                    }}
                  >
                    <span className="label w-8 shrink-0" style={{ color: THEMES[c.id].accent }}>
                      {c.kind === 'exhibition' ? String(c.number).padStart(2, '0') : ''}
                    </span>
                    <span className={`text-xl font-extralight transition-colors sm:text-3xl ${i === chapter ? 'text-white' : 'text-mist group-hover:text-white'}`}>{c.title}</span>
                    <span className="ml-auto hidden font-serif italic text-mist sm:block">{c.subtitle}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <div className="space-y-9 text-sm">
            <fieldset>
              <legend className="mb-3 text-base text-white">Rendu</legend>
              <div className="flex gap-2">
                {TIERS.map(([id, name]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={tier === id}
                    className={`cursor-pointer rounded-full border px-4 py-2 transition-colors ${tier === id ? 'border-white bg-white text-black' : 'border-white/25 text-ink hover:border-white/70'}`}
                    onClick={() => getState().set({ tier: id, autoTier: false })}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </fieldset>
            <div>
              <h2 className="mb-3 text-base text-white">Confort</h2>
              <label className="flex cursor-pointer items-center gap-3 py-1 text-ink">
                <input type="checkbox" className="size-4 accent-sky-300" checked={reduced} onChange={(e) => getState().set({ reducedMotion: e.target.checked })} />
                Réduire les mouvements : plans composés, sans vol de caméra
              </label>
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
                <button type="button" className="cursor-pointer py-1 text-ink underline decoration-white/30 underline-offset-4 hover:decoration-white" onClick={actions.readText}>
                  Lire la version texte
                </button>
                <button type="button" className="cursor-pointer py-1 text-ink underline decoration-white/30 underline-offset-4 hover:decoration-white" onClick={() => { close(); actions.restart() }}>
                  Recommencer le voyage
                </button>
                <button type="button" className="cursor-pointer py-1 text-ink underline decoration-white/30 underline-offset-4 hover:decoration-white" onClick={actions.returnToOpening}>
                  Revenir à l’ouverture
                </button>
              </div>
            </div>
            <div className="hidden sm:block">
              <h2 className="mb-3 text-base text-white">Clavier</h2>
              <dl className="grid grid-cols-[5rem_1fr] gap-y-1.5">
                {SHORTCUTS.map(([k, d]) => (
                  <div key={k} className="contents">
                    <dt className="label text-ink">{k}</dt>
                    <dd className="text-mist">{d}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <details>
              <summary className="cursor-pointer text-base text-white">Crédits</summary>
              <ul className="mt-3 space-y-1.5 text-mist">
                {Object.values(ASSETS).map((a) => (
                  <li key={a.id}>{a.credit}</li>
                ))}
                {SOUND_CREDITS.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </details>
            {errors.length > 0 && (
              <p className="text-mist">Certains modèles n’ont pas pu être chargés et apparaissent en repères holographiques : {errors.map((e) => ASSETS[e].label).join(', ')}.</p>
            )}
          </div>
        </div>
      </div>
    </dialog>
  )
}

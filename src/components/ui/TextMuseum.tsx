/** The whole museum as a document: the 2D alternative and the WebGL fallback. */
import { ASSETS, SOUND_CREDITS } from '@/config/assets'
import { CHAPTERS, EXHIBITIONS, type Milestone } from '@/config/chapters'
import { linesOf } from '@/config/narration'
import { THEMES } from '@/config/world'
import { getState, useStore } from '@/state/store'
import { FUTURE_LABEL, PAST_LABEL } from './ExhibitPanel'

function Voice({ children }: { children: string }) {
  return <p className="text-pretty font-serif text-xl italic leading-relaxed text-ink">{children}</p>
}

function Entries({ items, color }: { items: Milestone[]; color: string }) {
  return (
    <ol className="mt-5 space-y-4">
      {items.map((m) => (
        <li key={m.year} className="grid grid-cols-[3.6rem_1fr] gap-3">
          <span className="label pt-1 !text-xs" style={{ color }}>{m.year}</span>
          <div>
            <p className="text-white">{m.title}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-mist">{m.text}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

export default function TextMuseum() {
  const webgl = useStore((s) => s.webgl)
  return (
    <div className="mx-auto max-w-5xl px-6 pb-24 sm:px-10">
      <header className="pt-16 sm:pt-24">
        <h1 className="wordmark text-3xl text-white sm:text-5xl">CHRONOS</h1>
        <p className="mt-6 text-lg font-light text-ink">Le musée des accomplissements de l’humanité</p>
        <p className="label mt-3 text-mist">2006 — 2046</p>
        {webgl ? (
          <button type="button" className="cta mt-8 text-sm" onClick={() => getState().set({ mode: '3d' })}>
            Entrer dans le musée 3D
          </button>
        ) : (
          <p className="mt-8 max-w-prose text-mist">Ce navigateur ne peut pas afficher le musée 3D : en voici tout le contenu.</p>
        )}
        <nav aria-label="Les salles" className="mt-12">
          <ul className="flex flex-wrap gap-x-7 gap-y-2">
            {EXHIBITIONS.map((x) => (
              <li key={x.id}>
                <a className="text-ink underline decoration-white/30 underline-offset-8 hover:decoration-white" href={`#${x.id}`}>{x.title}</a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main>
        {CHAPTERS.map((c) => {
          const lines = linesOf(c.id)
          if (c.kind === 'passage') {
            return (
              <section key={c.id} aria-label={c.title} className="mt-24 max-w-prose space-y-5">
                {lines.map((l) => <Voice key={l}>{l}</Voice>)}
              </section>
            )
          }
          const { accent } = THEMES[c.id]
          return (
            <article key={c.id} id={c.id} className="mt-28 scroll-mt-10" aria-labelledby={`${c.id}-title`}>
              <p className="label" style={{ color: accent }}>Salle {String(c.number).padStart(2, '0')}</p>
              <h2 id={`${c.id}-title`} className="mt-3 text-4xl font-extralight text-white sm:text-5xl">{c.title}</h2>
              <p className="mt-2 font-serif text-lg italic text-mist">{c.subtitle}</p>
              <div className="mt-10 grid gap-12 md:grid-cols-2 md:gap-16">
                <section aria-label="Passé">
                  <p className="label text-ink">{PAST_LABEL}</p>
                  <div className="mt-3 h-px bg-gradient-to-r from-white/80 to-transparent" />
                  <div className="mt-5"><Voice>{lines[0]}</Voice></div>
                  <h3 className="mt-8 text-xl font-light text-white">{c.past.headline}</h3>
                  <Entries items={c.past.milestones} color="#fff" />
                  <h3 className="mt-8 text-white">Pourquoi c’était décisif</h3>
                  <p className="mt-2 leading-relaxed text-mist">{c.why}</p>
                  <p className="mt-5 text-xs text-haze">Histoire documentée.</p>
                </section>
                <section aria-label="Futur">
                  <p className="label" style={{ color: accent }}>{FUTURE_LABEL}</p>
                  <div className="mt-3 h-px" style={{ background: `repeating-linear-gradient(90deg, ${accent} 0 8px, transparent 8px 14px)` }} />
                  <div className="mt-5"><Voice>{lines[1]}</Voice></div>
                  <h3 className="mt-8 text-xl font-light text-white">{c.future.headline}</h3>
                  <Entries items={c.future.milestones} color={accent} />
                  <h3 className="mt-8 text-white">Ce que cela changerait dans nos vies</h3>
                  <p className="mt-2 leading-relaxed text-mist">{c.impact}</p>
                  <p className="mt-5 text-xs text-haze">Un scénario spéculatif, imaginé par ce musée.</p>
                </section>
              </div>
              <div className="mt-10 max-w-prose"><Voice>{lines[2]}</Voice></div>
            </article>
          )
        })}
      </main>

      <footer className="mt-28 border-t border-white/10 pt-8 text-sm text-haze">
        <p className="text-mist">Crédits</p>
        <ul className="mt-2 space-y-1">
          {Object.values(ASSETS).map((a) => <li key={a.id}>{a.credit}</li>)}
          {SOUND_CREDITS.map((c) => <li key={c}>{c}</li>)}
        </ul>
      </footer>
    </div>
  )
}

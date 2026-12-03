import { useStore } from '@/state/store'

/** Cuts to black between distant moments. */
export function Veil() {
  const on = useStore((s) => s.veil)
  return <div aria-hidden className={`pointer-events-none fixed inset-0 z-30 bg-black transition-opacity duration-500 ${on ? 'opacity-100' : 'opacity-0'}`} />
}

/** Reduced motion: every narration beat is a cut, softened by a short fade from black. */
export function CutFade() {
  const still = useStore((s) => s.reducedMotion)
  const segment = useStore((s) => s.segment)
  return still ? <div key={segment} aria-hidden className="cut pointer-events-none fixed inset-0 z-10 bg-black" /> : null
}

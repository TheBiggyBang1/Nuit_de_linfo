import { useFrame } from '@react-three/fiber'
import { Bloom, ChromaticAberration, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, ToneMappingMode } from 'postprocessing'
import { useMemo } from 'react'
import { Vector2 } from 'three'
import { CHAPTERS } from '@/config/chapters'
import { useQuality } from '@/hooks/three'
import { window4 } from '@/lib/math'
import { journey } from '@/state/journey'
import { useStore } from '@/state/store'

/** Film finish. Skipped entirely on the low tier, where the renderer tone-maps directly. */
export function Effects() {
  const { post } = useQuality()
  const tier = useStore((s) => s.tier)
  const reduced = useStore((s) => s.reducedMotion)
  const offset = useMemo(() => new Vector2(), [])

  useFrame(() => {
    // lens stress while time is crossed, and a trace of it at travelling speed
    const inExhibit = CHAPTERS[journey.chapter].kind === 'exhibition'
    const rift = inExhibit ? window4(0.46, 0.51, 0.54, 0.59, journey.t) : 0
    const speed = Math.min(1, Math.abs(journey.velocity) * 14)
    const v = reduced ? 0 : rift * 0.0026 + speed * 0.0007
    offset.set(v, v * 0.4)
  })

  if (!post) return null
  return (
    <EffectComposer multisampling={tier === 'high' ? 4 : 0} enableNormalPass={false}>
      <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.72} luminanceSmoothing={0.3} radius={0.72} />
      <ChromaticAberration offset={offset} radialModulation modulationOffset={0.25} />
      <Vignette offset={0.28} darkness={0.72} />
      <Noise premultiply blendFunction={BlendFunction.SCREEN} opacity={0.22} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}

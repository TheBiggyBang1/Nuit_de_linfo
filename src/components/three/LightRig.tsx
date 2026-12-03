import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { DirectionalLight, HemisphereLight, PointLight, SpotLight } from 'three'
import { useQuality } from '@/hooks/three'
import { mood, updateMood } from '@/lib/theme'
import { journey } from '@/state/journey'

/**
 * One fixed set of lights that travels with the visitor. Keeping the light count constant
 * means no shader ever has to be recompiled when a hall appears.
 */
export function LightRig() {
  const { shadows, shadowMap } = useQuality()
  const hemi = useRef<HemisphereLight>(null)
  const key = useRef<DirectionalLight>(null)
  const fill = useRef<PointLight>(null)
  const rim = useRef<PointLight>(null)
  const top = useRef<SpotLight>(null)

  useEffect(() => {
    const k = key.current
    const s = top.current
    if (!k || !s) return
    k.shadow.camera.left = k.shadow.camera.bottom = -17
    k.shadow.camera.right = k.shadow.camera.top = 17
    k.shadow.camera.far = 70
    k.shadow.camera.updateProjectionMatrix()
    k.parent?.add(k.target)
    s.parent?.add(s.target)
  }, [])

  useFrame(() => {
    updateMood()
    const f = mood.focus
    const breathe = journey.opening
    if (hemi.current) {
      hemi.current.color.copy(mood.hemiSky)
      hemi.current.groundColor.copy(mood.hemiGround)
      hemi.current.intensity = mood.hemi * breathe
    }
    if (key.current) {
      key.current.color.copy(mood.key)
      key.current.intensity = mood.keyIntensity * breathe
      key.current.position.copy(f).add(mood.sun)
      key.current.target.position.copy(f)
    }
    if (fill.current) {
      fill.current.color.copy(mood.fill)
      fill.current.intensity = 420 * mood.practical
      fill.current.position.set(f.x - 13, f.y + 7, f.z + 5)
    }
    if (rim.current) {
      rim.current.color.copy(mood.rim)
      rim.current.intensity = 520 * mood.practical
      rim.current.position.set(f.x + 5, f.y + 11, f.z - 14)
    }
    if (top.current) {
      top.current.color.copy(mood.key)
      top.current.position.set(f.x, f.y + 23, f.z)
      top.current.target.position.copy(f)
    }
  }, -1)

  return (
    <group>
      <hemisphereLight ref={hemi} />
      <directionalLight
        ref={key}
        castShadow={shadows}
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <pointLight ref={fill} distance={46} decay={2} />
      <pointLight ref={rim} distance={46} decay={2} />
      <spotLight ref={top} intensity={900} distance={44} angle={0.52} penumbra={1} decay={2} />
    </group>
  )
}

import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { DirectionalLight, HemisphereLight, PointLight } from 'three'
import { useQuality } from '@/hooks/three'
import { mood } from '@/lib/theme'

/**
 * One fixed set of lights: a key from the sun, a rim from behind the subject, the sky, and the
 * glow of the exhibit itself. The count never changes, so no shader is ever recompiled.
 */
export function LightRig() {
  const { shadows, shadowMap } = useQuality()
  const hemi = useRef<HemisphereLight>(null)
  const key = useRef<DirectionalLight>(null)
  const rim = useRef<DirectionalLight>(null)
  const glow = useRef<PointLight>(null)

  useEffect(() => {
    for (const l of [key.current, rim.current]) if (l) l.parent?.add(l.target)
  }, [])

  // after the scenes, which may move the focus or add a glow
  useFrame(() => {
    const f = mood.focus
    if (hemi.current) {
      hemi.current.color.copy(mood.hemiSky)
      hemi.current.groundColor.copy(mood.hemiGround)
      hemi.current.intensity = mood.hemi
    }
    const k = key.current
    if (k) {
      k.color.copy(mood.key)
      k.intensity = mood.keyGain
      k.position.copy(mood.keyDir).multiplyScalar(120).add(f)
      k.position.y = Math.max(k.position.y, f.y + 3)
      k.target.position.copy(f)
      const c = k.shadow.camera
      if (c.right !== mood.focusSize) {
        c.left = c.bottom = -mood.focusSize
        c.right = c.top = mood.focusSize
        c.far = 300
        c.updateProjectionMatrix()
      }
    }
    if (rim.current) {
      rim.current.color.copy(mood.rim)
      rim.current.intensity = mood.rimGain
      // opposite side of the key, behind the subject and slightly above
      rim.current.position.set(f.x - Math.sign(mood.keyDir.x || 1) * 40, f.y + 30, f.z - 60)
      rim.current.target.position.copy(f)
    }
    if (glow.current) {
      glow.current.color.copy(mood.glowColor)
      glow.current.intensity = mood.glowGain * 900
      glow.current.position.copy(mood.glowAt)
    }
  }, 0.5)

  return (
    <group>
      <hemisphereLight ref={hemi} />
      <directionalLight ref={key} castShadow={shadows} shadow-mapSize={[shadowMap, shadowMap]} shadow-bias={-0.0006} shadow-normalBias={0.06} />
      <directionalLight ref={rim} />
      <pointLight ref={glow} distance={160} decay={1.6} />
    </group>
  )
}

/**
 * The bridge between past and future: a curtain of light and rotating time rings that
 * sweeps outward through whichever hall the visitor is in.
 */
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { AdditiveBlending, Color, DoubleSide, MeshBasicMaterial, ShaderMaterial, type Group, type Mesh } from 'three'
import { CHAPTERS } from '@/config/chapters'
import { HALL_POSITION } from '@/config/world'
import { useDisposable } from '@/hooks/three'
import { NOISE } from '@/lib/glsl'
import { smooth, window4 } from '@/lib/math'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'

const RINGS = 9

export function TimeRift() {
  const root = useRef<Group>(null)
  const curtain = useRef<Mesh>(null)
  const floor = useRef<Mesh>(null)
  const rings = useRef<(Mesh | null)[]>([])

  const curtainMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uColor: { value: new Color() }, uTime: { value: 0 }, uAlpha: { value: 0 } },
        vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `
          ${NOISE}
          uniform vec3 uColor; uniform float uTime, uAlpha; varying vec2 vUv; varying vec3 vP;
          void main(){
            float a = atan(vP.z, vP.x);
            float streak = vnoise(vec3(cos(a) * 26., sin(a) * 26., vUv.y * 1.6 - uTime * 2.6));
            streak = pow(smoothstep(.45, 1., streak), 2.) * 1.4;
            float foot = pow(max(1. - vUv.y, 0.), 5.);
            float fade = smoothstep(1., .45, vUv.y);
            gl_FragColor = vec4(uColor * 1.5, (streak * fade + foot) * uAlpha);
          }`,
      }),
    [],
  )
  const ringMaterial = useDisposable(
    () => new MeshBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false }),
    [],
  )

  useFrame(() => {
    const g = root.current
    if (!g) return
    const ch = CHAPTERS[journey.chapter]
    const t = journey.t
    const strength = ch.kind === 'exhibition' ? window4(0.45, 0.5, 0.55, 0.62, t) : 0
    g.visible = strength > 0.004
    if (!g.visible) return
    g.position.copy(HALL_POSITION[ch.id])
    const sweep = smooth(0.45, 0.62, t)
    const radius = 1.2 + sweep * 18
    curtain.current?.scale.set(radius, 15, radius)
    floor.current?.scale.setScalar(radius)
    curtainMaterial.uniforms.uColor.value.copy(mood.accent)
    curtainMaterial.uniforms.uTime.value = journey.time
    curtainMaterial.uniforms.uAlpha.value = strength * 0.75
    ringMaterial.color.copy(mood.accent2).multiplyScalar(1.5)
    ringMaterial.opacity = strength * 0.8
    rings.current.forEach((r, i) => {
      if (!r) return
      const k = i / RINGS
      r.position.y = 5.6 + Math.sin(k * 9 + journey.time * 0.4) * 0.3
      r.scale.setScalar(2.4 + (k * 1.1 + sweep * 1.6) * 5)
      r.rotation.set(Math.PI / 2 + Math.sin(k * 12) * 0.9 * (1 - sweep), (sweep * 3 + journey.time * 0.2) * (i % 2 ? 1 : -1) + k * 5, 0)
    })
  })

  return (
    <group ref={root} visible={false}>
      <mesh ref={curtain} material={curtainMaterial} position-y={7.5}>
        <cylinderGeometry args={[1, 1, 1, 96, 1, true]} />
      </mesh>
      <mesh ref={floor} rotation-x={-Math.PI / 2} position-y={0.45} material={ringMaterial}>
        <ringGeometry args={[0.985, 1, 128]} />
      </mesh>
      {Array.from({ length: RINGS }, (_, i) => (
        <mesh key={i} material={ringMaterial} ref={(m) => void (rings.current[i] = m)}>
          <torusGeometry args={[1, 0.0035, 6, 160, Math.PI * (1.1 + (i % 4) * 0.22)]} />
        </mesh>
      ))}
    </group>
  )
}

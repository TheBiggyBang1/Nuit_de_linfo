/** 2015: a booster comes back through the night and stands on a concrete circle by the sea. */
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { CanvasTexture, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, ShaderMaterial, SRGBColorSpace, type Group } from 'three'
import { Booster, LEG_CLEARANCE } from '@/components/three/Booster'
import { Flare } from '@/components/three/Flare'
import { useDisposable, usePortrait, useQuality } from '@/hooks/three'
import { AIR, AIR_GLSL } from '@/lib/air'
import { NOISE } from '@/lib/glsl'
import { clamp01, lerp, rng, smooth } from '@/lib/math'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'

const PAD = 19
const DECK = 0.4
/** Chapter-local moments of the last burn. */
const FIRST_LIGHT = 0.012
const TOUCHDOWN = 0.15

function paint() {
  const N = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = N
  const g = canvas.getContext('2d')!
  const r = rng(31)
  g.fillStyle = '#4b4c4e'
  g.fillRect(0, 0, N, N)
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)'
    g.fillRect(r() * N, r() * N, 1 + r() * 5, 1 + r() * 5)
  }
  g.strokeStyle = 'rgba(0,0,0,.35)'
  g.lineWidth = 2
  for (let i = 1; i < 12; i++) {
    const k = (i / 12) * N
    g.beginPath()
    g.moveTo(k, 0)
    g.lineTo(k, N)
    g.moveTo(0, k)
    g.lineTo(N, k)
    g.stroke()
  }
  const ring = (radius: number, width: number, color: string) => {
    g.strokeStyle = color
    g.lineWidth = width
    g.beginPath()
    g.arc(N / 2, N / 2, radius * N, 0, 7)
    g.stroke()
  }
  ring(0.47, 16, 'rgba(226,226,220,.75)')
  ring(0.3, 26, 'rgba(226,226,220,.8)')
  ring(0.16, 12, 'rgba(226,226,220,.7)')
  // burnt by earlier engines
  const burn = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N * 0.24)
  burn.addColorStop(0, 'rgba(8,7,6,.9)')
  burn.addColorStop(0.4, 'rgba(14,12,11,.6)')
  burn.addColorStop(1, 'rgba(14,12,11,0)')
  g.fillStyle = burn
  g.fillRect(0, 0, N, N)
  const t = new CanvasTexture(canvas)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Dust and steam thrown outwards along the ground, lit by the flame that raises them. */
function Blast({ strength, fire }: { strength: () => number; fire: () => number }) {
  const { particles } = useQuality()
  const geometry = useDisposable(() => {
    const n = Math.round(46 * Math.max(0.5, particles))
    const r = rng(8)
    const g = new InstancedBufferGeometry().copy(new PlaneGeometry() as unknown as InstancedBufferGeometry)
    g.instanceCount = n
    g.setAttribute('aSeed', new InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => r()), 4))
    return g
  }, [particles])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...AIR, uTime: { value: 0 }, uOn: { value: 0 }, uFire: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; uniform float uTime, uOn; varying vec2 vP; varying float vAge, vSeed, vR; varying vec3 vView;
          void main(){
            vAge = fract(aSeed.x + uTime * (.07 + .05 * aSeed.y)); vSeed = aSeed.z; vP = position.xy * 2.;
            float a = aSeed.w * 6.2832;
            vR = mix(1.4, 8. + 11. * aSeed.y, sqrt(vAge)) * (.45 + .55 * uOn);
            float size = mix(2.2, 7.5, vAge) * (.7 + .6 * aSeed.z);
            vec3 c = vec3(cos(a) * vR, size * .26 + vAge * 1.2, sin(a) * vR);
            vec4 mv = modelViewMatrix * vec4(c, 1.); mv.xy += position.xy * vec2(size * 1.5, size); vView = mv.xyz;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          ${NOISE}${AIR_GLSL}
          uniform float uOn, uFire, uTime; varying vec2 vP; varying float vAge, vSeed, vR; varying vec3 vView;
          void main(){
            float r = length(vP);
            float n = fbm(vec3(vP * 1.5 + vSeed * 20., uTime * .12 + vSeed * 9.), 4);
            float a = smoothstep(1., .1, r + (n - .5) * .9) * smoothstep(0., .12, vAge) * (1. - smoothstep(.45, 1., vAge));
            vec3 c = vec3(.028, .034, .05) * (.6 + n) + vec3(1.5, .62, .22) * uFire * (.25 + n) / (1. + vR * vR * .045);
            gl_FragColor = vec4(airApply(c, vView), a * uOn * .5);
          }`,
      }),
    [],
  )
  const group = useRef<Group>(null)
  useFrame(() => {
    const on = strength()
    if (group.current) group.current.visible = on > 0.005
    material.uniforms.uTime.value = journey.time
    material.uniforms.uOn.value = on
    material.uniforms.uFire.value = fire()
  })
  return (
    <group ref={group} position-y={DECK}>
      <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={6} />
    </group>
  )
}

export function LandingZone({ active }: { active: () => boolean }) {
  const portrait = usePortrait()
  const booster = useRef<Group>(null)
  const s = useRef({ k: 0, height: 60, thrust: 0, legs: 0, blast: 0 })
  const texture = useDisposable(paint, [])
  const x = portrait ? -3.4 : 0

  useFrame(() => {
    if (!active()) return
    const { t, time } = journey
    const v = s.current
    v.k = clamp01((t - FIRST_LIGHT) / (TOUCHDOWN - FIRST_LIGHT))
    // a burn that ends exactly at the ground
    const left = (1 - v.k) ** 2
    v.height = 54 * left
    v.legs = smooth(0.5, 0.82, v.k)
    v.thrust = smooth(0, 0.06, v.k) * (1 - smooth(TOUCHDOWN, TOUCHDOWN + 0.007, t))
    v.blast = Math.max(v.thrust * smooth(16, 1, v.height), smooth(TOUCHDOWN - 0.01, TOUCHDOWN, t) * (1 - 0.8 * smooth(TOUCHDOWN + 0.005, TOUCHDOWN + 0.07, t)))
    const g = booster.current
    if (g) {
      const sway = Math.sqrt(left)
      g.position.set(x + sway * 5 + Math.sin(time * 1.3) * 0.12 * sway, DECK + LEG_CLEARANCE + v.height, -sway * 4)
      g.rotation.set(-0.05 * sway, 0.62, -0.07 * sway + Math.sin(time * 1.7) * 0.006 * sway)
    }
    const lit = v.thrust * (0.94 + 0.06 * Math.sin(time * 37))
    mood.glowColor.set('#ff9c52')
    mood.glowGain = lit * lerp(0.12, 0.42, smooth(40, 2, v.height))
    mood.glowAt.set(mood.origin.x + x, mood.origin.y + Math.max(1.4, v.height - 4), mood.origin.z + 2)
    mood.focus.y += 9
    mood.focusSize = 24
  })

  return (
    <group>
      <group ref={booster}>
        <Booster thrust={() => s.current.thrust} height={() => s.current.height + LEG_CLEARANCE} legs={() => s.current.legs} />
      </group>
      <group position-x={x}>
        <mesh position-y={DECK / 2 - 0.01} receiveShadow>
          <cylinderGeometry args={[PAD, PAD + 0.6, DECK, 96]} />
          <meshStandardMaterial color="#2c2d31" roughness={0.9} />
        </mesh>
        <mesh position-y={DECK} rotation-x={-Math.PI / 2} receiveShadow>
          <circleGeometry args={[PAD, 96]} />
          <meshStandardMaterial map={texture} roughness={0.78} metalness={0} />
        </mesh>
        {/* causeway to the shore */}
        <mesh position={[4, DECK / 2 - 0.05, -70]} receiveShadow>
          <boxGeometry args={[7, DECK, 106]} />
          <meshStandardMaterial color="#26272b" roughness={0.95} />
        </mesh>
        <Blast strength={() => s.current.blast} fire={() => s.current.thrust * smooth(20, 1, s.current.height)} />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2 + 0.2
          return (
            <mesh key={i} position={[Math.cos(a) * (PAD - 0.5), DECK + 0.08, Math.sin(a) * (PAD - 0.5)]}>
              <sphereGeometry args={[0.09, 10, 8]} />
              <meshBasicMaterial color={[3.4, 2.9, 2]} toneMapped={false} />
            </mesh>
          )
        })}
      </group>
      <Shore />
    </group>
  )
}

/** The low coast behind the pad, with its towers and work lights. */
function Shore() {
  return (
    <group>
      {([[-90, -150, 120, 5], [30, -170, 150, 7], [150, -160, 110, 4.5]] as const).map(([px, pz, w, h]) => (
        <mesh key={px} position={[px, -1, pz]} scale={[w, h, 26]}>
          <sphereGeometry args={[1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#05070c" roughness={1} />
        </mesh>
      ))}
      {([[-64, -132, 26], [52, -138, 34], [58, -140, 22], [-30, -136, 14]] as const).map(([px, pz, h]) => (
        <group key={px} position={[px, 0, pz]}>
          <mesh position-y={h / 2}>
            <boxGeometry args={[0.7, h, 0.7]} />
            <meshStandardMaterial color="#0c0f16" roughness={0.9} />
          </mesh>
          <mesh position-y={h + 0.3}>
            <sphereGeometry args={[0.35, 10, 8]} />
            <meshBasicMaterial color={[3, 0.35, 0.25]} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <Flare color="#ffd9a8" size={5} gain={() => 0.5} position={[-58, 6, -128]} />
      <Flare color="#cfe2ff" size={4} gain={() => 0.45} position={[44, 7, -132]} />
      <Flare color="#ffd9a8" size={3.4} gain={() => 0.4} position={[86, 5, -136]} />
    </group>
  )
}

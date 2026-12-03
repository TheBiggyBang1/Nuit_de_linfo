/** The journey's two bookends: Earth before the museum, and Earth with everything it taught us. */
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedMesh, MeshBasicMaterial, Object3D, ShaderMaterial, Vector3, type Group } from 'three'
import { Flare } from '@/components/three/Flare'
import { Model, findByName } from '@/components/three/Model'
import { Planet } from '@/components/three/Planet'
import { Visitor } from '@/components/three/Visitor'
import { ripples } from '@/components/three/Water'
import { chapterIndex, EXHIBITIONS } from '@/config/chapters'
import { HALL_POSITION, THEMES, type ChapterId } from '@/config/world'
import { useDisposable, useExhibit } from '@/hooks/three'
import { NOISE } from '@/lib/glsl'
import { lerp, smooth, rng } from '@/lib/math'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'
import { MiniTorus } from './EnergyScene'
import { Hologram } from './BodyScene'

// ── the gate ──────────────────────────────────────────────────────────────────
const RING = 22
const RING_Y = 18

/** Light held inside the ring, like the surface of something deep. */
function Membrane() {
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uTime: { value: 0 }, uK: { value: 0 } },
        vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `
          ${NOISE}
          uniform float uTime, uK; varying vec2 vP;
          void main(){
            float r = length(vP); float a = atan(vP.y, vP.x);
            float w = fbm(vec3(vP * 2.4 + fbm(vec3(vP * 3., uTime * .05), 3) * 1.6, uTime * .08), 4);
            float edge = smoothstep(.55, 1., r);
            float rays = pow(max(vnoise(vec3(cos(a) * 9., sin(a) * 9., uTime * .18)), 0.), 3.) * smoothstep(.25, 1., r);
            vec3 c = vec3(.35, .6, 1.) * (smoothstep(.48, .9, w) * .22 + rays * .55 * edge + pow(edge, 5.) * .8);
            gl_FragColor = vec4(c * (.22 + uK), 1.);
          }`,
      }),
    [],
  )
  useFrame(() => {
    material.uniforms.uTime.value = journey.time
    material.uniforms.uK.value = smooth(0.7, 1, journey.t)
  })
  return (
    <mesh material={material} scale={RING - 1.15} renderOrder={2}>
      <circleGeometry args={[1, 96]} />
    </mesh>
  )
}

/** Forty posts along the causeway, one for each year of the journey. Twenty are already lit. */
function Years() {
  const posts = useRef<InstancedMesh>(null)
  const lamps = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const d = new Object3D()
    const c = new Color()
    for (let i = 0; i < 40; i++) {
      d.position.set(i % 2 ? 1.75 : -1.75, 0.55, 40 - i * 1.72)
      d.updateMatrix()
      posts.current?.setMatrixAt(i, d.matrix)
      d.position.y = 1.16
      d.updateMatrix()
      lamps.current?.setMatrixAt(i, d.matrix)
      lamps.current?.setColorAt(i, i < 20 ? c.setRGB(3.2, 2.5, 1.7) : c.setRGB(0.25, 0.5, 1.1))
    }
    for (const m of [posts.current, lamps.current])
      if (m) {
        m.instanceMatrix.needsUpdate = true
        if (m.instanceColor) m.instanceColor.needsUpdate = true
      }
  }, [])
  return (
    <>
      <instancedMesh ref={posts} args={[undefined, undefined, 40]} frustumCulled={false}>
        <boxGeometry args={[0.07, 1.1, 0.07]} />
        <meshStandardMaterial color="#07090f" roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={lamps} args={[undefined, undefined, 40]} frustumCulled={false}>
        <boxGeometry args={[0.09, 0.14, 0.09]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </>
  )
}

export function OpeningEarth() {
  const orbit = useRef<Group>(null)
  const gate = useRef<Group>(null)
  const spin = useRef<Group>(null)
  const visitor = useRef<Group>(null)
  const metal = { color: '#0c0f16', metalness: 0.85, roughness: 0.38 } as const
  const group = useExhibit('prologue', ({ act, t, time }) => {
    if (orbit.current) orbit.current.visible = act === 0 && journey.opening > 0.01
    if (gate.current) gate.current.visible = act === 1
    if (spin.current) spin.current.rotation.z = time * 0.03
    if (act === 1) {
      ripples.at.set(0, 3)
      ripples.strength = 0.15
      mood.focus.z -= 10
      mood.glowColor.set('#9cc4ff')
      mood.glowGain = 0.5
      mood.glowAt.copy(mood.origin).add(gateGlow)
    }
    if (visitor.current) visitor.current.position.z = lerp(14, 2, smooth(0.45, 1, t))
  })
  return (
    <group ref={group} position={HALL_POSITION.prologue}>
      <group ref={orbit}>
        <Planet id="earth" radius={64} position={[0, -62, -40]} rotation={[0.9, 0.6, 0]} spin={0.012} tilt={0.41} atmosphere="#4f9dff" light={2.2} />
      </group>
      <group ref={gate}>
        <mesh position={[0, 0.06, 6]} receiveShadow>
          <boxGeometry args={[2.8, 0.14, 78]} />
          <meshStandardMaterial color="#0a0c12" roughness={0.35} metalness={0.4} />
        </mesh>
        <Years />
        <group position={[0, RING_Y, -30]}>
          <mesh>
            <torusGeometry args={[RING, 0.95, 24, 220]} />
            <meshStandardMaterial {...metal} />
          </mesh>
          <mesh>
            <torusGeometry args={[RING - 1.02, 0.06, 10, 220]} />
            <meshBasicMaterial color={[3.2, 4.4, 6.4]} toneMapped={false} />
          </mesh>
          <group ref={spin}>
            {Array.from({ length: 12 }, (_, i) => (
              <mesh key={i} rotation-z={(i / 12) * Math.PI * 2}>
                <torusGeometry args={[RING + 1.7, 0.16, 8, 40, 0.34]} />
                <meshStandardMaterial {...metal} />
              </mesh>
            ))}
          </group>
          <Membrane />
          <Flare color="#8fb8ff" size={50} gain={() => 0.25 + 0.6 * smooth(0.7, 1, journey.t)} position={[0, -9, -2]} />
        </group>
        <group ref={visitor} position={[0, 0.13, 10]}>
          <Visitor />
        </group>
      </group>
    </group>
  )
}
const gateGlow = new Vector3(0, 12, -28)

// ── finale ────────────────────────────────────────────────────────────────────
const ORBIT = 44
const FINALE = chapterIndex('finale')

function MiniNetwork() {
  const ref = useRef<Group>(null)
  const { points, lines } = useMemo(() => {
    const r = rng(16)
    const p: number[][] = []
    for (let i = 0; i < 110; i++) {
      const y = 1 - ((i + 0.5) / 110) * 2
      const a = i * 2.39996
      const q = Math.sqrt(1 - y * y)
      const k = 1.1 + r() * 0.6
      p.push([Math.cos(a) * q * k, y * k, Math.sin(a) * q * k])
    }
    const l: number[] = []
    p.forEach((a, i) =>
      p.forEach((b, j) => {
        if (j > i && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.75) l.push(...a, ...b)
      }),
    )
    const points = new BufferGeometry()
    points.setAttribute('position', new BufferAttribute(new Float32Array(p.flat()), 3))
    const lines = new BufferGeometry()
    lines.setAttribute('position', new BufferAttribute(new Float32Array(l), 3))
    return { points, lines }
  }, [])
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.3
  })
  return (
    <group ref={ref}>
      <points geometry={points}>
        <pointsMaterial size={0.5} color={new Color(0.8, 1.6, 2.6)} toneMapped={false} fog={false} />
      </points>
      <lineSegments geometry={lines}>
        <lineBasicMaterial color={new Color(0.35, 0.8, 1.8)} transparent opacity={0.6} toneMapped={false} fog={false} />
      </lineSegments>
    </group>
  )
}

function Spinner({ children, speed = 0.3 }: { children: ReactNode; speed?: number }) {
  const ref = useRef<Group>(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * speed * journey.motion
  })
  return <group ref={ref}>{children}</group>
}

function MiniTurbine() {
  const rotor = useRef<Object3D | undefined>(undefined)
  useFrame((_, dt) => {
    if (rotor.current) rotor.current.rotation.y += dt * 1.6
  })
  return (
    <group>
      <Model id="turbine" scale={0.42} position-y={-1.7} onModel={(root) => void (rotor.current = findByName(root, 'Rotor'))} />
      <MiniTorus />
    </group>
  )
}

const EMBLEMS: Record<string, ReactNode> = {
  ai: <MiniNetwork />,
  medicine: (
    <Spinner>
      <Model id="dna" scale={0.42} />
    </Spinner>
  ),
  space: <Planet id="mars" radius={1.6} spin={0.2} atmosphere="#e08a5a" sun={[-0.5, 0.3, 0.8]} light={2} />,
  energy: <MiniTurbine />,
  body: (
    <Spinner speed={0.25}>
      <group scale={2.1} position-y={-1.9}>
        <Hologram alpha={() => 1} />
      </group>
    </Spinner>
  ),
  environment: (
    <Spinner speed={0.2}>
      <Model id="birch" scale={0.72} position-y={-1.8} />
    </Spinner>
  ),
}

function Emblem({ id, index }: { id: ChapterId; index: number }) {
  const ref = useRef<Group>(null)
  const state = useRef(0)
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const t = journey.local[FINALE]
    // each achievement joins the orbit in the order it was visited
    const enter = smooth(0.1 + index * 0.04, 0.24 + index * 0.04, t)
    const leave = smooth(0.7 + index * 0.012, 0.84 + index * 0.012, t)
    // three on each side of the Earth, so that all six are always in sight
    const side = index < 3 ? -1 : 1
    const row = index % 3
    const spread = (1.5 - 0.5 * enter) * (1 - leave * 0.6)
    const drift = journey.time * 0.22 + index * 1.7
    g.position.set(side * (row === 1 ? 57 : 43) * spread, ((1 - row) * 20 + Math.sin(drift) * 1.6) * spread, 14 + Math.cos(drift) * 3)
    g.scale.setScalar(Math.max(0.0001, 2.9 * enter * (1 - leave)))
    g.visible = enter > 0.004 && leave < 0.996
    state.current = enter * (1 - leave)
  })
  return (
    <group ref={ref}>
      {EMBLEMS[id]}
      <Flare color={THEMES[id].accent} size={9} gain={() => state.current * 0.5} />
    </group>
  )
}

const CROWD = [-7.4, -4.9, -3.1, -0.4, 1.1, 3.9, 6.6] as const

export function FinaleScene() {
  const earth = useRef<Group>(null)
  const line = useDisposable(
    () => new MeshBasicMaterial({ color: new Color(0.5, 0.75, 1.3), transparent: true, toneMapped: false, fog: false, blending: AdditiveBlending, depthWrite: false }),
    [],
  )
  const group = useExhibit('finale', ({ t }) => {
    line.opacity = 0.4 * smooth(0.14, 0.34, t) * (1 - smooth(0.7, 0.82, t))
    if (earth.current) earth.current.position.y = lerp(-6, 25, smooth(0, 0.22, t))
    ripples.at.set(0, -8)
    ripples.strength = 0.05
    mood.focus.z -= 4
    mood.focusSize = 20
  })
  return (
    <group ref={group} position={HALL_POSITION.finale}>
      <group ref={earth} position={[0, 25, -110]}>
        <Planet id="earth" radius={27} spin={0.03} atmosphere="#4f9dff" sun={[-0.75, 0.35, 0.5]} light={1.8} glow={() => 1 - 0.3 * smooth(0.75, 0.95, journey.local[FINALE])} />
        <mesh material={line} rotation={[Math.PI / 2 - 0.2, 0, 0]}>
          <torusGeometry args={[ORBIT, 0.05, 4, 260]} />
        </mesh>
        {EXHIBITIONS.map((x, i) => (
          <Emblem key={x.id} id={x.id} index={i} />
        ))}
      </group>
      {CROWD.map((x, i) => (
        <Visitor key={x} position={[x, 0, Math.sin(i * 5.1) * 1.2]} rotation-y={Math.sin(i * 3.3) * 0.25} scale={i === 4 ? 0.68 : 0.95 + (i % 3) * 0.05} />
      ))}
    </group>
  )
}

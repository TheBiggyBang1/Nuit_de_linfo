/** The journey's two bookends: Earth before the museum, and Earth with everything it taught us. */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type ReactNode } from 'react'
import { BufferAttribute, BufferGeometry, Color, MeshBasicMaterial, type Group, type Object3D } from 'three'
import { Model, findByName } from '@/components/three/Model'
import { Planet } from '@/components/three/Planet'
import { chapterIndex, EXHIBITIONS } from '@/config/chapters'
import { HALL_POSITION, OPENING_EARTH, THEMES, type ChapterId } from '@/config/world'
import { useDisposable, useExhibit } from '@/hooks/three'
import { smooth, rng } from '@/lib/math'
import { journey } from '@/state/journey'
import { MiniTorus } from './EnergyScene'
import { Hologram } from './BodyScene'

export function OpeningEarth() {
  const ref = useRef<Group>(null)
  useFrame(() => {
    if (ref.current) ref.current.visible = journey.chapter === 0 && journey.opening > 0.02
  })
  return (
    <group ref={ref} position={OPENING_EARTH}>
      <Planet id="earth" radius={22} spin={0.035} tilt={0.41} atmosphere="#4f9dff" sun={[26, 9, 2]} />
    </group>
  )
}

// ── finale ────────────────────────────────────────────────────────────────────
const ORBIT = 23
const FINALE = chapterIndex('finale')

function MiniNetwork() {
  const ref = useRef<Group>(null)
  const { points, lines } = useMemo(() => {
    const r = rng(16)
    const p: number[][] = []
    for (let i = 0; i < 70; i++) {
      const y = 1 - ((i + 0.5) / 70) * 2
      const a = i * 2.39996
      const q = Math.sqrt(1 - y * y)
      const k = 1.1 + r() * 0.6
      p.push([Math.cos(a) * q * k, y * k, Math.sin(a) * q * k])
    }
    const l: number[] = []
    p.forEach((a, i) =>
      p.forEach((b, j) => {
        if (j > i && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.85) l.push(...a, ...b)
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
        <pointsMaterial size={0.14} color={new Color(0.8, 1.6, 2.6)} toneMapped={false} />
      </points>
      <lineSegments geometry={lines}>
        <lineBasicMaterial color={new Color(0.3, 0.7, 1.6)} transparent opacity={0.6} toneMapped={false} />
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
      <Model id="turbine" scale={0.4} position-y={-1.6} onModel={(root) => void (rotor.current = findByName(root, 'Rotor'))} />
      <group position-y={-1.2}>
        <MiniTorus />
      </group>
    </group>
  )
}

const EMBLEMS: Record<string, ReactNode> = {
  ai: <MiniNetwork />,
  medicine: (
    <Spinner>
      <Model id="dna" scale={0.4} />
    </Spinner>
  ),
  space: <Planet id="mars" radius={1.55} spin={0.2} atmosphere="#e08a5a" />,
  energy: <MiniTurbine />,
  body: (
    <Spinner speed={0.25}>
      <group scale={2} position-y={-1.8}>
        <Hologram alpha={() => 1} />
      </group>
    </Spinner>
  ),
  environment: (
    <Spinner speed={0.2}>
      <Model id="birch" scale={0.66} position-y={-1.6} />
    </Spinner>
  ),
}

function Emblem({ id, index }: { id: ChapterId; index: number }) {
  const ref = useRef<Group>(null)
  const ring = useDisposable(
    () => new MeshBasicMaterial({ color: new Color(THEMES[id].accent).multiplyScalar(1.5), transparent: true, toneMapped: false }),
    [id],
  )
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const t = journey.local[FINALE]
    const a = (index / 6) * Math.PI * 2 + journey.time * 0.045 + 0.4
    // each achievement joins the orbit in the order it was visited
    const enter = smooth(0.06 + index * 0.035, 0.2 + index * 0.035, t)
    const leave = smooth(0.72 + index * 0.012, 0.86 + index * 0.012, t)
    const radius = ORBIT * (1.7 - 0.7 * enter) * (1 - leave * 0.45)
    g.position.set(Math.cos(a) * radius, Math.sin(a * 1 + 0.6) * 3.4 * (1 - leave), Math.sin(a) * radius)
    g.scale.setScalar(Math.max(0.0001, 1.12 * enter * (1 - leave)))
    g.visible = enter > 0.004 && leave < 0.996
    ring.opacity = 0.85 * enter * (1 - leave)
  })
  return (
    <group ref={ref}>
      {EMBLEMS[id]}
      <mesh material={ring} rotation-x={Math.PI / 2}>
        <torusGeometry args={[2.9, 0.018, 6, 100]} />
      </mesh>
      <mesh material={ring} rotation-x={Math.PI / 2} position-y={-0.14}>
        <torusGeometry args={[2.55, 0.009, 6, 100, 4.2]} />
      </mesh>
    </group>
  )
}

export function FinaleScene() {
  const orbit = useRef<Group>(null)
  const line = useDisposable(() => new MeshBasicMaterial({ color: new Color(0.45, 0.65, 1.1), transparent: true, toneMapped: false }), [])
  const group = useExhibit(
    'finale',
    ({ t }) => {
      // beyond the last hall, so it never doubles as a second Earth in its sky
      if (group.current) group.current.visible &&= journey.chapter === FINALE || t > 0 || journey.local[FINALE - 1] > 0.9
      line.opacity = 0.35 * smooth(0.1, 0.3, t) * (1 - smooth(0.74, 0.86, t))
    },
    420,
  )
  return (
    <group ref={group} position={HALL_POSITION.finale}>
      <Planet
        id="earth"
        radius={13}
        spin={0.04}
        atmosphere="#4f9dff"
        sun={[26, 9, 2]}
        glow={() => 1 - 0.35 * smooth(0.75, 0.95, journey.local[FINALE])}
      />
      <group ref={orbit}>
        <mesh material={line} rotation-x={Math.PI / 2 - 0.146}>
          <torusGeometry args={[ORBIT, 0.025, 4, 240]} />
        </mesh>
        {EXHIBITIONS.map((x, i) => (
          <Emblem key={x.id} id={x.id} index={i} />
        ))}
      </group>
    </group>
  )
}

/**
 * Exhibition 03. Webb unfolds its gaze above the hall, Mars rises behind it, the rover stands
 * on Martian ground — and, across the rift of time, a first settlement switches on its lights.
 */
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AnimationMixer,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  LoopPingPong,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  type AnimationAction,
  type Group,
  type Mesh,
} from 'three'
import { Model } from '@/components/three/Model'
import { Planet } from '@/components/three/Planet'
import { HALL_POSITION } from '@/config/world'
import { useDisposable, useExhibit } from '@/hooks/three'
import { easeOutBack, lerp, rng, smooth } from '@/lib/math'

/** Height of the Martian ground, shared by the mesh and everything standing on it. */
export function marsHeight(x: number, z: number) {
  const r = Math.hypot(x, z)
  const dunes = Math.sin(x * 0.42 + z * 0.23) * 0.28 + Math.sin(z * 0.55 - x * 0.31 + 2) * 0.22 + Math.sin(x * 1.3 + z * 1.1) * 0.06
  const rim = Math.max(0, (r - 11) / 8)
  return dunes * smooth(3, 9, r) + rim * rim * (1.4 + Math.sin(Math.atan2(z, x) * 7) * 0.6)
}

function Terrain() {
  const geometry = useDisposable(() => {
    // a dense polar grid, so dunes and crater rim are actually modelled
    const rings = 46
    const seg = 120
    const pos: number[] = []
    const col: number[] = []
    const idx: number[] = []
    const a = new Color('#7a3218')
    const b = new Color('#b5623a')
    const c = new Color()
    const r = rng(88)
    for (let i = 0; i <= rings; i++) {
      const rad = (i / rings) * 18.8
      for (let j = 0; j <= seg; j++) {
        const th = (j / seg) * Math.PI * 2
        const x = Math.cos(th) * rad
        const z = Math.sin(th) * rad
        const y = marsHeight(x, z) - Math.pow(smooth(17.6, 18.8, rad), 2) * 2.6
        pos.push(x, y, z)
        c.lerpColors(a, b, smooth(-0.5, 0.7, y + (r() - 0.5) * 0.5))
        col.push(c.r, c.g, c.b)
        if (i < rings && j < seg) {
          const k = i * (seg + 1) + j
          idx.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1)
        }
      }
    }
    const geo = new BufferGeometry()
    geo.setIndex(idx)
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new Float32BufferAttribute(col, 3))
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }, [])
  const rocks = useRef<InstancedMesh>(null)
  const ROCKS = 150
  useLayoutEffect(() => {
    const r = rng(4)
    const d = new Object3D()
    for (let i = 0; i < ROCKS; i++) {
      const a = r() * Math.PI * 2
      const rad = 4.4 + Math.pow(r(), 0.7) * 13
      const size = 0.07 + Math.pow(r(), 4) * 0.75
      d.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad)
      d.position.y = marsHeight(d.position.x, d.position.z) + size * 0.15
      d.rotation.set(r() * 3, r() * 6, r() * 3)
      d.scale.set(size * (0.7 + r() * 0.6), size * (0.5 + r() * 0.4), size)
      d.updateMatrix()
      rocks.current?.setMatrixAt(i, d.matrix)
    }
    if (rocks.current) {
      rocks.current.instanceMatrix.needsUpdate = true
      rocks.current.computeBoundingSphere()
    }
  }, [])
  return (
    <group>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.96} metalness={0} envMapIntensity={0.25} />
      </mesh>
      <instancedMesh ref={rocks} args={[undefined, undefined, ROCKS]} castShadow receiveShadow>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#6b2f1b" roughness={0.95} flatShading envMapIntensity={0.2} />
      </instancedMesh>
    </group>
  )
}

const DOMES = [
  { p: [-4.6, -5.2], r: 2.5 },
  { p: [0.8, -7.4], r: 3.2 },
  { p: [6, -5.4], r: 2.2 },
  { p: [-8.4, -1.6], r: 1.6 },
  { p: [9, -1.4], r: 1.5 },
] as const
const TUNNELS = [
  [0, 1],
  [1, 2],
  [0, 3],
  [2, 4],
] as const

function Habitat({ progress }: { progress: () => number }) {
  const root = useRef<Group>(null)
  const beacons = useRef<(Mesh | null)[]>([])
  const glass = useDisposable(
    () =>
      new MeshPhysicalMaterial({
        color: '#bcd8ff',
        transparent: true,
        opacity: 0.2,
        roughness: 0.08,
        metalness: 0.1,
        clearcoat: 1,
        envMapIntensity: 1.8,
        depthWrite: false,
      }),
    [],
  )
  const frame = useDisposable(() => new MeshBasicMaterial({ color: '#cdbcff', wireframe: true, transparent: true, opacity: 0.16 }), [])
  const shell = useDisposable(() => new MeshStandardMaterial({ color: '#c9b7a6', roughness: 0.7, metalness: 0.15 }), [])
  const light = useDisposable(() => new MeshBasicMaterial({ color: new Color(2.2, 1.5, 0.85), toneMapped: false }), [])
  const plant = useDisposable(() => new MeshStandardMaterial({ color: '#3f9a52', emissive: '#1f7a3a', emissiveIntensity: 0.55, roughness: 0.8, flatShading: true }), [])
  const suit = useDisposable(() => new MeshStandardMaterial({ color: '#e6ecf5', roughness: 0.5 }), [])
  const visor = useDisposable(() => new MeshStandardMaterial({ color: '#2a1a08', metalness: 1, roughness: 0.15 }), [])

  useFrame(() => {
    const k = progress()
    const g = root.current
    if (!g) return
    g.visible = k > 0.005
    g.children.forEach((c, i) => {
      const grow = easeOutBack(smooth(i * 0.035, 0.45 + i * 0.035, k))
      c.scale.setScalar(Math.max(0.001, grow))
    })
    light.color.setRGB(2.2, 1.5, 0.85).multiplyScalar(0.15 + smooth(0.5, 1, k))
    plant.emissiveIntensity = 0.7 * smooth(0.6, 1, k)
  })

  const plants = useMemo(() => {
    const r = rng(12)
    return DOMES.slice(0, 3).map((d) =>
      Array.from({ length: 16 }, () => {
        const a = r() * Math.PI * 2
        const rad = Math.sqrt(r()) * d.r * 0.66
        return [Math.cos(a) * rad, Math.sin(a) * rad, 0.14 + r() * 0.26] as const
      }),
    )
  }, [])

  return (
    <group ref={root}>
      {DOMES.map(({ p, r }, i) => (
        <group key={i} position={[p[0], marsHeight(p[0], p[1]) - 0.1, p[1]]}>
          <mesh material={shell} castShadow receiveShadow position-y={0.2}>
            <cylinderGeometry args={[r * 1.04, r * 1.12, 0.5, 48]} />
          </mesh>
          <mesh position-y={0.46} rotation-x={Math.PI / 2} material={light}>
            <torusGeometry args={[r * 1.0, 0.035, 6, 72]} />
          </mesh>
          <mesh material={glass} position-y={0.45} renderOrder={2}>
            <sphereGeometry args={[r, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <mesh material={frame} position-y={0.45}>
            <icosahedronGeometry args={[r * 1.005, 3]} />
          </mesh>
          {i < 3 ? (
            plants[i].map(([x, z, s], k) => (
              <mesh key={k} material={plant} position={[x, 0.5 + s, z]}>
                <icosahedronGeometry args={[s * 1.4, 0]} />
              </mesh>
            ))
          ) : (
            <mesh material={light} position-y={0.75}>
              <boxGeometry args={[r * 0.6, 0.5, r * 0.6]} />
            </mesh>
          )}
        </group>
      ))}
      {TUNNELS.map(([a, b], i) => {
        const A = DOMES[a].p
        const B = DOMES[b].p
        const dx = B[0] - A[0]
        const dz = B[1] - A[1]
        return (
          <group key={`t${i}`} position={[(A[0] + B[0]) / 2, 0.45, (A[1] + B[1]) / 2]}>
            <group rotation-y={Math.atan2(dx, dz)}>
              <mesh rotation-x={Math.PI / 2} material={shell} castShadow>
                <cylinderGeometry args={[0.5, 0.5, Math.hypot(dx, dz), 20]} />
              </mesh>
            </group>
          </group>
        )
      })}
      {/* communications mast */}
      <group position={[-1.8, 0, -10.6]}>
        <mesh material={shell} position-y={3} castShadow>
          <cylinderGeometry args={[0.06, 0.16, 6, 10]} />
        </mesh>
        <mesh ref={(m) => void (beacons.current[0] = m)} material={light} position-y={6.1}>
          <sphereGeometry args={[0.13, 16, 12]} />
        </mesh>
      </group>
      {/* the first visitors */}
      {(
        [
          [2.6, 2.6, -2.4],
          [3.5, 2.9, -2.9],
          [-3.2, 0.4, 0.6],
        ] as const
      ).map(([x, z, r], i) => (
        <group key={`a${i}`} position={[x, marsHeight(x, z), z]} rotation-y={r}>
          <mesh material={suit} position-y={0.62} castShadow>
            <capsuleGeometry args={[0.16, 0.4, 6, 14]} />
          </mesh>
          <mesh material={suit} position-y={1.06} castShadow>
            <sphereGeometry args={[0.16, 20, 16]} />
          </mesh>
          <mesh material={visor} position={[0, 1.06, 0.07]}>
            <sphereGeometry args={[0.12, 18, 14]} />
          </mesh>
          <mesh material={suit} position={[0, 0.7, -0.17]} castShadow>
            <boxGeometry args={[0.26, 0.38, 0.14]} />
          </mesh>
          {[-0.09, 0.09].map((lx) => (
            <mesh key={lx} material={suit} position={[lx, 0.22, 0]} castShadow>
              <capsuleGeometry args={[0.075, 0.3, 4, 10]} />
            </mesh>
          ))}
          {[-0.23, 0.23].map((ax) => (
            <mesh key={ax} material={suit} position={[ax, 0.62, 0.02]} rotation-z={ax * 1.2} castShadow>
              <capsuleGeometry args={[0.06, 0.34, 4, 10]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

export function SpaceScene() {
  const jwst = useRef<Group>(null)
  const jwstSpin = useRef<Group>(null)
  const mars = useRef<Group>(null)
  const ground = useRef<Group>(null)
  const rover = useRef<Group>(null)
  const sun = useRef<Mesh>(null)
  const anim = useRef<{ mixer: AnimationMixer; actions: AnimationAction[] }>(null)
  const habitat = useRef(0)

  const prepareTelescope = (root: Group) =>
    root.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const m = mesh.material as MeshStandardMaterial
      // the mirrors are gold-coated beryllium; the file stores them as matte plastic
      if (/TopReflector|gold/i.test(m.name)) {
        m.color.setRGB(1, 0.62, 0.16)
        m.metalness = 0.9
        m.roughness = 0.24
        m.envMapIntensity = 2.6
        // starlight gathered by the mirror, so it stays gold from every angle
        m.emissive.setRGB(0.3, 0.15, 0.025)
      } else if (/FoilLayer[1-4]/.test(m.name)) {
        // raw white foil burns out under the unfiltered sun of this hall
        m.color.setRGB(0.22, 0.2, 0.27)
        m.roughness = 0.5
      } else if (/Foil|silver/i.test(m.name)) {
        m.metalness = 0.55
        m.roughness = 0.4
      }
      m.needsUpdate = true
    })

  const prepareRover: NonNullable<Parameters<typeof Model>[0]['onModel']> = (root, clips) => {
    const mixer = new AnimationMixer(root)
    const actions = clips.map((c) => {
      const a = mixer.clipAction(c)
      a.setLoop(LoopPingPong, Infinity)
      a.timeScale = 0.35
      a.play()
      return a
    })
    anim.current = { mixer, actions }
  }

  const group = useExhibit('space', ({ t, time, dt, active }) => {
    const reveal = smooth(0.02, 0.14, t)
    const descend = smooth(0.31, 0.42, t)
    const future = smooth(0.49, 0.66, t)

    if (jwst.current) {
      jwst.current.position.set(lerp(0, -9, descend), lerp(11.4, 17, descend), lerp(0, -14, descend))
      jwst.current.scale.setScalar(0.5 + 0.5 * reveal)
    }
    if (jwstSpin.current) {
      // three-quarter view with the gold primary mirror towards the visitor
      jwstSpin.current.rotation.y = -0.4 + Math.sin(time * 0.12) * 0.3
      jwstSpin.current.rotation.x = 0.2 + Math.sin(time * 0.21) * 0.06
      jwstSpin.current.position.y = Math.sin(time * 0.35) * 0.25
    }
    if (mars.current) {
      // rises from beyond the horizon as the eye leaves the telescope
      mars.current.position.set(lerp(38, 22, descend), lerp(-8, 17, smooth(0.2, 0.42, t)) - future * 60, -62 - future * 10)
      mars.current.visible = future < 0.98 && t > 0.15
    }
    if (ground.current) {
      const g = smooth(0.1, 0.34, t)
      ground.current.position.y = -6 * (1 - g)
      ground.current.visible = g > 0.01
    }
    if (rover.current) {
      rover.current.position.x = lerp(-2.6, 0.4, smooth(0.3, 0.47, t)) + future * 0.6
      rover.current.position.z = lerp(0.4, 1.4, smooth(0.3, 0.47, t))
    }
    anim.current?.mixer.update(dt * smooth(0.28, 0.34, t))
    if (sun.current) {
      sun.current.position.set(-30, lerp(30, 9, future), -90)
      sun.current.visible = active && t > 0.02
    }
    habitat.current = smooth(0.52, 0.76, t)
  })

  return (
    <group ref={group} position={HALL_POSITION.space}>
      <group ref={jwst}>
        <group ref={jwstSpin}>
          <Model id="jwst" onModel={prepareTelescope} />
        </group>
      </group>
      <group ref={mars}>
        <Planet id="mars" radius={17} spin={0.02} tilt={0.44} atmosphere="#e08a5a" />
      </group>
      <mesh ref={sun}>
        <sphereGeometry args={[1.5, 24, 16]} />
        <meshBasicMaterial color={[6, 5, 4]} toneMapped={false} fog={false} />
      </mesh>
      <group ref={ground} position-y={0.05}>
        <Terrain />
        <group ref={rover}>
          <Model id="rover" rotation-y={0.7} onModel={prepareRover} />
        </group>
        <Habitat progress={() => habitat.current} />
      </group>
    </group>
  )
}


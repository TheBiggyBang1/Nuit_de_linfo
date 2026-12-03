/** Persistent architecture: the dial gate, the promenade, and the six open halls. */
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
  type Group,
  type Mesh,
} from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { EXHIBITIONS } from '@/config/chapters'
import { GATE_POSITION, HALL_POSITION, THEMES, type ChapterId } from '@/config/world'
import { useDisposable, useQuality } from '@/hooks/three'
import { mood } from '@/lib/theme'
import { smooth } from '@/lib/math'
import { journey } from '@/state/journey'

const HALL_RADIUS = 21
/** Wall height per hall: space stays open to the sky, environment has none. */
const FIN_HEIGHT: Partial<Record<ChapterId, number>> = { ai: 17, medicine: 17, space: 1.1, energy: 12, body: 17, environment: 1 }

/** Halls with their own ground: the stone disc sits below it. */
const SUNKEN: Partial<Record<ChapterId, number>> = { space: -1.5, environment: -3 }

const m4 = new Matrix4()
const q = new Quaternion()
const e = new Euler()
const v = new Vector3()
const s = new Vector3()

interface Instances {
  matrices: Matrix4[]
  colors?: Color[]
}

function Instanced({ data, geometry, material, shadow = false }: { data: Instances; geometry: BoxGeometry | TorusGeometry | CylinderGeometry | RingGeometry | CircleGeometry; material: MeshStandardMaterial | MeshBasicMaterial; shadow?: boolean }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    data.matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    data.colors?.forEach((c, i) => mesh.setColorAt(i, c))
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [data])
  return <instancedMesh ref={ref} args={[geometry, material, data.matrices.length]} castShadow={shadow} receiveShadow={shadow} />
}

const hallStops = EXHIBITIONS.map((x) => ({ id: x.id, pos: HALL_POSITION[x.id], accent: new Color(THEMES[x.id].accent) }))
const corridorStops = [{ id: 'prologue' as ChapterId, pos: new Vector3(GATE_POSITION.x, 0, GATE_POSITION.z), accent: new Color(THEMES.prologue.accent) }, ...hallStops]

function buildArchitecture() {
  const floors: Instances = { matrices: [] }
  const edges: Instances = { matrices: [], colors: [] }
  const ribs: Instances = { matrices: [] }
  const ribLights: Instances = { matrices: [], colors: [] }
  const fins: Instances = { matrices: [] }
  const finLights: Instances = { matrices: [], colors: [] }
  const discs: Instances = { matrices: [] }
  const rings: Instances = { matrices: [], colors: [] }
  const halos: Instances = { matrices: [], colors: [] }

  // ── promenade ──
  for (let i = 0; i < corridorStops.length - 1; i++) {
    const a = corridorStops[i]
    const b = corridorStops[i + 1]
    const dir = new Vector3().subVectors(b.pos, a.pos)
    const length = dir.length()
    dir.normalize()
    const yaw = Math.atan2(dir.x, dir.z)
    q.setFromEuler(e.set(0, yaw, 0))
    const from = i === 0 ? -14 : HALL_RADIUS - 1.5
    const to = length - HALL_RADIUS + 1.5
    const mid = (from + to) / 2
    const span = to - from
    v.copy(a.pos).addScaledVector(dir, mid)
    floors.matrices.push(new Matrix4().compose(v.clone().setY(-0.2), q, s.set(7.4, 0.4, span)))
    for (const side of [-1, 1]) {
      const p = v.clone().add(new Vector3(side * 3.72, 0.03, 0).applyQuaternion(q))
      edges.matrices.push(new Matrix4().compose(p, q, s.set(0.05, 0.04, span)))
      edges.colors!.push(a.accent.clone().lerp(b.accent, 0.5).multiplyScalar(1.4))
    }
    const count = Math.round(span / 7.5)
    // the last arch is left out, so no hall is framed by a rib against the lens
    for (let r = 0; r < count - 1; r++) {
      const k = (r + 0.5) / count
      const p = v.copy(a.pos).addScaledVector(dir, from + span * k)
      ribs.matrices.push(new Matrix4().compose(p, q, s.set(1, 1.42, 1)))
      ribLights.matrices.push(new Matrix4().compose(p, q, s.set(0.975, 1.4, 1)))
      ribLights.colors!.push(a.accent.clone().lerp(b.accent, k).multiplyScalar(1.15))
    }
  }

  // ── halls ──
  for (const { id, pos, accent } of hallStops) {
    q.identity()
    const flat = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0))
    discs.matrices.push(new Matrix4().compose(v.copy(pos).setY((SUNKEN[id] ?? 0) - 0.3), q, s.set(1, 1, 1)))
    for (const [r, b] of id === 'environment' ? [] : [[20.6, 1.1], [14.2, 0.35], [8.05, 1.3]]) {
      rings.matrices.push(new Matrix4().compose(v.copy(pos).setY((SUNKEN[id] ?? 0) + 0.02), flat, s.set(r, r, 1)))
      rings.colors!.push(accent.clone().multiplyScalar(b))
    }
    const h = FIN_HEIGHT[id] ?? 14
    for (let i = 0; i < (id === 'environment' ? 0 : 28); i++) {
      const a = (i / 28) * Math.PI * 2 + Math.PI / 28
      // keep the entrance and the exit open
      if (Math.abs(Math.sin(a)) > 0.9) continue
      const p = v.set(pos.x + Math.cos(a) * 20.2, h / 2, pos.z + Math.sin(a) * 20.2)
      q.setFromEuler(e.set(0, -a, 0))
      const lean = h * (0.82 + 0.18 * Math.cos(a * 2))
      fins.matrices.push(new Matrix4().compose(p.clone().setY(lean / 2), q, s.set(0.5, lean, 2.6)))
      const inner = new Vector3(pos.x + Math.cos(a) * 19.92, lean * 0.5, pos.z + Math.sin(a) * 19.92)
      finLights.matrices.push(new Matrix4().compose(inner, q, s.set(0.03, lean * 0.94, 0.05)))
      finLights.colors!.push(accent.clone().multiplyScalar(0.8))
    }
    if (h > 5) {
      const ring = new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0))
      for (const [r, y, b] of [[11.5, 16.5, 1.2], [8.4, 18, 0.6]]) {
        halos.matrices.push(new Matrix4().compose(new Vector3(pos.x, y, pos.z), ring, new Vector3(r, r, 1)))
        halos.colors!.push(accent.clone().multiplyScalar(b))
      }
    }
  }
  return { floors, edges, ribs, ribLights, fins, finLights, discs, rings, halos }
}

/** Adds a soft reflection on top of the stone: light only, so it can never darken the hall. */
const MIRROR_SHADER = {
  name: 'ChronosMirror',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld; varying vec2 vPlane;
    void main(){ vUv = textureMatrix * vec4(position, 1.); vPlane = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vWorld; varying vec2 vPlane;
    void main(){
      vec2 uv = vUv.xy / vUv.w;
      float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
      vec3 sum = vec3(0.);
      for (int i = 0; i < 8; i++) {
        float r = sqrt((float(i) + .5) / 8.);
        vec2 o = vec2(cos(turn + float(i) * 2.39996), sin(turn + float(i) * 2.39996)) * r * vec2(.006, .012);
        vec3 c = texture2D(tDiffuse, uv + o).rgb;
        // reject NaN and cap highlights
        sum += clamp(mix(vec3(0.), c, vec3(equal(c, c))), 0., 3.);
      }
      vec3 eye = normalize(cameraPosition - vWorld);
      float fresnel = .14 + .5 * pow(1. - clamp(eye.y, 0., 1.), 4.);
      float edge = 1. - smoothstep(.82, 1., length(vPlane) / ${(HALL_RADIUS - 0.5).toFixed(1)});
      gl_FragColor = vec4(sum / 8. * fresnel * edge * color, 1.);
    }`,
}

/** Polished floor that follows the active hall; a true mirror pass on the high tier only. */
function MirrorFloor() {
  const mirror = useDisposable(() => {
    const m = new Reflector(new CircleGeometry(HALL_RADIUS - 0.5, 72), { textureWidth: 768, textureHeight: 432, multisample: 0, shader: MIRROR_SHADER })
    const material = m.material as ShaderMaterial
    material.blending = AdditiveBlending
    material.transparent = true
    material.depthWrite = false
    m.rotation.x = -Math.PI / 2
    m.renderOrder = -1
    return m
  }, [])
  useFrame(() => {
    const open = journey.chapter >= 1 && journey.chapter <= 6
    const id = open ? EXHIBITIONS[journey.chapter - 1].id : 'ai'
    // the terrain of these halls covers the floor, so skip the extra pass
    mirror.visible = open && id !== 'space' && id !== 'environment'
    mirror.position.copy(HALL_POSITION[id]).setY(0.015)
  })
  return <primitive object={mirror} />
}

/** Volumetric-looking pool of light over each dais. */
function LightCones() {
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uColor: { value: new Color() }, uAlpha: { value: 1 } },
        vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
          void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
          void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.6); gl_FragColor = vec4(uColor, f * smoothstep(0., 1., vUv.y) * .085 * uAlpha); }`,
      }),
    [],
  )
  const ref = useRef<Mesh>(null)
  useFrame(() => {
    if (!ref.current) return
    const open = journey.chapter >= 1 && journey.chapter <= 6
    ref.current.visible = open
    if (!open) return
    const id = EXHIBITIONS[journey.chapter - 1].id
    ref.current.position.copy(HALL_POSITION[id]).setY(9)
    material.uniforms.uColor.value.copy(mood.accent)
    const covered = id === 'space' || id === 'environment' ? 0.25 : 1
    material.uniforms.uAlpha.value = covered * smooth(0.02, 0.14, journey.t) * (1 - smooth(0.96, 1, journey.t))
  })
  return (
    <mesh ref={ref} material={material}>
      <cylinderGeometry args={[2.4, 8, 18, 48, 1, true]} />
    </mesh>
  )
}

/** The Chronos dial: forty ticks for forty years, opened by walking through it. */
function Gate() {
  const outer = useRef<Group>(null)
  const inner = useRef<Group>(null)
  const ticks = useMemo<Instances>(() => {
    const matrices: Matrix4[] = []
    const colors: Color[] = []
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI * 1.25 - (i / 40) * Math.PI * 1.5
      const decade = i % 10 === 0
      const len = decade ? 1.5 : i % 5 === 0 ? 1 : 0.55
      v.set(Math.cos(a) * (9.6 - len / 2), Math.sin(a) * (9.6 - len / 2), 0)
      q.setFromEuler(e.set(0, 0, a))
      matrices.push(m4.clone().compose(v, q, s.set(len, decade ? 0.09 : 0.045, 0.05)))
      colors.push(new Color(i <= 20 ? '#dfe9ff' : '#7fd0ff').multiplyScalar(decade ? 2 : 1))
    }
    return { matrices, colors }
  }, [])
  const box = useDisposable(() => new BoxGeometry(1, 1, 1), [])
  const glow = useDisposable(() => new MeshBasicMaterial({ toneMapped: false }), [])
  useFrame(() => {
    if (outer.current) outer.current.rotation.z = journey.time * 0.03
    if (inner.current) inner.current.rotation.z = -journey.time * 0.06
  })
  return (
    <group position={[GATE_POSITION.x, 8.4, GATE_POSITION.z]}>
      <Instanced data={ticks} geometry={box} material={glow} />
      <mesh>
        <torusGeometry args={[10.4, 0.34, 12, 140]} />
        <meshStandardMaterial color="#0d1424" metalness={0.9} roughness={0.3} />
      </mesh>
      <mesh>
        <torusGeometry args={[9.95, 0.028, 6, 140]} />
        <meshBasicMaterial color={[1.1, 1.6, 2.4]} toneMapped={false} />
      </mesh>
      <group ref={outer}>
        {[0, 2.1, 4.2].map((r) => (
          <mesh key={r} rotation-z={r}>
            <torusGeometry args={[11.6, 0.05, 6, 80, 1.5]} />
            <meshBasicMaterial color={[0.45, 0.7, 1.2]} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <group ref={inner}>
        {[0, 1.7, 3.6, 5].map((r, i) => (
          <mesh key={r} rotation-z={r}>
            <torusGeometry args={[7.7 - i * 0.24, 0.02, 6, 80, 0.9 + i * 0.3]} />
            <meshBasicMaterial color={[0.7, 0.8, 1.4]} toneMapped={false} />
          </mesh>
        ))}
      </group>
      {[-1, 1].map((x) => (
        <mesh key={x} position={[x * 10.4, -4.2, 0]}>
          <boxGeometry args={[0.9, 8.6, 0.9]} />
          <meshStandardMaterial color="#0b1120" metalness={0.85} roughness={0.35} />
        </mesh>
      ))}
    </group>
  )
}

export function Museum() {
  const { reflector } = useQuality()
  const data = useMemo(buildArchitecture, [])
  const box = useDisposable(() => new BoxGeometry(1, 1, 1), [])
  const rib = useDisposable(() => new TorusGeometry(5.6, 0.17, 6, 40, Math.PI), [])
  const ribLight = useDisposable(() => new TorusGeometry(5.6, 0.022, 4, 40, Math.PI), [])
  const disc = useDisposable(() => new CylinderGeometry(HALL_RADIUS, HALL_RADIUS - 2, 0.6, 72), [])
  const ring = useDisposable(() => new RingGeometry(0.9955, 1, 160), [])
  const halo = useDisposable(() => new TorusGeometry(1, 0.0045, 4, 140), [])
  const stone = useDisposable(() => new MeshStandardMaterial({ color: '#0a0f1b', metalness: 0.6, roughness: 0.46 }), [])
  const metal = useDisposable(() => new MeshStandardMaterial({ color: '#0c1220', metalness: 0.8, roughness: 0.42 }), [])
  const glow = useDisposable(() => new MeshBasicMaterial({ toneMapped: false }), [])
  const group = useRef<Group>(null)
  useFrame(() => {
    if (group.current) group.current.visible = journey.opening > 0.05 && journey.p > 0.004
  })
  return (
    <group ref={group}>
      <Instanced data={data.floors} geometry={box} material={stone} shadow />
      <Instanced data={data.edges} geometry={box} material={glow} />
      <Instanced data={data.ribs} geometry={rib} material={metal} />
      <Instanced data={data.ribLights} geometry={ribLight} material={glow} />
      <Instanced data={data.fins} geometry={box} material={metal} shadow />
      <Instanced data={data.finLights} geometry={box} material={glow} />
      <Instanced data={data.discs} geometry={disc} material={stone} shadow />
      <Instanced data={data.rings} geometry={ring} material={glow} />
      <Instanced data={data.halos} geometry={halo} material={glow} />
      <Gate />
      <LightCones />
      {reflector && <MirrorFloor />}
    </group>
  )
}

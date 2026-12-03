/**
 * Exhibition 05. A figure of light twenty-four metres tall stands in black water; impulses leave
 * its brain and reach a cursor. After the turn, two hands meet over the water: one of light, one
 * of metal. The spark between them is touch, travelling back.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import { useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Matrix4,
  Color,
  Euler,
  Mesh as ThreeMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  TubeGeometry,
  Vector3,
  type Group,
  type Mesh,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { HALL_POSITION } from '@/config/world'
import { useDisposable, useExhibit, useQuality } from '@/hooks/three'
import { NOISE, SPRITE_FRAGMENT } from '@/lib/glsl'
import { Flare } from '@/components/three/Flare'
import { Visitor } from '@/components/three/Visitor'
import { ripples } from '@/components/three/Water'
import { AIR, AIR_GLSL } from '@/lib/air'
import { humanGeometry, NERVES } from '@/lib/human'
import { lerp, rng, smooth } from '@/lib/math'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'

const SCALE = 13.6
const MEET_Y = 8.6

// ── hologram ──────────────────────────────────────────────────────────────────
export function Hologram({ alpha, scan }: { alpha: () => number; scan?: () => number }) {
  const geometry = useMemo(() => humanGeometry(), [])
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uAlpha: { value: 0 }, uScan: { value: -1 }, uA: { value: new Color('#3af0ff') }, uB: { value: new Color('#ff5fd2') } }),
    [],
  )
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
          void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uAlpha, uScan; uniform vec3 uA, uB; varying vec3 vN; varying vec3 vV; varying vec3 vP;
          void main(){
            float f = pow(max(1. - abs(dot(normalize(vN), vV)), 0.), 2.);
            float lines = .72 + .28 * sin(vP.y * 420. - uTime * 2.);
            float sweep = smoothstep(.06, 0., abs(vP.y - uScan));
            float appear = smoothstep(0., .08, uAlpha * 2. - vP.y / 1.8);
            vec3 c = mix(uA, uB, smoothstep(.1, 1.7, vP.y) * .45);
            gl_FragColor = vec4(c * ((f * 1.15 + .055) * lines + sweep * .7), 1.) * appear * min(uAlpha * 1.4, 1.);
          }`,
      }),
    [uniforms],
  )
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
    uniforms.uAlpha.value = alpha()
    uniforms.uScan.value = scan?.() ?? -1
  })
  return <mesh geometry={geometry} material={material} dispose={null} renderOrder={2} />
}

// ── nervous system ────────────────────────────────────────────────────────────
const NERVE_FRAGMENT = /* glsl */ `
uniform float uTime, uOut, uBack; varying vec2 vUv;
void main(){
  float out1 = smoothstep(.16, 0., fract(uTime * .55 - vUv.x));
  float out2 = smoothstep(.07, 0., fract(uTime * .55 - vUv.x + .47));
  float back = smoothstep(.14, 0., fract(vUv.x + uTime * .45));
  vec3 c = vec3(.1, .55, .7) * .55 + vec3(.5, 1.7, 2.) * (out1 + out2 * .7) * uOut + vec3(2., .45, 1.5) * back * uBack;
  float a = (.3 + (out1 + out2) * uOut + back * uBack);
  gl_FragColor = vec4(c, a * max(uOut, .25));
}`
const UV_VERTEX = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`

type Signal = { uTime: { value: number }; uOut: { value: number }; uBack: { value: number } }

function useNerveMaterial(uniforms: Signal) {
  return useDisposable(
    () => new ShaderMaterial({ uniforms, vertexShader: UV_VERTEX, fragmentShader: NERVE_FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false }),
    [uniforms],
  )
}

function Nerves({ uniforms }: { uniforms: Signal }) {
  const material = useNerveMaterial(uniforms)
  const tubes = useMemo(() => {
    const { spine, left, legL, legR, ribsL, ribsR } = NERVES
    const right = new CatmullRomCurve3(left.points.map((p) => new Vector3(-p.x, p.y, p.z)), false, 'centripetal')
    return [spine, left, right, legL, legR, ...ribsL, ...ribsR].map((c, i) => new TubeGeometry(c, 60, i === 0 ? 0.0055 : i < 5 ? 0.0038 : 0.002, 6))
  }, [])
  return (
    <>
      {tubes.map((g, i) => (
        <mesh key={i} geometry={g} material={material} renderOrder={3} />
      ))}
    </>
  )
}

function Brain({ fire }: { fire: () => number }) {
  const { particles } = useQuality()
  const dpr = useThree((s) => s.viewport.dpr)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uFire: { value: 0 }, uDpr: { value: 1 } }), [])
  const geometry = useDisposable(() => {
    const n = Math.round(900 * Math.max(0.5, particles))
    const r = rng(31)
    const pos = new Float32Array(n * 3)
    const seed = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.5) / n) * 2
      const a = i * 2.39996
      const rad = Math.sqrt(1 - y * y)
      const k = 0.8 + r() * 0.2 + 0.06 * Math.sin(a * 3 + y * 9)
      const x = Math.cos(a) * rad
      pos.set([x * 0.062 * k + Math.sign(x) * 0.004, 1.675 + y * 0.062 * k, Math.sin(a) * rad * 0.078 * k], i * 3)
      seed[i] = r()
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 1))
    return g
  }, [particles])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: /* glsl */ `
          attribute float aSeed; uniform float uTime, uFire, uDpr; varying vec3 vColor; varying float vAlpha;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
            float w = pow(max(.5 + .5 * sin(uTime * 2.4 + position.z * 60. + aSeed * 5.), 0.), 5.);
            vColor = mix(vec3(.3, .9, 1.1), vec3(1.4, .5, 1.1), step(.7, aSeed)) * (.5 + w * 1.5);
            vAlpha = uFire * (.35 + w * .65);
            gl_PointSize = (.8 + w) * 190. / -mv.z * uDpr;
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [uniforms],
  )
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
    uniforms.uFire.value = fire()
    uniforms.uDpr.value = dpr
  })
  return <points geometry={geometry} material={material} renderOrder={4} />
}

// ── robotic forearm and hand ──────────────────────────────────────────────────
/** The index reaches; the others follow. */
const CURL = [0.35, 0.95, 1.2, 1.35]
const FINGERS = [
  { x: -0.21, y: 0.62, len: [0.3, 0.2, 0.16], spread: 0.1 },
  { x: -0.07, y: 0.66, len: [0.34, 0.23, 0.17], spread: 0.03 },
  { x: 0.07, y: 0.65, len: [0.32, 0.21, 0.16], spread: -0.04 },
  { x: 0.2, y: 0.58, len: [0.25, 0.17, 0.14], spread: -0.12 },
] as const

function Finger({ len, joints, mats, r = 0.058 }: { len: readonly number[]; joints: (i: number, g: Group | null) => void; mats: { shell: MeshStandardMaterial; joint: MeshStandardMaterial; glow: MeshBasicMaterial }; r?: number }) {
  const build = (i: number): React.ReactNode =>
    i >= len.length ? null : (
      <group ref={(g) => joints(i, g)} position-y={i === 0 ? 0 : len[i - 1]}>
        <mesh material={mats.joint} rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[r * 0.95, r * 0.95, r * 2.1, 18]} />
        </mesh>
        <mesh material={mats.glow} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[r * 0.42, r * 0.42, r * 2.2, 14]} />
        </mesh>
        <mesh material={mats.shell} position-y={len[i] / 2} castShadow>
          <capsuleGeometry args={[r * (0.92 - i * 0.12), Math.max(0.02, len[i] - r * 1.6), 6, 16]} />
        </mesh>
        {build(i + 1)}
      </group>
    )
  return <>{build(0)}</>
}

function RoboticArm({ progress, grip, uniforms }: { progress: () => number; grip: () => number; uniforms: Signal }) {
  const root = useRef<Group>(null)
  const hand = useRef<Group>(null)
  const joints = useRef<Record<string, Group | null>>({})
  const shell = useDisposable(() => new MeshStandardMaterial({ color: '#6d7486', metalness: 0.85, roughness: 0.3, envMapIntensity: 0.8 }), [])
  const joint = useDisposable(() => new MeshStandardMaterial({ color: '#14161d', metalness: 0.95, roughness: 0.3, envMapIntensity: 0.7 }), [])
  const glow = useDisposable(() => new MeshBasicMaterial({ color: new Color(0.4, 2.2, 2.6), toneMapped: false }), [])
  const palm = useDisposable(() => new RoundedBoxGeometry(0.56, 0.66, 0.2, 5, 0.085), [])
  const nerve = useNerveMaterial(uniforms)
  const tendons = useMemo(
    () =>
      FINGERS.map((f) => new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(f.x * 0.2, 0.5, 0.13), new Vector3(f.x * 0.5, 1.1, 0.1), new Vector3(f.x, 1.5 + f.y * 0.5, 0.11)]), 40, 0.013, 6)),
    [],
  )

  useFrame(({ clock }) => {
    const g = root.current
    if (!g) return
    const k = progress()
    g.visible = k > 0.005
    // arrives from the dark, and stops a breath away
    g.position.set(lerp(26, 9.3, k), MEET_Y + 0.25 + Math.sin(clock.elapsedTime * 0.5) * 0.1, 0)
    const t = clock.elapsedTime
    const curl = grip()
    FINGERS.forEach((_, f) => {
      for (let i = 0; i < 3; i++) {
        const j = joints.current[`${f}-${i}`]
        if (j) j.rotation.x = 0.06 + curl * CURL[f] * (i === 0 ? 0.7 : 1) + Math.sin(t * 0.9 + f * 0.7) * 0.04
      }
    })
    for (let i = 0; i < 3; i++) {
      const j = joints.current[`t-${i}`]
      if (j) j.rotation.x = 0.08 + curl * 0.55
    }
    if (hand.current) {
      hand.current.rotation.y = Math.sin(t * 0.5) * 0.14
      hand.current.rotation.z = Math.sin(t * 0.37) * 0.06
    }
  })

  const mats = { shell, joint, glow }
  return (
    <group ref={root} rotation={[0.55, 0.12, Math.PI / 2]} scale={3.7}>
      <mesh material={shell} position-y={-3.7} castShadow>
        <cylinderGeometry args={[0.25, 0.55, 7, 40]} />
      </mesh>
      {[-0.5, -1.5, -2.5].map((y) => (
        <mesh key={y} material={joint} position-y={y}>
          <cylinderGeometry args={[0.285 - (y + 0.5) * 0.045, 0.295 - (y + 0.5) * 0.045, 0.1, 40]} />
        </mesh>
      ))}
      <mesh material={glow} position-y={-1} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.31, 0.01, 8, 48]} />
      </mesh>
      <group>
        <mesh material={joint} castShadow>
          <cylinderGeometry args={[0.27, 0.24, 0.32, 32]} />
        </mesh>
        <mesh material={glow} position-y={0.13} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.27, 0.016, 8, 48]} />
        </mesh>
      </group>
      <group>
        <mesh material={shell} position-y={0.62} castShadow>
          <cylinderGeometry args={[0.15, 0.23, 0.95, 32]} />
        </mesh>
        {[0, 2.09, 4.18].map((a) => (
          <group key={a} rotation-y={a}>
            <mesh material={joint} position={[0.23, 0.6, 0]} rotation-z={0.07} castShadow>
              <cylinderGeometry args={[0.035, 0.035, 0.9, 14]} />
            </mesh>
            <mesh material={glow} position={[0.205, 0.62, 0.0]} scale={[0.25, 1, 1]}>
              <boxGeometry args={[0.03, 0.4, 0.03]} />
            </mesh>
          </group>
        ))}
      </group>
      <group position-y={1.16}>
        <mesh material={joint} castShadow>
          <sphereGeometry args={[0.16, 28, 20]} />
        </mesh>
        <mesh material={glow} rotation-x={Math.PI / 2} position-y={0.02}>
          <torusGeometry args={[0.165, 0.012, 8, 40]} />
        </mesh>
      </group>
      <group ref={hand} position-y={1.24}>
        <mesh geometry={palm} material={shell} position-y={0.36} castShadow />
        <mesh material={glow} position={[0, 0.38, 0.105]}>
          <ringGeometry args={[0.1, 0.12, 40]} />
        </mesh>
        {FINGERS.map((f, i) => (
          <group key={i} position={[f.x, f.y + 0.06, 0]} rotation-z={f.spread}>
            <Finger len={f.len} mats={mats} joints={(k, g) => void (joints.current[`${i}-${k}`] = g)} />
          </group>
        ))}
        <group position={[-0.27, 0.16, 0.04]} rotation={[0.2, -0.5, 0.85]}>
          <Finger len={[0.26, 0.2, 0.15]} mats={mats} r={0.066} joints={(k, g) => void (joints.current[`t-${k}`] = g)} />
        </group>
      </group>
      <group>
        {tendons.map((g, i) => (
          <mesh key={i} geometry={g} material={nerve} renderOrder={4} />
        ))}
      </group>
    </group>
  )
}

/** The first proof: thought moving a cursor. */
function CursorScreen({ alpha }: { alpha: () => number }) {
  const root = useRef<Group>(null)
  const dot = useRef<Mesh>(null)
  const line = useDisposable(() => new MeshBasicMaterial({ color: new Color(0.5, 1.7, 2), transparent: true, toneMapped: false }), [])
  const hot = useDisposable(() => new MeshBasicMaterial({ color: new Color(2.4, 0.7, 1.8), transparent: true, toneMapped: false }), [])
  useFrame(({ clock }) => {
    const a = alpha()
    if (!root.current || !dot.current) return
    root.current.visible = a > 0.01
    line.opacity = a * 0.8
    hot.opacity = a
    const t = clock.elapsedTime * 0.7
    dot.current.position.set(Math.sin(t) * 0.8, Math.sin(t * 1.7 + 0.6) * 0.42, 0.02)
  })
  return (
    <group ref={root} position={[6.4, 20.4, 3]} rotation-y={-0.4} scale={1.7}>
      {[
        [0, 0.75, 2.3, 0.012],
        [0, -0.75, 2.3, 0.012],
        [-1.15, 0, 0.012, 1.5],
        [1.15, 0, 0.012, 1.5],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} material={line} position={[x, y, 0]}>
          <planeGeometry args={[w, h]} />
        </mesh>
      ))}
      {[[-0.8, 0.35], [0.75, 0.4], [0.55, -0.42], [-0.65, -0.35]].map(([x, y], i) => (
        <mesh key={i} material={line} position={[x, y, 0]}>
          <ringGeometry args={[0.1, 0.115, 32]} />
        </mesh>
      ))}
      <mesh ref={dot} material={hot}>
        <circleGeometry args={[0.065, 24]} />
      </mesh>
    </group>
  )
}

// ── figures of light ──────────────────────────────────────────────────────────
const LIGHT_VERTEX = /* glsl */ `
${NOISE}${AIR_GLSL}
attribute vec3 aNormal; attribute vec2 aSeed;
uniform float uTime, uAlpha, uPulse, uBack, uDpr, uSize; uniform vec3 uA, uB; varying vec3 vColor; varying float vAlpha;
void main(){
  float axis = AXIS;
  // gathers from drifting dust, sweeping along the body
  float k = smoothstep(0., .34, uAlpha * 1.4 - axis - aSeed.x * .12);
  vec3 off = (vec3(vnoise(position * 9. + aSeed.x * 40.), vnoise(position * 9. + 7.), vnoise(position * 9. + 19.)) - .5);
  vec3 p = position + off * (1. - k) * 1.3 + aNormal * (vnoise(position * 14. + uTime * .25) - .5) * .012 * (1. + aSeed.y * 3.);
  vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
  vec3 n = normalize(normalMatrix * aNormal); vec3 v = normalize(-mv.xyz);
  float rim = pow(1. - abs(dot(n, v)), 1.8);
  float side = smoothstep(-.2, .9, n.x);
  float out1 = smoothstep(.12, 0., abs(fract(axis * .9 - uTime * .16) - .5)) ;
  float back = smoothstep(.1, 0., abs(fract(axis * .9 + uTime * .2) - .5));
  float vein = smoothstep(.56, .74, vnoise(position * 11. + vec3(0., uTime * .12, 0.)));
  vec3 c = mix(uA, uB, side);
  vColor = c * (.1 + rim * 1.25) + mix(uA, vec3(1.), .4) * vein * out1 * uPulse * 1.6 + uB * vein * back * uBack * 2.2;
  vAlpha = k * (.34 + aSeed.y * .66) * airFade(mv.xyz);
  gl_PointSize = (.55 + aSeed.y * .9 + vein * out1 * uPulse * .6) * uSize / -mv.z * uDpr;
  vAlpha *= min(1., gl_PointSize / (1.1 * uDpr)); gl_PointSize = max(gl_PointSize, 1.1 * uDpr);
}`

function LightFigure({ geometry, axis, size, alpha, pulse, back }: { geometry: BufferGeometry; axis: string; size: number; alpha: () => number; pulse: () => number; back: () => number }) {
  const dpr = useThree((s) => s.viewport.dpr)
  const uniforms = useMemo(
    () => ({ ...AIR, uTime: { value: 0 }, uAlpha: { value: 0 }, uPulse: { value: 0 }, uBack: { value: 0 }, uDpr: { value: 1 }, uSize: { value: size }, uA: { value: new Color('#39dcff') }, uB: { value: new Color('#ff4fc4') } }),
    [size],
  )
  const material = useDisposable(
    () =>
      new ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, vertexShader: LIGHT_VERTEX.replace('AXIS', axis), fragmentShader: SPRITE_FRAGMENT }),
    [uniforms, axis],
  )
  useFrame(() => {
    uniforms.uTime.value = journey.time
    uniforms.uAlpha.value = alpha()
    uniforms.uPulse.value = pulse()
    uniforms.uBack.value = back()
    uniforms.uDpr.value = dpr
  })
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={3} />
}

function cloudOf(n: number, seed: number, sample: (i: number, r: () => number, p: Vector3, normal: Vector3) => void) {
  const r = rng(seed)
  const pos = new Float32Array(n * 3)
  const nor = new Float32Array(n * 3)
  const sd = new Float32Array(n * 2)
  const p = new Vector3()
  const q = new Vector3()
  for (let i = 0; i < n; i++) {
    sample(i, r, p, q)
    p.toArray(pos, i * 3)
    q.toArray(nor, i * 3)
    sd.set([r(), Math.pow(r(), 5)], i * 2)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('aNormal', new BufferAttribute(nor, 3))
  g.setAttribute('aSeed', new BufferAttribute(sd, 2))
  return g
}

/** An open hand reaching along +y, as a cloud on the surface of capsules. */
function handCloud(n: number) {
  const bones: { m: Matrix4; len: number; r0: number; r1: number; flat: number; w: number }[] = []
  const bone = (m: Matrix4, len: number, r0: number, r1: number, flat = 1) => bones.push({ m, len, r0, r1, flat, w: len * (r0 + r1) * (0.5 + flat / 2) })
  const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(x, y, z)
  bone(at(0, -3.4, 0), 3.4, 0.36, 0.2, 1.15)
  bone(at(0, -8.4, 0), 5, 0.5, 0.36, 1.15)
  bone(at(0, -0.1, 0), 0.75, 0.19, 0.3, 1.75)
  const chain = (root: Matrix4, len: readonly number[], r: number, curl: number) => {
    let m = root
    len.forEach((l, i) => {
      m = m.clone().multiply(at(0, i === 0 ? 0 : len[i - 1], 0, 0.05 + curl * (i === 0 ? 0.7 : 1)))
      bone(m, l, r * (1 - i * 0.1), r * (0.92 - i * 0.12))
    })
  }
  FINGERS.forEach((f, i) => chain(at(f.x, f.y + 0.02, 0, 0, 0, f.spread), f.len, 0.072, 0.34 * CURL[i]))
  chain(at(-0.26, 0.14, 0.04, 0.2, -0.5, 0.85), [0.28, 0.22, 0.16], 0.08, 0.25)
  const total = bones.reduce((a, b) => a + b.w, 0)
  return cloudOf(n, 5, (_, r, p, q) => {
    let u = r() * total
    const b = bones.find((x) => (u -= x.w) <= 0) ?? bones[0]
    const h = r() * 1.06 - 0.03
    const a = r() * 6.2832
    // ends close into caps
    const cap = h < 0 ? Math.sqrt(Math.max(0, 1 - (h / 0.03) ** 2)) : h > 1 ? Math.sqrt(Math.max(0, 1 - ((h - 1) / 0.03) ** 2)) : 1
    const rad = lerp(b.r0, b.r1, h) * cap
    q.set(Math.cos(a) / b.flat, h > 0.97 ? 0.8 : 0, Math.sin(a)).normalize()
    p.set(Math.cos(a) * rad * b.flat, h * b.len + (h > 0.97 ? (1 - cap) * 0.02 : 0), Math.sin(a) * rad)
    p.applyMatrix4(b.m)
    q.transformDirection(b.m)
  })
}

export function BodyScene() {
  const { particles } = useQuality()
  const past = useRef<Group>(null)
  const future = useRef<Group>(null)
  const human = useRef<Group>(null)
  const signal = useMemo<Signal>(() => ({ uTime: { value: 0 }, uOut: { value: 0 }, uBack: { value: 0 } }), [])
  const limbSignal = useMemo<Signal>(() => ({ uTime: { value: 0 }, uOut: { value: 0 }, uBack: { value: 0 } }), [])
  const s = useRef({ alpha: 0, fire: 0, pulse: 0, screen: 0, hand: 0, arm: 0, grip: 0, touch: 0 })

  const colossus = useDisposable(() => {
    const sampler = new MeshSurfaceSampler(new ThreeMesh(humanGeometry(0.0155, true, false))).build()
    return cloudOf(Math.round(85000 * particles), 9, (_, _r, p, q) => sampler.sample(p, q))
  }, [particles])
  const hand = useDisposable(() => handCloud(Math.round(130000 * particles)), [particles])

  const group = useExhibit('body', ({ t, time, act }) => {
    const v = s.current
    if (past.current) past.current.visible = act === 0
    if (future.current) future.current.visible = act === 1
    v.alpha = smooth(0.02, 0.2, t)
    v.fire = smooth(0.16, 0.24, t)
    v.pulse = smooth(0.2, 0.3, t)
    v.screen = smooth(0.2, 0.26, t) * (1 - smooth(0.46, 0.5, t))
    v.hand = smooth(0.51, 0.66, t)
    v.arm = smooth(0.54, 0.74, t)
    v.touch = smooth(0.74, 0.84, t)
    v.grip = lerp(0.75, 0.16, smooth(0.6, 0.76, t))
    for (const u of [signal, limbSignal]) u.uTime.value = time
    signal.uOut.value = v.pulse
    limbSignal.uOut.value = smooth(0.6, 0.7, t)
    limbSignal.uBack.value = v.touch
    if (human.current) human.current.position.set(lerp(-16, -7.1, v.hand), MEET_Y - 0.1 + Math.sin(time * 0.45 + 1) * 0.1, 0)
    ripples.at.set(0, 0)
    ripples.strength = act === 0 ? 0.35 * v.alpha : 0.1 + 0.4 * v.touch
    mood.focusSize = 26
    mood.glowColor.set(act === 0 ? '#57c8ff' : '#ffd0ee')
    mood.glowGain = act === 0 ? 0.8 * v.alpha : 0.2 + 0.25 * v.touch
    mood.glowAt.set(mood.origin.x, act === 0 ? 12 : MEET_Y, mood.origin.z + 2)
  })

  return (
    <group ref={group} position={HALL_POSITION.body}>
      <group ref={past}>
        <group position-y={-0.4} scale={SCALE}>
          <LightFigure geometry={colossus} axis="(1. - position.y / 1.8)" size={110} alpha={() => s.current.alpha} pulse={() => s.current.pulse} back={() => 0} />
          <Nerves uniforms={signal} />
          <Brain fire={() => s.current.fire} />
        </group>
        <CursorScreen alpha={() => s.current.screen} />
        <Visitor position={[2.6, 0, 20]} rotation-y={0.1} />
      </group>
      <group ref={future}>
        <group ref={human} rotation={[0.35, 0, -Math.PI / 2]} scale={3.7}>
          <LightFigure geometry={hand} axis="((position.y + 8.4) / 10.)" size={60} alpha={() => s.current.hand} pulse={() => 1} back={() => s.current.touch} />
        </group>
        <RoboticArm progress={() => s.current.arm} grip={() => s.current.grip} uniforms={limbSignal} />
        <Flare color="#ffc9ec" size={11} gain={() => s.current.touch * (0.8 + 0.2 * Math.sin(journey.time * 2.2))} position={[-0.5, MEET_Y - 0.1, 0.3]} />
        <Visitor position={[-0.42, 0, 8]} rotation-y={-0.08} />
        <Visitor position={[0.3, 0, 8.1]} rotation-y={0.1} scale={0.93} />
      </group>
    </group>
  )
}

/**
 * Exhibition 05. Impulses leave the brain of a holographic figure. In the past they reach a
 * cursor on a screen; in the future they cross into an articulated hand, and touch returns.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  TubeGeometry,
  Vector3,
  type Group,
  type Mesh,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { HALL_POSITION } from '@/config/world'
import { useDisposable, useExhibit, useQuality } from '@/hooks/three'
import { SPRITE_FRAGMENT } from '@/lib/glsl'
import { humanGeometry, NERVES, RIGHT } from '@/lib/human'
import { easeOutBack, lerp, rng, smooth } from '@/lib/math'

const SCALE = 5.3
const FOOT_Y = 0.15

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
    const { spine, left, right, legL, legR, ribsL, ribsR } = NERVES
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
    const n = Math.round(420 * Math.max(0.5, particles))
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
            gl_PointSize = (.8 + w) * 42. / -mv.z * uDpr;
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
  const shell = useDisposable(() => new MeshStandardMaterial({ color: '#dfe6f2', metalness: 0.55, roughness: 0.25, envMapIntensity: 1.5 }), [])
  const joint = useDisposable(() => new MeshStandardMaterial({ color: '#20242f', metalness: 0.95, roughness: 0.3, envMapIntensity: 1.3 }), [])
  const glow = useDisposable(() => new MeshBasicMaterial({ color: new Color(0.4, 1.9, 2.2), toneMapped: false }), [])
  const palm = useDisposable(() => new RoundedBoxGeometry(0.56, 0.66, 0.2, 5, 0.085), [])
  const nerve = useNerveMaterial(uniforms)
  const tendons = useMemo(
    () =>
      FINGERS.map((f) => new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(f.x * 0.2, 0.5, 0.13), new Vector3(f.x * 0.5, 1.1, 0.1), new Vector3(f.x, 1.5 + f.y * 0.5, 0.11)]), 40, 0.013, 6)),
    [],
  )
  const { position, quaternion } = useMemo(() => {
    const e = new Vector3(...RIGHT.elbow)
    const w = new Vector3(...RIGHT.wrist)
    const dir = w.clone().sub(e).normalize()
    return { position: e.clone().addScaledVector(dir, 0.055), quaternion: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir) }
  }, [])

  useFrame(({ clock }) => {
    const k = progress()
    const g = root.current
    if (!g) return
    g.visible = k > 0.005
    // parts arrive one after another from the elbow outward
    g.children.forEach((c, i) => {
      const p = smooth(i * 0.05, 0.55 + i * 0.05, k)
      c.scale.setScalar(Math.max(0.001, easeOutBack(p)))
    })
    const t = clock.elapsedTime
    const curl = grip()
    FINGERS.forEach((_, f) => {
      for (let i = 0; i < 3; i++) {
        const j = joints.current[`${f}-${i}`]
        if (j) j.rotation.x = 0.1 + curl * (i === 0 ? 0.75 : 1) + Math.sin(t * 0.9 + f * 0.7) * 0.05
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
    <group ref={root} position={position} quaternion={quaternion} scale={0.2}>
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
    <group ref={root} position={[3.5, 8, 0.6]} rotation-y={-0.5}>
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

export function BodyScene() {
  const figure = useRef<Group>(null)
  const touch = useRef<Mesh>(null)
  const signal = useMemo<Signal>(() => ({ uTime: { value: 0 }, uOut: { value: 0 }, uBack: { value: 0 } }), [])
  const limbSignal = useMemo<Signal>(() => ({ uTime: { value: 0 }, uOut: { value: 0 }, uBack: { value: 0 } }), [])
  const s = useRef({ alpha: 0, scan: -1, fire: 0, arm: 0, grip: 0, screen: 0 })

  const group = useExhibit('body', ({ t, time }) => {
    const v = s.current
    const future = smooth(0.48, 0.62, t)
    const sense = smooth(0.76, 0.86, t)
    v.alpha = smooth(0.02, 0.16, t)
    v.scan = t < 0.47 ? (time * 0.28) % 2.4 : lerp(-0.2, 2.2, smooth(0.45, 0.6, t))
    v.fire = smooth(0.12, 0.2, t)
    v.arm = smooth(0.5, 0.68, t)
    v.screen = smooth(0.2, 0.26, t) * (1 - smooth(0.45, 0.51, t))
    // open, then close gently around a point of light
    v.grip = t < 0.76 ? 0.35 + 0.35 * Math.sin(time * 1.1) * future : lerp(0.3, 0.52, sense) + Math.sin(time * 0.8) * 0.04
    for (const u of [signal, limbSignal]) u.uTime.value = time
    signal.uOut.value = smooth(0.16, 0.26, t)
    signal.uBack.value = sense
    limbSignal.uOut.value = smooth(0.58, 0.68, t)
    limbSignal.uBack.value = sense
    if (figure.current) figure.current.rotation.y = lerp(Math.sin(time * 0.2) * 0.25, -0.12 + Math.sin(time * 0.2) * 0.06, smooth(0.4, 0.5, t))
    if (touch.current) {
      touch.current.visible = sense > 0.01
      touch.current.scale.setScalar(sense * (1 + Math.sin(time * 2.4) * 0.1))
    }
  })

  return (
    <group ref={group} position={HALL_POSITION.body}>
      <group ref={figure} position-y={FOOT_Y} scale={SCALE}>
        <Hologram alpha={() => s.current.alpha} scan={() => s.current.scan} />
        <Nerves uniforms={signal} />
        <Brain fire={() => s.current.fire} />
        {/* cortical implant */}
        <mesh position={[0.03, 1.758, 0.02]} rotation-z={-0.3}>
          <boxGeometry args={[0.022, 0.008, 0.022]} />
          <meshBasicMaterial color={[2.4, 1.1, 2]} toneMapped={false} />
        </mesh>
        <RoboticArm progress={() => s.current.arm} grip={() => s.current.grip} uniforms={limbSignal} />
        <mesh ref={touch} position={[0.585, 1.5, 0.25]}>
          <sphereGeometry args={[0.02, 24, 16]} />
          <meshBasicMaterial color={[3, 2.2, 2.8]} toneMapped={false} />
        </mesh>
      </group>
      <CursorScreen alpha={() => s.current.screen} />
      {[2.6, 3.1].map((r, i) => (
        <mesh key={r} rotation-x={-Math.PI / 2} position-y={0.08 + i * 0.02}>
          <ringGeometry args={[r, r + 0.02, 100]} />
          <meshBasicMaterial color={i ? [1.4, 0.4, 1.1] : [0.4, 1.4, 1.6]} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

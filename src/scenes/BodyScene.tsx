/**
 * Exhibition 05. A figure of light twenty-four metres tall stands in black water; impulses leave
 * its brain and reach a cursor. After the turn, two arms reach over the water: one of porcelain
 * lit by impulses, one of black metal. The spark between them is touch, travelling back.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import { Suspense, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  AnimationMixer,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Mesh as ThreeMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  TubeGeometry,
  Vector3,
  type Group,
  type AnimationClip,
  type Mesh,
} from 'three'
import { ASSETS } from '@/config/assets'
import { HALL_POSITION } from '@/config/world'
import { useAsset, useDisposable, useExhibit, useQuality } from '@/hooks/three'
import { NOISE, SPRITE_FRAGMENT } from '@/lib/glsl'
import { Flare } from '@/components/three/Flare'
import { Model, ModelBoundary } from '@/components/three/Model'
import { Visitor } from '@/components/three/Visitor'
import { ripples } from '@/components/three/Water'
import { AIR, AIR_GLSL } from '@/lib/air'
import { surfaceOf, useFigure } from '@/lib/figure'
import { NERVES } from '@/lib/human'
import { lerp, rng, smooth } from '@/lib/math'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'

const SCALE = 13.6
const MEET_Y = 8.6

// ── hologram ──────────────────────────────────────────────────────────────────
export function Hologram({ alpha, scan }: { alpha: () => number; scan?: () => number }) {
  const geometry = useFigure()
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
  return geometry && <mesh geometry={geometry} material={material} dispose={null} renderOrder={2} />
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
      pos.set([x * 0.056 * k + Math.sign(x) * 0.004, 1.705 + y * 0.056 * k, -0.055 + Math.sin(a) * rad * 0.072 * k], i * 3)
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

// ── the two arms ──────────────────────────────────────────────────────────────
/** Both arms are drawn this large; the clouds and their noise were tuned for this unit. */
const UNIT = 3.7

/** An arm of porcelain and steel reaching along +x. The origin is the shoulder it turns around. */
function ReachingArm({ alpha, touch }: { alpha: () => number; touch: () => number }) {
  return (
    <Suspense fallback={null}>
      <ModelBoundary fallback={null}>
        <ReachingArmLoaded alpha={alpha} touch={touch} />
      </ModelBoundary>
    </Suspense>
  )
}

function ReachingArmLoaded({ alpha, touch }: { alpha: () => number; touch: () => number }) {
  const { particles } = useQuality()
  const asset = useAsset('violetArm')
  const half = ASSETS.violetArm.size / 2
  // impulses travel over the arm's own surface
  const cloud = useDisposable(() => {
    const surface = surfaceOf(asset)
    const sampler = new MeshSurfaceSampler(new ThreeMesh(surface)).build()
    const points = cloudOf(Math.round(60000 * particles), 5, (_, _r, p, q) => {
      sampler.sample(p, q)
      p.addScaledVector(q, 0.02).divideScalar(UNIT)
    })
    surface.dispose()
    return points
  }, [asset, particles])
  return (
    <group position-x={half}>
      <Model
        id="violetArm"
        clip="ClawKinda"
        onModel={(root) =>
          eachMaterial(root, (m) => {
            // dark iron under a dark sky: it needs something to reflect
            m.envMapIntensity = 1.5
            m.roughness = Math.max(m.roughness, 0.24)
          })
        }
      />
      <group scale={UNIT}>
        <LightFigure geometry={cloud} axis={`((position.x + ${(half / UNIT).toFixed(2)}) / ${((half * 2) / UNIT).toFixed(2)})`} size={46} alpha={alpha} pulse={() => 1} back={touch} />
      </group>
    </group>
  )
}

function RoboticArm({ progress, grip, signal }: { progress: () => number; grip: () => number; signal: Signal }) {
  const root = useRef<Group>(null)
  const rig = useRef<{ mixer: AnimationMixer; lights: MeshStandardMaterial[] }>(null)
  const sleeve = useDisposable(() => new MeshStandardMaterial({ color: '#0d0e12', metalness: 0.5, roughness: 0.42, envMapIntensity: 1.4 }), [])
  const prepare = (model: Group, clips: AnimationClip[]) => {
    const mixer = new AnimationMixer(model)
    const clip = clips.find((c) => c.name === 'Movement')
    if (clip) mixer.clipAction(clip).play()
    const lights: MeshStandardMaterial[] = []
    eachMaterial(model, (m) => {
      // brushed, not mirror-like: a dark hall would turn a perfect mirror black
      m.metalness = 0.62
      m.roughness = Math.max(0.55, m.roughness * 0.7)
      m.envMapIntensity = 2.2
      if (m.emissiveMap) lights.push(m)
    })
    rig.current = { mixer, lights }
  }
  useFrame(({ clock }) => {
    const g = root.current
    if (!g) return
    const k = progress()
    g.visible = k > 0.005
    if (!g.visible) return
    const t = clock.elapsedTime
    // arrives from the dark, and stops a breath away
    g.position.set(lerp(18, 0.1, k) + ASSETS.robotArm.size / 2, MEET_Y + 0.25 + Math.sin(t * 0.5) * 0.1, 0)
    g.rotation.x = 0.55 + Math.sin(t * 0.37) * 0.05
    // between these two moments of the clip a fist opens into a reaching hand
    rig.current?.mixer.setTime(lerp(FIST, OPEN, 1 - grip()))
    const glow = 0.6 + 1.6 * signal.uOut.value * (0.5 + 0.5 * Math.sin(t * 3.4)) + 2.4 * signal.uBack.value * Math.pow(0.5 + 0.5 * Math.sin(t * 2.2), 4)
    rig.current?.lights.forEach((m) => (m.emissiveIntensity = glow))
  })
  return (
    <group ref={root} rotation={[0.55, 0.12, Math.PI / 2]}>
      <Model id="robotArm" onModel={prepare} fallback={null} />
      {/* the model ends below the shoulder: the rest of the arm runs out of the frame */}
      <mesh material={sleeve} position-y={-ASSETS.robotArm.size / 2 - 7.2}>
        <cylinderGeometry args={[2.05, 2.7, 17, 40]} />
      </mesh>
    </group>
  )
}
const FIST = 4.2
const OPEN = 7.8

/** The colossus is him, in light: a man at the water's edge, looking up. */
function Onlooker({ position }: { position: [number, number, number] }) {
  return <Visitor stance="look" position={position} rotation-y={0.1} />
}

function eachMaterial(root: Group, edit: (m: MeshStandardMaterial) => void) {
  const seen = new Set<MeshStandardMaterial>()
  root.traverse((o) => {
    const m = (o as Mesh).material as MeshStandardMaterial | undefined
    if (!m || seen.has(m)) return
    seen.add(m)
    edit(m)
    m.needsUpdate = true
  })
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

export function BodyScene() {
  const { particles } = useQuality()
  const past = useRef<Group>(null)
  const future = useRef<Group>(null)
  const human = useRef<Group>(null)
  const signal = useMemo<Signal>(() => ({ uTime: { value: 0 }, uOut: { value: 0 }, uBack: { value: 0 } }), [])
  const limbSignal = useMemo<Signal>(() => ({ uTime: { value: 0 }, uOut: { value: 0 }, uBack: { value: 0 } }), [])
  const s = useRef({ alpha: 0, fire: 0, pulse: 0, screen: 0, hand: 0, arm: 0, grip: 0, touch: 0 })

  const figure = useFigure()
  const colossus = useDisposable(() => {
    if (!figure) return new BufferGeometry()
    const sampler = new MeshSurfaceSampler(new ThreeMesh(figure)).build()
    return cloudOf(Math.round(85000 * particles), 9, (_, _r, p, q) => sampler.sample(p, q))
  }, [figure, particles])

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
    v.grip = 1 - smooth(0.58, 0.78, t)
    for (const u of [signal, limbSignal]) u.uTime.value = time
    signal.uOut.value = v.pulse
    limbSignal.uOut.value = smooth(0.6, 0.7, t)
    limbSignal.uBack.value = v.touch
    if (human.current) {
      human.current.position.set(lerp(-12, -0.7, v.hand) - ASSETS.violetArm.size, MEET_Y - 0.1, 0)
      human.current.rotation.z = Math.sin(time * 0.45 + 1) * 0.004
    }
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
        <Onlooker position={[2.6, 0, 20]} />
      </group>
      <group ref={future}>
        <group ref={human}>
          <ReachingArm alpha={() => s.current.hand} touch={() => s.current.touch} />
        </group>
        <RoboticArm progress={() => s.current.arm} grip={() => s.current.grip} signal={limbSignal} />
        <Flare color="#ffc9ec" size={11} gain={() => s.current.touch * (0.8 + 0.2 * Math.sin(journey.time * 2.2))} position={[-0.5, MEET_Y - 0.1, 0.3]} />
        <Visitor look={2} position={[-0.42, 0, 8]} rotation-y={-0.08} />
        <Visitor look={1} position={[0.3, 0, 8.1]} rotation-y={0.1} scale={0.96} />
      </group>
    </group>
  )
}

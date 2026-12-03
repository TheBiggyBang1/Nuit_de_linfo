/**
 * Exhibition 01. A small layered network stands on dark water like a lantern. When time turns,
 * the same points become a mind the size of the sky, and threads of it reach every lamp below.
 * All motion happens on the GPU; the CPU only moves a handful of uniforms.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, InstancedMesh, Object3D, ShaderMaterial, Vector3, type Group } from 'three'
import { Visitor } from '@/components/three/Visitor'
import { ripples } from '@/components/three/Water'
import { HALL_POSITION, THEMES } from '@/config/world'
import { useDisposable, useExhibit, useQuality } from '@/hooks/three'
import { AIR, AIR_GLSL } from '@/lib/air'
import { NOISE, SPRITE_FRAGMENT } from '@/lib/glsl'
import { lerp, rng, smooth } from '@/lib/math'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'

const A = new Color(THEMES.ai.accent)
const B = new Color(THEMES.ai.accent2)

// ── past: the layered network, as architecture ────────────────────────────────
const LAYERS = [7, 10, 13, 10, 6]
const NET_Y = 8.6

function useNetwork() {
  return useMemo(() => {
    const r = rng(2012)
    const nodes: Vector3[] = []
    const first: number[] = []
    LAYERS.forEach((count, l) => {
      first.push(nodes.length)
      for (let i = 0; i < count; i++)
        nodes.push(new Vector3((l - 2) * 6.2, NET_Y + (i - (count - 1) / 2) * 1.35, (r() - 0.5) * 3 + Math.sin(i * 1.7 + l) * 1.2))
    })
    const edges: [number, number][] = []
    for (let l = 0; l < LAYERS.length - 1; l++)
      for (let i = 0; i < LAYERS[l]; i++) for (let j = 0; j < LAYERS[l + 1]; j++) if (r() < 0.82) edges.push([first[l] + i, first[l + 1] + j])
    return { nodes, edges, r }
  }, [])
}

function Network() {
  const dpr = useThree((s) => s.viewport.dpr)
  const { nodes, edges, r } = useNetwork()
  const uniforms = useMemo(() => ({ ...AIR, uTime: { value: 0 }, uGrow: { value: 0 }, uPulse: { value: 0 }, uDpr: { value: 1 }, uA: { value: A }, uB: { value: B } }), [])
  const nodeGeometry = useDisposable(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(nodes.flatMap((n) => n.toArray())), 3))
    g.setAttribute('aSeed', new BufferAttribute(new Float32Array(nodes.map(() => r())), 1))
    return g
  }, [nodes])
  const nodeMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: /* glsl */ `
          ${AIR_GLSL}
          attribute float aSeed; uniform float uTime, uGrow, uPulse, uDpr; uniform vec3 uA, uB; varying vec3 vColor; varying float vAlpha;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
            float born = smoothstep(0., .12, uGrow * 1.15 - (position.x + 13.) / 26. * .8 - aSeed * .12);
            float wave = pow(max(.5 + .5 * sin(uTime * 1.5 - position.x * .34 + aSeed * 1.4), 0.), 8.);
            vColor = mix(uA, vec3(1.), .25 + wave * .6) * (.55 + wave * uPulse * 2.6);
            vAlpha = born * airFade(mv.xyz);
            gl_PointSize = born * (1. + wave * uPulse * .7) * 1250. / -mv.z * uDpr;
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [uniforms],
  )
  const edgeGeometry = useDisposable(() => {
    const p = new Float32Array(edges.length * 6)
    const m = new Float32Array(edges.length * 4)
    edges.forEach(([i, j], k) => {
      p.set([...nodes[i].toArray(), ...nodes[j].toArray()], k * 6)
      const s = (k * 0.754877) % 1
      m.set([0, s, 1, s], k * 4)
    })
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(p, 3))
    g.setAttribute('aMeta', new BufferAttribute(m, 2))
    return g
  }, [nodes, edges])
  const edgeMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: `${AIR_GLSL} attribute vec2 aMeta; uniform float uGrow; varying float vU, vS, vOn, vFade;
          void main(){ vU = aMeta.x; vS = aMeta.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vFade = airFade(mv.xyz); gl_Position = projectionMatrix * mv;
            vOn = smoothstep(0., .15, uGrow * 1.15 - (position.x + 13.) / 26. * .8 - .08); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uA, uB; uniform float uTime, uPulse; varying float vU, vS, vOn, vFade;
          void main(){
            float d = fract(vU - uTime * (.16 + vS * .22) + vS * 7.);
            float pulse = smoothstep(.22, 0., d) * step(vS, .3 + uPulse * .4) * uPulse;
            gl_FragColor = vec4(mix(uA * .5, uB, pulse) * (.55 + pulse * 3.4), vOn * vFade * (.6 + pulse));
          }`,
      }),
    [uniforms],
  )
  useFrame(() => {
    const t = journey.t
    uniforms.uTime.value = journey.time
    uniforms.uDpr.value = dpr
    uniforms.uGrow.value = smooth(0.03, 0.2, t)
    uniforms.uPulse.value = 0.35 * smooth(0.12, 0.2, t) + 0.65 * smooth(0.3, 0.42, t)
  })
  return (
    <>
      <lineSegments geometry={edgeGeometry} material={edgeMaterial} frustumCulled={false} />
      <points geometry={nodeGeometry} material={nodeMaterial} frustumCulled={false} />
    </>
  )
}

// ── future: the mind ──────────────────────────────────────────────────────────
/** A folded, two-lobed surface with a hollow core, in unit space. */
function brainPoint(i: number, n: number, r: () => number, out: Vector3) {
  const side = i % 2 ? 1 : -1
  const y = 1 - ((i + 0.5) / n) * 2
  const phi = i * 2.399963
  const q = Math.sqrt(1 - y * y)
  const x = Math.cos(phi) * q
  const z = Math.sin(phi) * q
  const fold = 1 + 0.07 * Math.sin(x * 11 + y * 9 + Math.sin(z * 7) * 2) * Math.cos(z * 12 + x * 4)
  const u = r()
  const depth = (u < 0.8 ? 0.9 + r() * 0.1 : 0.2 + r() * 0.65) * fold
  out.set(Math.abs(x) * 0.78 * side + side * 0.1, y * 0.74, z * 1.06).multiplyScalar(depth)
  if (out.y < -0.34) out.y = -0.34 + (out.y + 0.34) * 0.35
  return out
}

function Mind({ reach }: { reach: { value: number } }) {
  const { particles } = useQuality()
  const dpr = useThree((s) => s.viewport.dpr)
  const spin = useRef<Group>(null)
  const uniforms = useMemo(() => ({ ...AIR, uTime: { value: 0 }, uForm: { value: 0 }, uPulse: { value: 0 }, uDpr: { value: 1 }, uA: { value: A }, uB: { value: B } }), [])
  const cloud = useDisposable(() => {
    const n = Math.round(60000 * particles)
    const r = rng(2046)
    const pos = new Float32Array(n * 3)
    const seed = new Float32Array(n * 2)
    const v = new Vector3()
    for (let i = 0; i < n; i++) {
      brainPoint(i, n, r, v)
      pos.set([v.x, v.y, v.z], i * 3)
      seed.set([r(), Math.pow(r(), 6)], i * 2)
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 2))
    return g
  }, [particles])
  const FORM = /* glsl */ `
    uniform float uTime, uForm, uPulse, uDpr; uniform vec3 uA, uB;
    float spark(vec3 p){
      // thoughts: bright fronts that wander across the folds
      float a = vnoise(p * 2.6 + vec3(0., uTime * .22, uTime * .1));
      float b = vnoise(p * 5.2 - vec3(uTime * .3, 0., 0.));
      return smoothstep(.5, .78, a) * smoothstep(.42, .7, b);
    }
    vec3 form(vec3 p, float s){
      float k = smoothstep(0., 1., clamp(uForm * 1.7 - s * .7, 0., 1.));
      // gathers out of a spiral of drifting light
      float a = atan(p.z, p.x) + (1. - k) * (3.5 + s * 2.);
      float rad = length(p.xz) * mix(2.6 + s * 2.2, 1., k);
      vec3 q = vec3(cos(a) * rad, p.y * mix(.12, 1., k) - (1. - k) * .25, sin(a) * rad);
      return mix(q, p, k * k) * (1. + .012 * sin(uTime * .5 + p.y * 6.));
    }`
  const cloudMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: /* glsl */ `
          ${NOISE}${AIR_GLSL}${FORM}
          attribute vec2 aSeed; varying vec3 vColor; varying float vAlpha;
          void main(){
            vec3 p = form(position, aSeed.x);
            vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
            float f = spark(position);
            vec3 n = normalize(mat3(modelViewMatrix) * position);
            float rim = pow(1. - abs(dot(n, normalize(-mv.xyz))), 1.5);
            vColor = mix(mix(uA * vec3(.5, .65, 1.), uB, aSeed.x * .7 + f * .3), vec3(1., .93, .82), f * .65) * (.34 + rim * .9 + f * 3. * uPulse);
            vAlpha = (.28 + aSeed.y * .7) * smoothstep(0., .25, uForm) * airFade(mv.xyz);
            gl_PointSize = (.5 + aSeed.y * 2.2 + f * .8) * 190. / -mv.z * uDpr;
            vAlpha *= min(1., gl_PointSize / (1.2 * uDpr)); gl_PointSize = max(gl_PointSize, 1.2 * uDpr);
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [uniforms],
  )
  const fibers = useDisposable(() => {
    const count = Math.round(900 * Math.max(0.5, particles))
    const r = rng(77)
    const pts: Vector3[] = []
    for (let i = 0; i < count; i++) pts.push(brainPoint(i, count, r, new Vector3()))
    const pos: number[] = []
    const meta: number[] = []
    for (let i = 0; i < count; i++) {
      const near = pts
        .map((p, j) => [p.distanceToSquared(pts[i]), j] as const)
        .filter(([d, j]) => j > i && d < 0.08)
        .sort((x, y) => x[0] - y[0])
        .slice(0, 4)
      for (const [, j] of near) {
        const s = r()
        pos.push(...pts[i].toArray(), ...pts[j].toArray())
        meta.push(0, s, 1, s)
      }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    g.setAttribute('aMeta', new BufferAttribute(new Float32Array(meta), 2))
    return g
  }, [particles])
  const fiberMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: `${NOISE}${AIR_GLSL}${FORM} attribute vec2 aMeta; varying float vU, vS, vF, vFade;
          void main(){ vU = aMeta.x; vS = aMeta.y; vF = spark(position); vec4 mv = modelViewMatrix * vec4(form(position, .4), 1.); vFade = airFade(mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uA, uB; uniform float uTime, uPulse, uForm; varying float vU, vS, vF, vFade;
          void main(){ float d = fract(vU - uTime * (.3 + vS * .5) + vS * 9.); float pulse = smoothstep(.3, 0., d) * step(vS, .4);
            gl_FragColor = vec4(mix(uA, uB, vS) * (.16 + vF * 1.4 + pulse * 1.8 * uPulse), (.5 + pulse) * smoothstep(.75, 1., uForm) * vFade); }`,
      }),
    [uniforms],
  )

  // threads of knowledge, from the mind down to every lamp
  const threads = useDisposable(() => {
    const SEG = 30
    const pos: number[] = []
    const meta: number[] = []
    LAMPS.forEach((l, i) => {
      if (i % 2) return
      const from = new Vector3(l.x * 0.16, MIND_Y - 7, MIND_Z + l.z * 0.08)
      const mid = new Vector3(l.x * 0.75, MIND_Y - 13, (MIND_Z + l.z) * 0.5)
      const to = new Vector3(l.x, 0.9, l.z)
      const at = (u: number) => new Vector3().addScaledVector(from, (1 - u) ** 2).addScaledVector(mid, 2 * u * (1 - u)).addScaledVector(to, u * u)
      for (let k = 0; k < SEG; k++)
        for (const u of [k / SEG, (k + 1) / SEG]) {
          pos.push(...at(u).toArray())
          meta.push(u, (i * 0.618) % 1)
        }
    })
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    g.setAttribute('aMeta', new BufferAttribute(new Float32Array(meta), 2))
    return g
  }, [])
  const threadMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms: { ...uniforms, uReach: reach },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: `${AIR_GLSL} attribute vec2 aMeta; varying vec2 vM; varying float vFade; void main(){ vM = aMeta; vec4 mv = modelViewMatrix * vec4(position, 1.); vFade = airFade(mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uA, uB; uniform float uTime, uReach; varying vec2 vM; varying float vFade;
          void main(){ float drawn = step(vM.x, uReach * 1.6 - vM.y * .6); float d = fract(vM.x - uTime * .12 + vM.y * 5.); float p = smoothstep(.1, 0., d);
            gl_FragColor = vec4(mix(uA, vec3(1., .92, .8), p) * (.1 + p * 2.4), drawn * vFade * (.4 + p)); }`,
      }),
    [uniforms, reach],
  )

  useFrame((_, dt) => {
    const t = journey.t
    uniforms.uTime.value = journey.time
    uniforms.uDpr.value = dpr
    uniforms.uForm.value = smooth(0.51, 0.68, t)
    uniforms.uPulse.value = smooth(0.6, 0.74, t)
    if (spin.current) spin.current.rotation.y += dt * 0.05 * journey.motion
  })
  return (
    <>
      <group ref={spin} position={[0, MIND_Y, MIND_Z]} rotation={[0.08, 0.7, 0]} scale={17}>
        <lineSegments geometry={fibers} material={fiberMaterial} frustumCulled={false} />
        <points geometry={cloud} material={cloudMaterial} frustumCulled={false} />
      </group>
      <lineSegments geometry={threads} material={threadMaterial} frustumCulled={false} />
    </>
  )
}

const MIND_Y = 21
const MIND_Z = -38
/** Lamps on the water, one per learner. The first belongs to the child in the foreground. */
const LAMPS = (() => {
  const r = rng(30)
  const list = [{ x: 0.9, z: 3.1 }]
  while (list.length < 150) {
    const z = 6 - Math.pow(r(), 0.8) * 86
    const x = (r() - 0.5) * (30 + (6 - z) * 1.3)
    if (Math.abs(x) < 2 && z > -4) continue
    list.push({ x, z })
  }
  return list
})()

function Lamps({ reach }: { reach: { value: number } }) {
  const lamps = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const d = new Object3D()
    LAMPS.forEach((l, i) => {
      d.position.set(l.x, 0.26, l.z)
      d.scale.setScalar(1)
      d.updateMatrix()
      lamps.current?.setMatrixAt(i, d.matrix)
    })
    if (lamps.current) lamps.current.instanceMatrix.needsUpdate = true
  }, [])
  useFrame(() => {
    const m = lamps.current
    if (!m) return
    const c = new Color()
    LAMPS.forEach((_, i) => {
      const on = smooth(0, 0.25, reach.value * 1.4 - ((i * 0.618) % 1) * 0.9)
      const f = 0.85 + 0.15 * Math.sin(journey.time * 2.2 + i * 3)
      m.setColorAt(i, c.setRGB(0.1 + 4.4 * on * f, 0.09 + 2.7 * on * f, 0.1 + 1.2 * on * f))
    })
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={lamps} args={[undefined, undefined, LAMPS.length]} frustumCulled={false}>
        <boxGeometry args={[0.34, 0.5, 0.34]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </>
  )
}

export function AIScene() {
  const past = useRef<Group>(null)
  const future = useRef<Group>(null)
  const reach = useMemo(() => ({ value: 0 }), [])
  const group = useExhibit('ai', ({ t, act }) => {
    if (past.current) past.current.visible = act === 0
    if (future.current) future.current.visible = act === 1
    reach.value = smooth(0.66, 0.86, t)
    mood.glowColor.copy(act === 0 ? A : B)
    if (act === 0) {
      mood.glowGain = 0.7 * smooth(0.04, 0.2, t)
      mood.glowAt.set(mood.origin.x, 8, mood.origin.z)
      ripples.at.set(0, 9)
    } else {
      mood.glowGain = 1.1 * smooth(0.55, 0.72, t)
      mood.glowAt.set(mood.origin.x, MIND_Y, mood.origin.z + MIND_Z)
      ripples.at.set(0, 4.6)
    }
    ripples.strength = lerp(0.1, 0.16, smooth(0.5, 0.8, t))
    mood.focusSize = 24
  })
  return (
    <group ref={group} position={HALL_POSITION.ai}>
      <group ref={past}>
        <Network />
        <Visitor position={[-1.4, 0, 11]} rotation-y={0.1} />
      </group>
      <group ref={future}>
        <Mind reach={reach} />
        <Lamps reach={reach} />
        <Visitor position={[0.1, 0, 4.4]} scale={0.66} rotation-y={-0.2} />
      </group>
    </group>
  )
}

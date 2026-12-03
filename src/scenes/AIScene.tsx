/**
 * Exhibition 01. A small layered network is trained, then grows into an interconnected
 * intelligence that sends knowledge outward to learners around the hall.
 * All motion happens on the GPU; the CPU only moves a handful of uniforms.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  ShaderMaterial,
  Vector3,
  type Group,
} from 'three'
import { HALL_POSITION, THEMES } from '@/config/world'
import { useDisposable, useExhibit, useQuality } from '@/hooks/three'
import { SPRITE_FRAGMENT } from '@/lib/glsl'
import { rng, smooth } from '@/lib/math'

const LAYERS = [5, 8, 9, 8, 4]
const CENTER_Y = 5.8
const LEARNERS = 30

/** Vertex code shared by nodes, edges and particles: one morph, one growth rule. */
const MORPH = /* glsl */ `
uniform float uMorph, uGrow, uTime;
vec3 place(vec3 a, vec3 b, float seed){
  float k = smoothstep(0., 1., clamp(uMorph * 1.6 - seed * .6, 0., 1.));
  vec3 p = mix(a, b, k);
  float swirl = sin(k * 3.14159) * .9;
  p.xz = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * p.xz;
  return p + vec3(sin(uTime * .7 + seed * 50.), cos(uTime * .6 + seed * 70.), sin(uTime * .5 + seed * 30.)) * .045;
}
`

function buildNetwork(density: number) {
  const r = rng(2012)
  const a: Vector3[] = []
  const b: Vector3[] = []
  const birth: number[] = []
  const layerOf: number[] = []

  LAYERS.forEach((count, l) => {
    for (let i = 0; i < count; i++) {
      a.push(new Vector3((l - (LAYERS.length - 1) / 2) * 2.15, (i - (count - 1) / 2) * 0.86, (r() - 0.5) * 0.5))
      birth.push(0.02 + (l / LAYERS.length) * 0.16 + r() * 0.03)
      layerOf.push(l)
    }
  })
  const simple = a.length
  const total = Math.round(simple + 520 * density)
  for (let i = simple; i < total; i++) {
    const parent = a[Math.floor(r() * simple)]
    a.push(parent.clone().add(new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.5)))
    birth.push(0.3 + 0.7 * ((i - simple) / (total - simple)))
    layerOf.push(-1)
  }
  // two lobes with folded, hollow-ish surfaces: a brain seen as a constellation
  for (let i = 0; i < total; i++) {
    const side = i % 2 ? 1 : -1
    const y = 1 - ((i + 0.5) / total) * 2
    const phi = i * 2.399963
    const rad = Math.sqrt(1 - y * y)
    const d = new Vector3(Math.cos(phi) * rad, y, Math.sin(phi) * rad)
    const fold = 1 + 0.1 * Math.sin(d.x * 9 + d.y * 7) * Math.cos(d.z * 8)
    const depth = (r() < 0.72 ? 0.93 + r() * 0.07 : 0.35 + r() * 0.55) * fold
    const p = new Vector3(Math.abs(d.x) * 2.5 * side, d.y * 2.5 + 0.25, d.z * 3.4).multiplyScalar(depth)
    p.x += side * 0.28
    if (p.y < -1.2) p.y = -1.2 - (p.y + 1.2) * 0.2 - r() * 0.5
    b.push(p)
  }

  const edges: [number, number][] = []
  const firstOf: number[] = []
  LAYERS.reduce((acc, n, l) => ((firstOf[l] = acc), acc + n), 0)
  for (let l = 0; l < LAYERS.length - 1; l++)
    for (let i = 0; i < LAYERS[l]; i++) for (let j = 0; j < LAYERS[l + 1]; j++) edges.push([firstOf[l] + i, firstOf[l + 1] + j])
  for (let i = simple; i < total; i++) {
    const near: [number, number][] = []
    for (let j = 0; j < i; j++) {
      const d = b[i].distanceToSquared(b[j])
      if (d < 1.5) near.push([d, j])
    }
    near.sort((x, z) => x[0] - z[0])
    for (const [, j] of near.slice(0, 3)) edges.push([i, j])
  }
  return { a, b, birth, edges, simple, total, r }
}

const flat = (list: Vector3[]) => new Float32Array(list.flatMap((p) => [p.x, p.y, p.z]))

export function AIScene() {
  const { particles } = useQuality()
  const dpr = useThree((s) => s.viewport.dpr)
  const accent = useMemo(() => new Color(THEMES.ai.accent), [])
  const accent2 = useMemo(() => new Color(THEMES.ai.accent2), [])
  const spin = useRef<Group>(null)
  const beams = useRef<InstancedMesh>(null)
  const net = useMemo(() => buildNetwork(particles), [particles])

  const uniforms = useMemo(
    () => ({
      uMorph: { value: 0 },
      uGrow: { value: 0 },
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uReach: { value: 0 },
      uDpr: { value: 1 },
      uA: { value: accent },
      uB: { value: accent2 },
    }),
    [accent, accent2],
  )

  // ── nodes ──
  const nodes = useDisposable(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(flat(net.a), 3))
    g.setAttribute('aB', new BufferAttribute(flat(net.b), 3))
    g.setAttribute('aBirth', new BufferAttribute(new Float32Array(net.birth), 1))
    g.setAttribute('aSeed', new BufferAttribute(new Float32Array(net.total).map((_, i) => (i * 0.6180339) % 1), 1))
    g.setAttribute('aBig', new BufferAttribute(new Float32Array(net.total).map((_, i) => (i < net.simple ? 1 : 0)), 1))
    return g
  }, [net])
  const nodeMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: /* glsl */ `
          ${MORPH}
          attribute vec3 aB; attribute float aBirth, aSeed, aBig; uniform float uDpr, uPulse; uniform vec3 uA, uB;
          varying vec3 vColor; varying float vAlpha;
          void main(){
            float on = smoothstep(aBirth - .04, aBirth + .04, uGrow);
            vec4 mv = modelViewMatrix * vec4(place(position, aB, aSeed), 1.);
            gl_Position = projectionMatrix * mv;
            // activations sweep left to right through the layered network
            float wave = pow(max(.5 + .5 * sin(uTime * 2.2 - position.x * 1.1 + aSeed * 2.), 0.), 6.);
            float big = mix(.44, 1., aBig * (1. - uMorph * .62));
            vColor = mix(uA, uB, aSeed) * (1. + wave * uPulse * 1.6);
            vAlpha = on;
            gl_PointSize = on * big * (1. + wave * .35) * 520. / -mv.z * uDpr * .62;
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [uniforms],
  )

  // ── connections ──
  const edges = useDisposable(() => {
    const n = net.edges.length
    const A = new Float32Array(n * 6)
    const B = new Float32Array(n * 6)
    const meta = new Float32Array(n * 8)
    net.edges.forEach(([i, j], k) => {
      ;[i, j].forEach((id, e) => {
        A.set(net.a[id].toArray(), (k * 2 + e) * 3)
        B.set(net.b[id].toArray(), (k * 2 + e) * 3)
        // u along edge, node seed, birth, edge seed
        meta.set([e, (id * 0.6180339) % 1, Math.max(net.birth[i], net.birth[j]), (k * 0.754877) % 1], (k * 2 + e) * 4)
      })
    })
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(A, 3))
    g.setAttribute('aB', new BufferAttribute(B, 3))
    g.setAttribute('aMeta', new BufferAttribute(meta, 4))
    return g
  }, [net])
  const edgeMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: /* glsl */ `
          ${MORPH}
          attribute vec3 aB; attribute vec4 aMeta; varying float vU, vOn, vSeed;
          void main(){
            vU = aMeta.x; vSeed = aMeta.w;
            vOn = smoothstep(aMeta.z + .0, aMeta.z + .12, uGrow);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(place(position, aB, aMeta.y), 1.);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uA, uB; uniform float uTime, uPulse; varying float vU, vOn, vSeed;
          void main(){
            float head = fract(uTime * (.22 + vSeed * .3) + vSeed * 7.);
            float d = vU - head;
            float pulse = smoothstep(.05, 0., abs(d)) + smoothstep(-.28, 0., d) * step(d, 0.) * .4;
            pulse *= step(vSeed, .35 + uPulse * .5) * uPulse;
            vec3 c = mix(uA, uB, vU) * (.2 + pulse * 2.4);
            gl_FragColor = vec4(c, (.28 + pulse) * vOn);
          }`,
      }),
    [uniforms],
  )

  // ── knowledge reaching learners ──
  const learners = useMemo(
    () =>
      Array.from({ length: LEARNERS }, (_, i) => {
        const a = (i / LEARNERS) * Math.PI * 2
        const rad = i % 3 === 0 ? 8.6 : i % 3 === 1 ? 10.6 : 12.6
        return new Vector3(Math.cos(a) * rad, 0.1 - CENTER_Y, Math.sin(a) * rad)
      }),
    [],
  )
  const arcs = useDisposable(() => {
    const SEG = 36
    const pos: number[] = []
    const meta: number[] = []
    learners.forEach((l, i) => {
      const start = l.clone().normalize().multiplyScalar(2.2).setY(0.4)
      const mid = l.clone().multiplyScalar(0.62).setY(2.6 + (i % 4) * 0.5)
      const at = (u: number) =>
        new Vector3()
          .addScaledVector(start, (1 - u) * (1 - u))
          .addScaledVector(mid, 2 * u * (1 - u))
          .addScaledVector(l, u * u)
      for (let k = 0; k < SEG; k++)
        for (const u of [k / SEG, (k + 1) / SEG]) {
          pos.push(...at(u).toArray())
          meta.push(u, i / LEARNERS)
        }
    })
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    g.setAttribute('aMeta', new BufferAttribute(new Float32Array(meta), 2))
    return g
  }, [learners])
  const arcMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: `attribute vec2 aMeta; varying vec2 vM; void main(){ vM = aMeta; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uA, uB; uniform float uTime, uReach; varying vec2 vM;
          void main(){
            float drawn = step(vM.x, uReach * 1.7 - fract(vM.y * 7.) * .7);
            float d = fract(vM.x - uTime * .22 + vM.y * 5.);
            float pulse = smoothstep(.16, 0., d);
            gl_FragColor = vec4(mix(uB, vec3(1.), pulse * .6) * (.4 + pulse * 2.2), drawn * (.22 + pulse));
          }`,
      }),
    [uniforms],
  )
  const beamGeometry = useDisposable(() => new CylinderGeometry(0.16, 0.3, 2.6, 16, 1, true).translate(0, 1.3, 0), [])
  const beamMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform vec3 uB; uniform float uReach; varying vec2 vUv; void main(){ gl_FragColor = vec4(uB * 1.4, pow(max(1. - vUv.y, 0.), 2.2) * .7 * smoothstep(.55, 1., uReach)); }`,
      }),
    [uniforms],
  )
  useLayoutEffect(() => {
    const m = new Matrix4()
    learners.forEach((l, i) => beams.current?.setMatrixAt(i, m.makeTranslation(l.x, l.y, l.z)))
    if (beams.current) beams.current.instanceMatrix.needsUpdate = true
  }, [learners])

  const group = useExhibit('ai', ({ t, time, dt }) => {
    uniforms.uTime.value = time
    uniforms.uDpr.value = dpr
    uniforms.uMorph.value = smooth(0.45, 0.64, t)
    uniforms.uGrow.value = 0.24 * smooth(0.05, 0.2, t) + 0.06 * smooth(0.35, 0.45, t) + 0.72 * smooth(0.47, 0.72, t)
    uniforms.uPulse.value = 0.25 * smooth(0.14, 0.2, t) + 0.75 * smooth(0.34, 0.6, t)
    uniforms.uReach.value = smooth(0.64, 0.84, t)
    if (spin.current) {
      const k = smooth(0.45, 0.62, t)
      spin.current.rotation.y += dt * 0.12 * k
      if (k < 0.01) spin.current.rotation.y = Math.sin(time * 0.15) * 0.14
    }
  })

  return (
    <group ref={group} position={HALL_POSITION.ai}>
      <group position-y={CENTER_Y}>
        <group ref={spin}>
          <lineSegments geometry={edges} material={edgeMaterial} frustumCulled={false} />
          <points geometry={nodes} material={nodeMaterial} frustumCulled={false} />
        </group>
        <lineSegments geometry={arcs} material={arcMaterial} frustumCulled={false} />
        <instancedMesh ref={beams} args={[beamGeometry, beamMaterial, LEARNERS]} frustumCulled={false} />
        <Orbits />
      </group>
    </group>
  )
}

/** Thin instrument rings that frame the network. */
function Orbits() {
  const ref = useRef<Group>(null)
  useFrame((_, dt) => {
    ref.current?.children.forEach((c, i) => (c.rotation.z += dt * 0.05 * (i % 2 ? -1 : 1)))
  })
  return (
    <group ref={ref}>
      {[5.2, 5.6, 6.3].map((r, i) => (
        <mesh key={r} rotation={[Math.PI / 2 + (i - 1) * 0.24, (i - 1) * 0.3, 0]}>
          <torusGeometry args={[r, 0.011, 4, 160, Math.PI * (1.3 + i * 0.3)]} />
          <meshBasicMaterial color={[0.24, 0.52, 1.1]} toneMapped={false} transparent opacity={0.7} />
        </mesh>
      ))}
    </group>
  )
}

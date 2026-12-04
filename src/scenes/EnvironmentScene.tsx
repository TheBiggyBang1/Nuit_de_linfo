/**
 * Exhibition 06. Earth alone in the dark; then one valley, twice. First a dry lakebed among dead
 * trees. After the turn, the same shore: water, grass, an instanced forest of honey locusts, and buildings
 * that grow with it. Life spreads outward from where the visitor stood.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  ShaderMaterial,
  Vector3,
  type Group,
  type Material,
  type Mesh,
} from 'three'
import { Model, ModelBoundary, findByName } from '@/components/three/Model'
import { Planet } from '@/components/three/Planet'
import { Visitor } from '@/components/three/Visitor'
import { ripples } from '@/components/three/Water'
import { HALL_POSITION } from '@/config/world'
import { useAsset, useDisposable, useExhibit, useQuality } from '@/hooks/three'
import { AIR, AIR_GLSL } from '@/lib/air'
import { NOISE, SPRITE_FRAGMENT } from '@/lib/glsl'
import { easeOutBack, rng, smooth } from '@/lib/math'
import { mood } from '@/lib/theme'

const LAKE = { x: 1, z: -1, rx: 17, rz: 10 }
/** How far life has spread when the spread is complete. */
const SPREAD = 130

const lakeDistance = (x: number, z: number) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + 0.1 * Math.sin(x * 0.4 + z * 0.23) + 0.05 * Math.sin(z * 1.1 - x * 0.7)

/** The valley: a lake basin below zero, a gentle shore, hills at the horizon. */
export function landHeight(x: number, z: number) {
  const r = Math.hypot(x, z)
  const shore = smooth(0.82, 1.4, lakeDistance(x, z))
  const gentle = 0.5 + Math.sin(x * 0.13 + 1) * Math.cos(z * 0.11) * 0.5 + Math.sin(x * 0.31 - z * 0.27) * 0.16
  const hills = Math.pow(Math.abs(Math.sin(x * 0.013 + 1.2) * Math.cos(z * 0.011 - 0.4)), 1.2) * 34 * smooth(60, 190, r)
  return -0.75 + shore * (0.75 + gentle) + hills + smooth(30, 80, r) * 1.2
}

type Life = { value: number }

function Ground({ life }: { life: Life }) {
  const geometry = useDisposable(() => {
    const rings = 130
    const seg = 180
    const pos: number[] = []
    const idx: number[] = []
    for (let i = 0; i <= rings; i++)
      for (let j = 0; j <= seg; j++) {
        const rad = Math.pow(i / rings, 2.2) * 420
        const a = (j / seg) * Math.PI * 2
        const x = Math.cos(a) * rad
        const z = Math.sin(a) * rad
        pos.push(x, landHeight(x, z), z)
        if (i < rings && j < seg) {
          const k = i * (seg + 1) + j
          idx.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1)
        }
      }
    const g = new BufferGeometry()
    g.setIndex(idx)
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    return g
  }, [])
  const material = useDisposable(() => {
    const m = new MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.25 })
    m.onBeforeCompile = (s) => {
      s.uniforms.uLife = life
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vLand; uniform float uLife; ${NOISE}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float n = fbm(vec3(vLand.xz * .55, 1.), 4);
          // cracked, dry ground: the borders of a cellular pattern
          vec2 g = vLand.xz * 1.1; vec2 id = floor(g); float d1 = 9., d2 = 9.;
          for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
            vec2 c = id + vec2(i, j); vec2 o = vec2(hash13(vec3(c, 1.)), hash13(vec3(c, 7.)));
            float d = length(g - c - o); if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d); }
          float crack = smoothstep(.0, .09, d2 - d1);
          vec3 dry = mix(vec3(.12, .1, .078), vec3(.27, .225, .17), n) * mix(.3, 1., crack);
          vec3 green = mix(vec3(.035, .11, .03), vec3(.12, .22, .055), smoothstep(.3, .75, n));
          green = mix(green, vec3(.2, .17, .09), smoothstep(.12, -.1, vLand.y));
          float front = uLife * ${SPREAD}. - length(vLand.xz) - n * 5.;
          float alive = smoothstep(0., 2.2, front);
          diffuseColor.rgb = mix(dry, green, alive);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(.5, .9, .35) * smoothstep(1.6, 0., abs(front)) * step(.002, uLife) * step(uLife, .985) * .5;`,
        )
    }
    return m
  }, [])
  return <mesh geometry={geometry} material={material} receiveShadow />
}

function Grass({ life }: { life: Life }) {
  const { particles } = useQuality()
  const uniforms = useMemo(() => ({ ...AIR, uTime: { value: 0 }, uLife: life }), [life])
  const { geometry, count } = useMemo(() => {
    const n = Math.round(30000 * particles)
    const r = rng(60)
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute([-0.028, 0, 0, 0.028, 0, 0, -0.018, 0.5, 0, 0.018, 0.5, 0, 0, 1, 0], 3))
    g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4])
    const off = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      let x = 0
      let z = 0
      do {
        const a = r() * Math.PI * 2
        const rad = Math.pow(r(), 0.75) * 46
        x = Math.cos(a) * rad
        z = Math.sin(a) * rad
      } while (lakeDistance(x, z) < 1.04)
      off.set([x, landHeight(x, z) - 0.02, z, r()], i * 4)
    }
    g.setAttribute('aOff', new InstancedBufferAttribute(off, 4))
    return { geometry: g, count: n }
  }, [particles])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        side: DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec4 aOff; uniform float uTime, uLife; varying float vH, vS; varying vec3 vView;
          void main(){
            float grow = smoothstep(1., 4.5, uLife * ${SPREAD}. - length(aOff.xz) - aOff.w * 3.);
            float h = position.y; vH = h; vS = aOff.w;
            float a = aOff.w * 40.;
            vec3 p = vec3(position.x * cos(a), h * (.28 + aOff.w * .42) * grow, position.x * sin(a));
            float wind = sin(uTime * 1.4 + aOff.x * .5 + aOff.z * .4) + .4 * sin(uTime * 3.1 + aOff.x * 1.7);
            p.xz += vec2(.10, .05) * wind * h * h * grow + vec2(cos(a), sin(a)) * h * h * .1;
            vec4 mv = modelViewMatrix * vec4(p + aOff.xyz, 1.);
            vView = mv.xyz;
            gl_Position = projectionMatrix * mv;
            if (grow < .01) gl_Position = vec4(2., 2., 2., 1.);
          }`,
        fragmentShader: /* glsl */ `
          ${AIR_GLSL}
          varying float vH, vS; varying vec3 vView;
          void main(){
            vec3 c = mix(vec3(.012, .05, .014), mix(vec3(.11, .26, .045), vec3(.3, .33, .08), vS), vH);
            // blades glow where the low sun shines through them
            vec3 d = normalize(airWorld(vView));
            c = c * (.4 + vH * .6) * (airMid + airHorizon) * .9 + airSunColor * c * vH * (.35 + 2.2 * pow(max(dot(d, airSun), 0.), 5.));
            gl_FragColor = vec4(airApply(c, vView), 1.);
          }`,
      }),
    [uniforms],
  )
  const ref = useRef<InstancedMesh>(null)
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
    if (ref.current) ref.current.visible = life.value > 0.01
  })
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />
}

// ── forest ────────────────────────────────────────────────────────────────────
interface Part {
  geometry: BufferGeometry
  material: Material
  matrix: Matrix4
}

/** Keeps one leaf in `keep`, enlarged about its own centre, so the canopy stays full. */
function thinLeaves(source: BufferGeometry, keep: number, grow: number): BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source.clone()
  const p = g.getAttribute('position')
  const n = g.getAttribute('normal')
  const pos: number[] = []
  const nor: number[] = []
  // leaves are two-triangle quads
  for (let i = 0; i + 5 < p.count; i += 6 * keep) {
    let cx = 0
    let cy = 0
    let cz = 0
    for (let k = 0; k < 6; k++) {
      cx += p.getX(i + k) / 6
      cy += p.getY(i + k) / 6
      cz += p.getZ(i + k) / 6
    }
    for (let k = 0; k < 6; k++) {
      pos.push(cx + (p.getX(i + k) - cx) * grow, cy + (p.getY(i + k) - cy) * grow, cz + (p.getZ(i + k) - cz) * grow)
      nor.push(n.getX(i + k), n.getY(i + k), n.getZ(i + k))
    }
  }
  g.dispose()
  const out = new BufferGeometry()
  out.setAttribute('position', new Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  return out
}

function Forest({ life }: { life: Life }) {
  const { trees, fullTrees } = useQuality()
  const { scene } = useAsset('tree')
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true)
    const inverse = scene.matrixWorld.clone().invert()
    const full: Part[] = []
    const lod: Part[] = []
    scene.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const material = mesh.material as Material
      const matrix = inverse.clone().multiply(mesh.matrixWorld)
      // the locust brings its own lighter copy
      if (/_far$/.test(mesh.name)) {
        lod.push({ geometry: mesh.geometry, material, matrix })
        return
      }
      full.push({ geometry: mesh.geometry, material, matrix })
      if (scene.getObjectByName('leaf_far')) return
      if (/leaf|leaves|canopy/i.test(material.name)) lod.push({ geometry: thinLeaves(mesh.geometry, 4, 1.95), material, matrix })
      else if (/bark/i.test(material.name)) lod.push({ geometry: mesh.geometry, material, matrix })
    })
    return { full, lod }
  }, [scene])
  const plan = useMemo(() => {
    const r = rng(1848)
    const list: { x: number; z: number; s: number; yaw: number; d: number }[] = []
    let guard = 0
    while (list.length < trees && guard++ < 8000) {
      const a = r() * Math.PI * 2
      const rad = 14 + r() * 44
      const x = Math.cos(a) * rad
      const z = Math.sin(a) * rad * 0.9 - 6
      // open water, and a clear line of sight from the shore
      if (lakeDistance(x, z) < 1.25) continue
      if (z > 2 && Math.abs(x) < 13) continue
      if (list.some((t) => Math.hypot(t.x - x, t.z - z) < 2.6)) continue
      list.push({ x, z, s: 1.7 + r() * 1.2, yaw: r() * 6.28, d: Math.hypot(x, z) })
    }
    return list.sort((p, q) => p.d - q.d)
  }, [trees])
  const near = plan.slice(0, fullTrees)
  const far = plan.slice(fullTrees)
  return (
    <>
      {near.length > 0 && parts.full.map((p, i) => <TreeLayer key={`f${i}`} part={p} plan={near} life={life} />)}
      {parts.lod.map((p, i) => (
        <TreeLayer key={`l${i}`} part={p} plan={far} life={life} />
      ))}
    </>
  )
}

function TreeLayer({ part, plan, life }: { part: Part; plan: { x: number; z: number; s: number; yaw: number; d: number }[]; life: Life }) {
  const ref = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const last = useRef(-1)
  useFrame(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.visible = life.value > 0.05
    // matrices only change while the forest is growing
    if (Math.abs(life.value - last.current) < 0.0005) return
    last.current = life.value
    plan.forEach((t, i) => {
      const k = easeOutBack(smooth(0, 14, life.value * SPREAD - t.d))
      dummy.position.set(t.x, landHeight(t.x, t.z) - 0.05, t.z)
      dummy.rotation.y = t.yaw
      dummy.scale.setScalar(Math.max(0.0001, t.s * k))
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix.multiply(part.matrix))
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[part.geometry, part.material, plan.length]} castShadow receiveShadow frustumCulled={false} dispose={null} />
}

// ── living architecture ───────────────────────────────────────────────────────
const TOWERS = [
  { x: -30, z: -62, r: 1.9, floors: 11, s: 3 },
  { x: -10, z: -80, r: 2.3, floors: 17, s: 3.2 },
  { x: 17, z: -74, r: 2, floors: 13, s: 3 },
  { x: 38, z: -60, r: 1.7, floors: 8, s: 2.8 },
] as const

function Towers({ life }: { life: Life }) {
  const roots = useRef<(Group | null)[]>([])
  const slab = useDisposable(() => new MeshStandardMaterial({ color: '#f1ebe0', roughness: 0.55 }), [])
  const core = useDisposable(() => new MeshStandardMaterial({ color: '#2d4a52', metalness: 0.5, roughness: 0.15, emissive: '#ffcf8f', emissiveIntensity: 0.55, envMapIntensity: 1.6 }), [])
  const leaf = useDisposable(() => new MeshStandardMaterial({ color: '#3f8a3c', roughness: 0.9, flatShading: true }), [])
  const bush = useDisposable(() => new IcosahedronGeometry(1, 0), [])
  const greens = useRef<(InstancedMesh | null)[]>([])
  const plans = useMemo(() => {
    const r = rng(404)
    return TOWERS.map((t) =>
      Array.from({ length: t.floors * 8 }, (_, i) => {
        const f = Math.floor(i / 8)
        const a = r() * Math.PI * 2
        const rad = radiusAt(t, f) * (0.92 + r() * 0.1)
        return { x: Math.cos(a) * rad, y: f * 0.78 + 0.52 + r() * 0.1, z: Math.sin(a) * rad, s: 0.13 + r() * 0.2 }
      }),
    )
  }, [])
  useLayoutEffect(() => {
    const d = new Object3D()
    plans.forEach((plan, i) => {
      const mesh = greens.current[i]
      plan.forEach((p, k) => {
        d.position.set(p.x, p.y, p.z)
        d.scale.set(p.s, p.s * 0.8, p.s)
        d.rotation.set(k, k * 2, 0)
        d.updateMatrix()
        mesh?.setMatrixAt(k, d.matrix)
      })
      if (mesh) {
        mesh.instanceMatrix.needsUpdate = true
        mesh.computeBoundingSphere()
      }
    })
  }, [plans])
  useFrame(() => {
    roots.current.forEach((g, i) => {
      if (!g) return
      const k = smooth(0.45 + i * 0.05, 0.85 + i * 0.05, life.value)
      g.visible = k > 0.005
      g.scale.set(0.6 + 0.4 * k, Math.max(0.001, k), 0.6 + 0.4 * k).multiplyScalar(TOWERS[i].s)
    })
  })
  return (
    <>
      {TOWERS.map((t, i) => (
        <group key={i} ref={(g) => void (roots.current[i] = g)} position={[t.x, landHeight(t.x, t.z) - 0.2, t.z]}>
          {Array.from({ length: t.floors }, (_, f) => (
            <group key={f} position-y={f * 0.78}>
              <mesh material={core} position-y={0.18} castShadow>
                <cylinderGeometry args={[radiusAt(t, f) * 0.78, radiusAt(t, f) * 0.78, 0.62, 28]} />
              </mesh>
              <mesh material={slab} position-y={0.5} castShadow receiveShadow>
                <cylinderGeometry args={[radiusAt(t, f), radiusAt(t, f) * 0.94, 0.14, 36]} />
              </mesh>
            </group>
          ))}
          <instancedMesh ref={(m) => void (greens.current[i] = m)} args={[bush, leaf, t.floors * 8]} castShadow />
        </group>
      ))}
    </>
  )
}
const radiusAt = (t: { r: number; floors: number }, f: number) => t.r * (0.74 + 0.26 * Math.sin((f / t.floors) * 5 + t.r)) * (1 - (f / t.floors) * 0.35)

// ── light and wings ───────────────────────────────────────────────────────────
function Pollen({ life }: { life: Life }) {
  const { particles } = useQuality()
  const dpr = useThree((s) => s.viewport.dpr)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uLife: life, uDpr: { value: 1 } }), [life])
  const geometry = useDisposable(() => {
    const n = Math.round(420 * particles)
    const r = rng(9)
    const seed = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) seed.set([r(), r(), r(), r()], i * 4)
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 4))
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
          attribute vec4 aSeed; uniform float uTime, uLife, uDpr; varying vec3 vColor; varying float vAlpha;
          void main(){
            float a = aSeed.x * 6.28 + uTime * .04, r = 2. + aSeed.y * 26.;
            float y = fract(aSeed.z + uTime * (.012 + aSeed.w * .02));
            vec3 p = vec3(cos(a) * r, .4 + y * 8., sin(a) * r) + vec3(sin(uTime * .6 + aSeed.w * 30.), 0., cos(uTime * .5 + aSeed.w * 20.)) * .6;
            vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
            vColor = mix(vec3(1.2, .95, .5), vec3(.6, 1.2, .7), aSeed.w);
            vAlpha = smoothstep(.4, .9, uLife) * smoothstep(0., .15, y) * smoothstep(1., .6, y) * .8;
            gl_PointSize = (.5 + aSeed.y) * 46. / -mv.z * uDpr;
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [uniforms],
  )
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
    uniforms.uDpr.value = dpr
  })
  return <points geometry={geometry} material={material} frustumCulled={false} />
}

function Birds({ life }: { life: Life }) {
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uLife: life }), [life])
  const N = 18
  const geometry = useDisposable(() => {
    const pos: number[] = []
    const seed: number[] = []
    const r = rng(3)
    for (let i = 0; i < N; i++) {
      const s = [r(), r(), r()]
      for (const side of [-1, 1]) {
        pos.push(0, 0, 0.28, 0, 0, -0.2, side * 0.75, 0, -0.06)
        for (let k = 0; k < 3; k++) seed.push(...s)
      }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new Float32BufferAttribute(seed, 3))
    return g
  }, [])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        side: DoubleSide,
        transparent: true,
        vertexShader: /* glsl */ `
          attribute vec3 aSeed; uniform float uTime, uLife;
          void main(){
            float a = uTime * (.16 + aSeed.x * .06) + aSeed.y * 1.4;
            float R = 26. + aSeed.z * 12.;
            vec3 p = position * .55; p.y += abs(position.x) * sin(uTime * 7. + aSeed.x * 20.) * .45;
            float c = cos(-a), s = sin(-a);
            p.xz = mat2(c, -s, s, c) * p.xz;
            p += vec3(cos(a) * R, 17. + aSeed.x * 7. + sin(uTime * .5 + aSeed.y * 9.) * 1.4, sin(a) * R - 26.);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
          }`,
        fragmentShader: `uniform float uLife; void main(){ gl_FragColor = vec4(vec3(.05, .07, .07), smoothstep(.65, .9, uLife) * .9); }`,
      }),
    [uniforms],
  )
  useFrame(({ clock }) => (uniforms.uTime.value = clock.elapsedTime))
  return <mesh geometry={geometry} material={material} frustumCulled={false} />
}

const MILLS = [
  [-52, -84],
  [56, -92],
  [70, -52],
] as const

/** What the drought left standing. */
function DeadTrees() {
  const { scene } = useAsset('tree')
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true)
    const inverse = scene.matrixWorld.clone().invert()
    const list: { geometry: BufferGeometry; matrix: Matrix4; far: boolean }[] = []
    scene.traverse((o) => {
      const mesh = o as Mesh
      if (mesh.isMesh && /bark|trunk|branch/i.test((mesh.material as Material).name)) list.push({ geometry: mesh.geometry, matrix: inverse.clone().multiply(mesh.matrixWorld), far: /_far$/.test(mesh.name) })
    })
    // only the nearest tree needs every twig, when there is a lighter copy
    const lighter = list.some((p) => p.far)
    return list.map((p) => ({ ...p, from: p.far ? 1 : 0, to: lighter && !p.far ? 1 : Infinity }))
  }, [scene])
  const material = useDisposable(() => new MeshStandardMaterial({ color: '#2b241d', roughness: 1 }), [])
  const plan = useMemo(() => {
    const r = rng(1930)
    const list = [{ x: -5.4, z: 3.4, s: 2.1, yaw: 1, lean: 0.08 }]
    while (list.length < 34) {
      const a = r() * 6.28
      const rad = 15 + r() * 55
      const x = Math.cos(a) * rad
      const z = Math.sin(a) * rad - 10
      if (z > 4 && Math.abs(x) < 10) continue
      list.push({ x, z, s: 1.4 + r() * 1.1, yaw: r() * 6, lean: (r() - 0.5) * 0.3 })
    }
    return list
  }, [])
  const refs = useRef<(InstancedMesh | null)[]>([])
  useLayoutEffect(() => {
    const d = new Object3D()
    const m = new Matrix4()
    parts.forEach((p, k) => {
      plan.slice(p.from, p.to).forEach((t, i) => {
        d.position.set(t.x, landHeight(t.x, t.z) - 0.1, t.z)
        d.rotation.set(t.lean, t.yaw, t.lean * 0.6)
        d.scale.setScalar(t.s)
        d.updateMatrix()
        refs.current[k]?.setMatrixAt(i, m.multiplyMatrices(d.matrix, p.matrix))
      })
      const mesh = refs.current[k]
      if (mesh) mesh.instanceMatrix.needsUpdate = true
    })
  }, [parts, plan])
  return parts.map((p, k) => (
    <instancedMesh key={k} ref={(x) => void (refs.current[k] = x)} args={[p.geometry, material, plan.slice(p.from, p.to).length]} castShadow frustumCulled={false} dispose={null} />
  ))
}

/** Thousands of crowns that only ever read as silhouettes in the haze. */
function DistantForest({ life }: { life: Life }) {
  const { trees } = useQuality()
  const COUNT = trees * 9
  const geometry = useDisposable(() => {
    const g = new IcosahedronGeometry(1, 2)
    const p = g.getAttribute('position')
    const r = rng(8)
    const v = new Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const n = 0.86 + 0.22 * Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 8 + v.y * 3) + r() * 0.1
      p.setXYZ(i, v.x * n, v.y * 1.75 * n + 1.6, v.z * n)
    }
    g.computeVertexNormals()
    return g
  }, [])
  const material = useDisposable(() => new MeshStandardMaterial({ color: '#3f5a2a', roughness: 1, flatShading: true, envMapIntensity: 0.2 }), [])
  const plan = useMemo(() => {
    const r = rng(66)
    return Array.from({ length: COUNT }, () => {
      const a = r() * Math.PI * 2
      const rad = 56 + Math.pow(r(), 0.8) * 120
      return { x: Math.cos(a) * rad, z: Math.sin(a) * rad, s: 2.2 + r() * 2, yaw: r() * 6, d: rad }
    }).filter((t) => !TOWERS.some((k) => Math.hypot(k.x - t.x, k.z - t.z) < 11))
  }, [COUNT])
  const ref = useRef<InstancedMesh>(null)
  const last = useRef(-1)
  const dummy = useMemo(() => new Object3D(), [])
  useFrame(() => {
    const m = ref.current
    if (!m) return
    m.visible = life.value > 0.3
    if (Math.abs(life.value - last.current) < 0.0005) return
    last.current = life.value
    plan.forEach((t, i) => {
      const k = smooth(0, 30, life.value * SPREAD * 1.5 - t.d)
      dummy.position.set(t.x, landHeight(t.x, t.z) - 0.4, t.z)
      dummy.rotation.y = t.yaw
      dummy.scale.setScalar(Math.max(0.0001, t.s * k))
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, plan.length]} frustumCulled={false} />
}

export function EnvironmentScene() {
  const earth = useRef<Group>(null)
  const valley = useRef<Group>(null)
  const dry = useRef<Group>(null)
  const alive = useRef<Group>(null)
  const rotors = useRef<Object3D[]>([])
  const life = useMemo<Life>(() => ({ value: 0 }), [])

  const group = useExhibit('environment', ({ t, dt, act }) => {
    life.value = act < 2 ? 0 : 0.16 + 0.84 * smooth(0.53, 0.74, t)
    if (earth.current) earth.current.visible = act === 0
    if (valley.current) valley.current.visible = act > 0
    if (dry.current) dry.current.visible = act === 1
    if (alive.current) alive.current.visible = act === 2
    rotors.current.forEach((r) => (r.rotation.y += dt * 0.9))
    ripples.at.set(LAKE.x, LAKE.z)
    ripples.strength = 0.02
    mood.focusSize = 44
    mood.focus.z -= 8
  })

  return (
    <group ref={group} position={HALL_POSITION.environment}>
      <group ref={earth}>
        <Planet id="earth" radius={11} spin={0.05} atmosphere="#5fb0ff" light={1.7} sun={[-0.8, 0.28, 0.34]} />
      </group>
      <group ref={valley}>
        <Ground life={life} />
        <group ref={dry}>
          <ModelBoundary fallback={null}>
            <Suspense fallback={null}>
              <DeadTrees />
            </Suspense>
          </ModelBoundary>
          <Visitor look={3} position={[1.5, landHeight(1.5, 5), 5]} />
        </group>
        <group ref={alive}>
          <Grass life={life} />
          <ModelBoundary fallback={null}>
            <Suspense fallback={null}>
              <Forest life={life} />
            </Suspense>
          </ModelBoundary>
          <DistantForest life={life} />
          <Towers life={life} />
          {MILLS.map(([x, z], i) => (
            <group key={i} position={[x, landHeight(x, z) - 0.2, z]} scale={3.2}>
              <Model
                id="turbine"
                onModel={(root) => {
                  const rotor = findByName(root, 'Rotor')
                  if (rotor) rotors.current[i] = rotor
                }}
              />
            </group>
          ))}
          <Pollen life={life} />
          <Birds life={life} />
          <Visitor position={[-3.2, landHeight(-3.2, 10.6), 10.6]} rotation-y={0.1} />
          <Visitor look={1} position={[-2.5, landHeight(-2.5, 10.9), 10.9]} scale={0.96} />
          <Visitor look={2} position={[-1.8, landHeight(-1.8, 10.7), 10.7]} rotation-y={-0.1} scale={0.98} />
        </group>
      </group>
    </group>
  )
}

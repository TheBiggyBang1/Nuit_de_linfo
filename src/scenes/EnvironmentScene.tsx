/**
 * Exhibition 06. Earth hangs alone over barren ground. Time turns, and life spreads outward
 * from the centre: grass, an instanced birch forest, water, and architecture that grows with it.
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
  type Group,
  type Material,
  type Mesh,
} from 'three'
import { Model, ModelBoundary, findByName } from '@/components/three/Model'
import { Planet } from '@/components/three/Planet'
import { HALL_POSITION } from '@/config/world'
import { useAsset, useDisposable, useExhibit, useQuality } from '@/hooks/three'
import { NOISE, SPRITE_FRAGMENT } from '@/lib/glsl'
import { easeOutBack, lerp, rng, smooth } from '@/lib/math'

const RADIUS = 26
const POND = { x: 5.2, z: 6.2, r: 3.4 }

export function landHeight(x: number, z: number) {
  const r = Math.hypot(x, z)
  const hills = Math.sin(x * 0.21 + 1) * Math.cos(z * 0.19) * 0.9 + Math.sin(x * 0.47 - z * 0.38) * 0.22
  let y = hills * smooth(5, 14, r) + Math.max(0, (r - 15) / 10) * 1.6
  y -= 0.75 * (1 - smooth(POND.r * 0.55, POND.r * 1.25, Math.hypot(x - POND.x, z - POND.z)))
  // keep the visitor's line of sight low at the entrance
  if (z > 8) y *= 1 - 0.75 * smooth(8, 16, z)
  return y
}

type Life = { value: number }

function Ground({ life }: { life: Life }) {
  const geometry = useDisposable(() => {
    const rings = 64
    const seg = 128
    const pos: number[] = []
    const idx: number[] = []
    for (let i = 0; i <= rings; i++)
      for (let j = 0; j <= seg; j++) {
        const rad = (i / rings) * RADIUS
        const a = (j / seg) * Math.PI * 2
        const x = Math.cos(a) * rad
        const z = Math.sin(a) * rad
        pos.push(x, landHeight(x, z) - Math.pow(smooth(RADIUS - 2.5, RADIUS, rad), 2) * 4, z)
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
          vec3 dry = mix(vec3(.10, .085, .07), vec3(.2, .165, .13), n) * mix(.3, 1., crack);
          vec3 green = mix(vec3(.035, .11, .03), vec3(.12, .22, .055), smoothstep(.3, .75, n));
          green = mix(green, vec3(.2, .17, .09), smoothstep(-.25, -.5, vLand.y));
          float front = uLife * 34. - length(vLand.xz) - n * 3.;
          float alive = smoothstep(0., 2.2, front);
          diffuseColor.rgb = mix(dry, green, alive);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(.35, 1.1, .55) * smoothstep(1.1, 0., abs(front)) * step(.002, uLife) * step(uLife, .985) * .8;`,
        )
    }
    return m
  }, [])
  return <mesh geometry={geometry} material={material} receiveShadow />
}

function Grass({ life }: { life: Life }) {
  const { particles } = useQuality()
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uLife: life }), [life])
  const { geometry, count } = useMemo(() => {
    const n = Math.round(9000 * particles)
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
        const rad = Math.sqrt(r()) * 22
        x = Math.cos(a) * rad
        z = Math.sin(a) * rad
      } while (Math.hypot(x - POND.x, z - POND.z) < POND.r * 1.05)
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
          attribute vec4 aOff; uniform float uTime, uLife; varying float vH; varying float vS; varying float vFog;
          void main(){
            float grow = smoothstep(1., 4.5, uLife * 34. - length(aOff.xz) - aOff.w * 2.);
            float h = position.y; vH = h; vS = aOff.w;
            float a = aOff.w * 40.;
            vec3 p = vec3(position.x * cos(a), h * (.28 + aOff.w * .42) * grow, position.x * sin(a));
            float wind = sin(uTime * 1.4 + aOff.x * .5 + aOff.z * .4) + .4 * sin(uTime * 3.1 + aOff.x * 1.7);
            p.xz += vec2(.10, .05) * wind * h * h * grow + vec2(cos(a), sin(a)) * h * h * .1;
            vec4 mv = modelViewMatrix * vec4(p + aOff.xyz, 1.);
            vFog = exp(-mv.z * mv.z * .000169);
            gl_Position = projectionMatrix * mv;
            if (grow < .01) gl_Position = vec4(2., 2., 2., 1.);
          }`,
        fragmentShader: /* glsl */ `
          varying float vH, vS, vFog;
          void main(){
            vec3 c = mix(vec3(.012, .05, .014), mix(vec3(.11, .26, .045), vec3(.3, .33, .08), vS), vH);
            gl_FragColor = vec4(c * (.55 + vH * .75) * mix(.4, 1., vFog), 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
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

// ── birch forest ──────────────────────────────────────────────────────────────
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
  const { scene } = useAsset('birch')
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
      full.push({ geometry: mesh.geometry, material, matrix })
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
      const rad = 7 + Math.sqrt(r()) * 16.5
      const x = Math.cos(a) * rad
      const z = Math.sin(a) * rad
      // a clearing for the camera, the pond and the towers
      if (z > 5 && Math.abs(x) < 4 + z * 0.35) continue
      if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 1.2) continue
      if (TOWERS.some((t) => Math.hypot(x - t.x, z - t.z) < t.r + 1.6)) continue
      if (list.some((t) => Math.hypot(t.x - x, t.z - z) < 1.5)) continue
      list.push({ x, z, s: 0.75 + r() * 0.7, yaw: r() * 6.28, d: rad })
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
    mesh.visible = life.value > 0.1
    // matrices only change while the forest is growing
    if (Math.abs(life.value - last.current) < 0.0005) return
    last.current = life.value
    plan.forEach((t, i) => {
      const k = easeOutBack(smooth(0, 9, life.value * 36 - t.d))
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
  { x: -8.5, z: -9.5, r: 1.9, floors: 11 },
  { x: -3.2, z: -13.5, r: 2.3, floors: 15 },
  { x: 4.2, z: -12, r: 2, floors: 12 },
  { x: 10, z: -8.6, r: 1.7, floors: 8 },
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
      g.scale.set(0.6 + 0.4 * k, Math.max(0.001, k), 0.6 + 0.4 * k)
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

// ── water, light and wings ────────────────────────────────────────────────────
function Pond({ life }: { life: Life }) {
  const ref = useRef<Mesh>(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uLife: life }), [life])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        vertexShader: `varying vec3 vP; varying vec3 vV; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          ${NOISE}
          uniform float uTime, uLife; varying vec3 vP; varying vec3 vV;
          void main(){
            vec2 p = vP.xy;
            float a = vnoise(vec3(p * 2.2, uTime * .5)), b = vnoise(vec3(p * 2.2 + 5., uTime * .6));
            vec3 n = normalize(vec3((a - .5) * .5, 1., (b - .5) * .5));
            float f = pow(max(1. - max(dot(n, vV), 0.), 0.), 3.);
            vec3 c = mix(vec3(.012, .12, .13), vec3(.62, .52, .34), f);
            c += vec3(.16, .3, .3) * smoothstep(.62, .8, vnoise(vec3(p * vec2(1.4, 5.) + uTime * .3, uTime * .4))) * .5;
            vec3 h = normalize(normalize(vec3(.45, .75, .5)) + vV);
            c += vec3(1., .85, .6) * pow(max(dot(n, h), 0.), 180.) * 1.6;
            gl_FragColor = vec4(c, .92 * smoothstep(.15, .4, uLife));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [uniforms],
  )
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
    if (ref.current) ref.current.visible = life.value > 0.15
  })
  return (
    <mesh ref={ref} material={material} rotation-x={-Math.PI / 2} position={[POND.x, landHeight(POND.x, POND.z) + 0.42, POND.z]}>
      <circleGeometry args={[POND.r * 1.02, 64]} />
    </mesh>
  )
}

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
            float a = aSeed.x * 6.28 + uTime * .04, r = 2. + aSeed.y * 17.;
            float y = fract(aSeed.z + uTime * (.012 + aSeed.w * .02));
            vec3 p = vec3(cos(a) * r, .4 + y * 8., sin(a) * r) + vec3(sin(uTime * .6 + aSeed.w * 30.), 0., cos(uTime * .5 + aSeed.w * 20.)) * .6;
            vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
            vColor = mix(vec3(1.2, .95, .5), vec3(.6, 1.2, .7), aSeed.w);
            vAlpha = smoothstep(.4, .9, uLife) * smoothstep(0., .15, y) * smoothstep(1., .6, y) * .8;
            gl_PointSize = (.5 + aSeed.y) * 60. / -mv.z * uDpr;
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
            float R = 13. + aSeed.z * 5.;
            vec3 p = position * .55; p.y += abs(position.x) * sin(uTime * 7. + aSeed.x * 20.) * .45;
            float c = cos(-a), s = sin(-a);
            p.xz = mat2(c, -s, s, c) * p.xz;
            p += vec3(cos(a) * R, 10. + aSeed.x * 4. + sin(uTime * .5 + aSeed.y * 9.) * .7, sin(a) * R - 5.);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
          }`,
        fragmentShader: `uniform float uLife; void main(){ gl_FragColor = vec4(vec3(.82, .88, .86), smoothstep(.65, .9, uLife) * .9); }`,
      }),
    [uniforms],
  )
  useFrame(({ clock }) => (uniforms.uTime.value = clock.elapsedTime))
  return <mesh geometry={geometry} material={material} frustumCulled={false} />
}

const MILLS = [
  [-15, -10],
  [14.5, -14],
  [17, -3],
] as const

export function EnvironmentScene() {
  const earth = useRef<Group>(null)
  const mills = useRef<(Group | null)[]>([])
  const rotors = useRef<Object3D[]>([])
  const sun = useRef<Mesh>(null)
  const life = useMemo<Life>(() => ({ value: 0 }), [])
  const halo = useRef(1)

  const group = useExhibit('environment', ({ t, dt, active }) => {
    life.value = smooth(0.46, 0.8, t)
    const leave = smooth(0.46, 0.6, t)
    if (earth.current) {
      const k = smooth(0.0, 0.12, t)
      earth.current.position.set(0, lerp(7.4, 26, leave), lerp(0, -34, leave))
      earth.current.scale.setScalar(0.6 + 0.4 * k)
      earth.current.visible = leave < 0.995
    }
    halo.current = 1 - leave
    mills.current.forEach((g, i) => {
      const k = smooth(0.62 + i * 0.03, 0.78 + i * 0.03, t)
      if (!g) return
      g.visible = k > 0.005
      g.scale.setScalar(Math.max(0.001, k * 1.15))
    })
    rotors.current.forEach((r) => (r.rotation.y += dt * 1.3))
    if (sun.current) {
      sun.current.position.set(-16, lerp(-8, 11, smooth(0.5, 0.8, t)), -70)
      sun.current.visible = active && t > 0.5
    }
  })

  return (
    <group ref={group} position={HALL_POSITION.environment}>
      <group position-y={0.06}>
        <Ground life={life} />
        <Grass life={life} />
        <ModelBoundary fallback={null}>
          <Suspense fallback={null}>
            <Forest life={life} />
          </Suspense>
        </ModelBoundary>
        <Towers life={life} />
        <Pond life={life} />
        {MILLS.map(([x, z], i) => (
          <group key={i} ref={(g) => void (mills.current[i] = g)} position={[x, landHeight(x, z) - 0.2, z]}>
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
      </group>
      <group ref={earth}>
        <Planet id="earth" radius={3.5} spin={0.08} atmosphere="#5fb0ff" glow={() => halo.current} />
      </group>
      <mesh ref={sun}>
        <sphereGeometry args={[4, 32, 24]} />
        <meshBasicMaterial color={[3, 2.3, 1.4]} toneMapped={false} fog={false} />
      </mesh>
    </group>
  )
}


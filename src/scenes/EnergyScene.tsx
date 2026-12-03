/**
 * Exhibition 04. Wind and sun share the hall, then make room for a fusion torus that rises
 * from the dais and feeds a city along the horizon.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  InstancedMesh,
  MeshStandardMaterial,
  NearestFilter,
  Object3D,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  TorusGeometry,
  type Group,
  type Mesh,
} from 'three'
import { Model, findByName } from '@/components/three/Model'
import { HALL_POSITION } from '@/config/world'
import { useDisposable, useExhibit, useQuality } from '@/hooks/three'
import { NOISE, SPRITE_FRAGMENT } from '@/lib/glsl'
import { lerp, rng, smooth } from '@/lib/math'

const TURBINES = [
  { from: [-4.6, -2.2], to: [-13.4, -4.5] },
  { from: [0.4, -5.2], to: [-9.5, -12] },
  { from: [5, -1.4], to: [13, -6] },
] as const

const R = 3.7
const REACTOR_Y = 4.5

// ── solar field ───────────────────────────────────────────────────────────────
function panelTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#071b45'
  g.fillRect(0, 0, 256, 256)
  for (let x = 0; x < 6; x++)
    for (let y = 0; y < 6; y++) {
      const grad = g.createLinearGradient(x * 43, y * 43, x * 43 + 40, y * 43 + 40)
      grad.addColorStop(0, '#16408f')
      grad.addColorStop(1, '#0a2355')
      g.fillStyle = grad
      g.fillRect(x * 43 + 2, y * 43 + 2, 39, 39)
      g.strokeStyle = 'rgba(190,215,255,.35)'
      g.lineWidth = 1
      for (const k of [13, 26]) g.strokeRect(x * 43 + 2 + k, y * 43 + 2, 0.5, 39)
    }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}

const PANELS = Array.from({ length: 22 }, (_, i) => {
  const side = i % 2 ? 1 : -1
  const row = Math.floor(i / 2) % 2
  const k = Math.floor(i / 4) / 5
  const a = lerp(-0.72, 0.98, k)
  const rad = 8.9 + row * 2.6
  return { x: Math.cos(a) * rad * side, z: Math.sin(a) * rad, delay: i / 22 }
})

function SolarField({ progress, sunX }: { progress: () => number; sunX: () => number }) {
  const panels = useRef<InstancedMesh>(null)
  const posts = useRef<InstancedMesh>(null)
  const texture = useDisposable(panelTexture, [])
  const dummy = useMemo(() => new Object3D(), [])
  useFrame(() => {
    const k = progress()
    if (!panels.current || !posts.current) return
    panels.current.visible = posts.current.visible = k > 0.01
    if (k <= 0.01) return
    PANELS.forEach((p, i) => {
      const s = smooth(p.delay * 0.6, 0.4 + p.delay * 0.6, k)
      dummy.position.set(p.x, 1.25 * s, p.z)
      dummy.rotation.set(-0.72, Math.PI + sunX() * 0.7, 0, 'YXZ')
      dummy.scale.setScalar(Math.max(0.001, s))
      dummy.updateMatrix()
      panels.current!.setMatrixAt(i, dummy.matrix)
      dummy.position.set(p.x, 0.6 * s, p.z)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      posts.current!.setMatrixAt(i, dummy.matrix)
    })
    panels.current.instanceMatrix.needsUpdate = posts.current.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={panels} args={[undefined, undefined, PANELS.length]} castShadow frustumCulled={false}>
        <boxGeometry args={[2.3, 0.07, 1.6]} />
        <meshStandardMaterial map={texture} metalness={0.5} roughness={0.22} envMapIntensity={1.6} emissive="#123a8f" emissiveIntensity={0.35} emissiveMap={texture} />
      </instancedMesh>
      <instancedMesh ref={posts} args={[undefined, undefined, PANELS.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.06, 0.09, 1.2, 8]} />
        <meshStandardMaterial color="#8c93a3" metalness={0.8} roughness={0.4} />
      </instancedMesh>
    </>
  )
}

// ── fusion reactor ────────────────────────────────────────────────────────────
function Reactor({ progress, ignition }: { progress: () => number; ignition: () => number }) {
  const { particles } = useQuality()
  const dpr = useThree((s) => s.viewport.dpr)
  const root = useRef<Group>(null)
  const coils = useRef<InstancedMesh>(null)
  const cage = useRef<Group>(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uPower: { value: 0 }, uDpr: { value: 1 } }), [])

  const plasma = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: /* glsl */ `
          varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
          uniform float uTime, uPower; ${NOISE}
          void main(){
            vUv = uv;
            float n = vnoise(vec3(uv.x * 34. - uTime * 2.2, uv.y * 5., uTime));
            vec3 p = position + normal * (n - .5) * .24 * uPower;
            vP = p; vec4 mv = modelViewMatrix * vec4(p, 1.);
            vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          ${NOISE}
          uniform float uTime, uPower; varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
          void main(){
            float flow = fbm(vec3(vUv.x * 40. - uTime * 3.4, vUv.y * 6. + vUv.x * 12., uTime * .5), 4);
            float rim = pow(max(1. - abs(dot(normalize(vN), normalize(vV))), 0.), 1.5);
            vec3 hot = mix(vec3(.25, .55, 1.6), vec3(1.9, .85, .35), smoothstep(.35, .7, flow));
            hot = mix(hot, vec3(1.5, .55, 1.3), rim * .6);
            float a = (.22 + flow * flow * 1.2 + rim * .7) * uPower;
            gl_FragColor = vec4(hot * a * 1.35, a);
          }`,
      }),
    [uniforms],
  )

  const ions = useDisposable(() => {
    const n = Math.round(1500 * particles)
    const r = rng(2046)
    const seed = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) seed.set([r(), r(), r(), r()], i * 4)
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 4))
    return g
  }, [particles])
  const ionMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; uniform float uTime, uPower, uDpr; varying vec3 vColor; varying float vAlpha;
          void main(){
            float a = aSeed.x * 6.2832 + uTime * (.9 + aSeed.y * 1.1);
            float b = aSeed.z * 6.2832 + uTime * 2.4 + a * 3.;
            float r = .25 + aSeed.w * .95;
            vec3 p = vec3(cos(a) * (${R.toFixed(1)} + cos(b) * r), sin(b) * r * 1.15, sin(a) * (${R.toFixed(1)} + cos(b) * r));
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            gl_Position = projectionMatrix * mv;
            vColor = mix(vec3(.35, .65, 1.4), vec3(1.5, .8, .4), aSeed.y);
            vAlpha = uPower * (.3 + .7 * aSeed.w);
            gl_PointSize = (.4 + aSeed.y * .7) * 95. / -mv.z * uDpr;
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [uniforms],
  )

  const steel = useDisposable(() => new MeshStandardMaterial({ color: '#5d6675', metalness: 0.95, roughness: 0.28, envMapIntensity: 1.4 }), [])
  const copper = useDisposable(() => new MeshStandardMaterial({ color: '#b0683a', metalness: 1, roughness: 0.3, envMapIntensity: 1.4 }), [])
  const dark = useDisposable(() => new MeshStandardMaterial({ color: '#171c27', metalness: 0.85, roughness: 0.4 }), [])

  const COILS = 18
  useLayoutEffect(() => {
    const d = new Object3D()
    for (let i = 0; i < COILS; i++) {
      const a = (i / COILS) * Math.PI * 2
      d.position.set(Math.cos(a) * R, 0, Math.sin(a) * R)
      d.rotation.set(0, -a, 0)
      d.scale.set(1, 1.28, 1)
      d.updateMatrix()
      coils.current?.setMatrixAt(i, d.matrix)
    }
    if (coils.current) {
      coils.current.instanceMatrix.needsUpdate = true
      coils.current.computeBoundingSphere()
    }
  }, [])

  useFrame(({ clock }) => {
    const k = progress()
    if (!root.current) return
    root.current.visible = k > 0.005
    if (k <= 0.005) return
    root.current.position.y = lerp(-5.5, REACTOR_Y, k)
    uniforms.uTime.value = clock.elapsedTime
    uniforms.uPower.value = ignition()
    uniforms.uDpr.value = dpr
    if (cage.current) cage.current.rotation.y = clock.elapsedTime * 0.1
  })

  return (
    <group ref={root}>
      <mesh material={plasma} rotation-x={Math.PI / 2} renderOrder={3}>
        <torusGeometry args={[R, 0.78, 32, 200]} />
      </mesh>
      <mesh rotation-x={Math.PI / 2}>
        <torusGeometry args={[R, 0.14, 12, 160]} />
        <meshBasicMaterial color={[2.6, 2.2, 1.9]} toneMapped={false} />
      </mesh>
      <points geometry={ions} material={ionMaterial} frustumCulled={false} />
      <instancedMesh ref={coils} args={[undefined, undefined, COILS]} material={steel} castShadow>
        <torusGeometry args={[1.62, 0.15, 10, 48]} />
      </instancedMesh>
      {[-2.15, 2.15].map((y) => (
        <mesh key={y} position-y={y} rotation-x={Math.PI / 2} material={copper} castShadow>
          <torusGeometry args={[R + 0.35, 0.13, 10, 120]} />
        </mesh>
      ))}
      {[-1.1, 1.1].map((y) => (
        <mesh key={y} position-y={y} rotation-x={Math.PI / 2} material={copper}>
          <torusGeometry args={[R + 1.95, 0.1, 10, 120]} />
        </mesh>
      ))}
      <mesh material={steel} castShadow>
        <cylinderGeometry args={[0.95, 0.95, 5.2, 40]} />
      </mesh>
      {[-2, -1, 0, 1, 2].map((y) => (
        <mesh key={y} position-y={y} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.98, 0.035, 6, 60]} />
          <meshBasicMaterial color={[0.5, 1.1, 2.2]} toneMapped={false} />
        </mesh>
      ))}
      <mesh position-y={-3.4} material={dark} castShadow receiveShadow>
        <cylinderGeometry args={[5.9, 6.8, 1.5, 64]} />
      </mesh>
      <mesh position-y={-2.63} rotation-x={Math.PI / 2}>
        <torusGeometry args={[5.9, 0.03, 6, 140]} />
        <meshBasicMaterial color={[2, 1.2, 0.4]} toneMapped={false} />
      </mesh>
      <group ref={cage}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation={[Math.PI / 2, 0, (i * Math.PI * 2) / 3]}>
            <torusGeometry args={[6.5, 0.025, 6, 80, 1.4]} />
            <meshBasicMaterial color={[0.6, 1.2, 2.4]} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

// ── the city it powers ────────────────────────────────────────────────────────
function windowTexture() {
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, 32, 64)
  const r = rng(5)
  for (let x = 0; x < 8; x++)
    for (let y = 0; y < 16; y++) {
      if (r() < 0.42) continue
      g.fillStyle = r() < 0.7 ? '#ffd79a' : '#9fd0ff'
      g.globalAlpha = 0.25 + r() * 0.75
      g.fillRect(x * 4 + 1, y * 4 + 1, 2, 2)
    }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.magFilter = NearestFilter
  t.wrapS = t.wrapT = RepeatWrapping
  return t
}

function City({ progress }: { progress: () => number }) {
  const ref = useRef<InstancedMesh>(null)
  const COUNT = 96
  const texture = useDisposable(windowTexture, [])
  const geometry = useDisposable(() => new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), [])
  const material = useDisposable(
    () => new MeshStandardMaterial({ color: '#141a28', metalness: 0.6, roughness: 0.35, emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: 0 }),
    [texture],
  )
  const plan = useMemo(() => {
    const r = rng(77)
    return Array.from({ length: COUNT }, () => {
      const a = Math.PI * (1.04 + r() * 0.92)
      const rad = 23 + r() * 15
      const tall = Math.pow(r(), 2)
      return { x: Math.cos(a) * rad, z: Math.sin(a) * rad, w: 0.9 + r() * 1.5, h: 2.5 + tall * 15, d: r(), yaw: r() * 0.5 }
    })
  }, [])
  const dummy = useMemo(() => new Object3D(), [])
  useFrame(() => {
    const mesh = ref.current
    if (!mesh) return
    const k = progress()
    mesh.visible = k > 0.01
    if (!mesh.visible) return
    material.emissiveIntensity = 1.5 * smooth(0.35, 1, k)
    plan.forEach((b, i) => {
      dummy.position.set(b.x, -3.2, b.z)
      dummy.rotation.y = b.yaw
      dummy.scale.set(b.w, Math.max(0.01, b.h * smooth(b.d * 0.5, 0.5 + b.d * 0.5, k)), b.w)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, COUNT]} frustumCulled={false} />
}

// ── conduits carrying power outward ───────────────────────────────────────────
function Conduits({ progress }: { progress: () => number }) {
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uK: { value: 0 } }), [])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform float uTime, uK; varying vec2 vUv;
          void main(){ float u = vUv.x; float p = smoothstep(.25, 0., fract(u * 2. - uTime * .55)); float on = step(u, uK);
            vec3 c = mix(vec3(1.8, 1., .35), vec3(.4, .9, 2.), u); gl_FragColor = vec4(c * (.35 + p * 1.6), on * (.25 + p) * smoothstep(0., .08, u)); }`,
      }),
    [uniforms],
  )
  const geometry = useDisposable(() => new BoxGeometry(14, 0.04, 0.07, 1, 1, 1).translate(13, 0, 0), [])
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
    uniforms.uK.value = progress()
    if (ref.current) ref.current.visible = progress() > 0.01
  })
  return (
    <group ref={ref} position-y={0.06}>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} geometry={geometry} material={material} rotation-y={(i / 12) * Math.PI * 2 + 0.13} />
      ))}
    </group>
  )
}

export function EnergyScene() {
  const turbines = useRef<(Group | null)[]>([])
  const rotors = useRef<Object3D[]>([])
  const sun = useRef<Mesh>(null)
  const v = useRef({ solar: 0, reactor: 0, ignition: 0, city: 0, conduit: 0, sun: 0 })

  const group = useExhibit('energy', ({ t, time, dt }) => {
    const shift = smooth(0.47, 0.6, t)
    const s = v.current
    s.solar = smooth(0.08, 0.24, t)
    s.reactor = smooth(0.49, 0.62, t)
    s.ignition = smooth(0.56, 0.7, t)
    s.city = smooth(0.6, 0.84, t)
    s.conduit = smooth(0.64, 0.82, t)
    s.sun = lerp(-1, 1, smooth(0.05, 0.5, t))
    turbines.current.forEach((g, i) => {
      if (!g) return
      const { from, to } = TURBINES[i]
      const rise = smooth(0.02 + i * 0.03, 0.14 + i * 0.03, t)
      g.position.set(lerp(from[0], to[0], shift), -1.5 * (1 - rise), lerp(from[1], to[1], shift))
      g.scale.setScalar(Math.max(0.001, rise) * lerp(1.12, 0.95, shift))
    })
    rotors.current.forEach((r, i) => (r.rotation.y += dt * (1.5 + i * 0.25)))
    if (sun.current) {
      sun.current.position.set(s.sun * 24, 9 + Math.sin(smooth(0.05, 0.5, t) * Math.PI) * 9 - shift * 16, -46)
      sun.current.visible = t > 0.03 && shift < 0.99
      sun.current.scale.setScalar(1 + Math.sin(time * 0.8) * 0.02)
    }
  })

  return (
    <group ref={group} position={HALL_POSITION.energy}>
      {TURBINES.map((_, i) => (
        <group key={i} ref={(g) => void (turbines.current[i] = g)} rotation-y={i * 1.3}>
          <Model
            id="turbine"
            onModel={(root) => {
              const rotor = findByName(root, 'Rotor')
              if (rotor) rotors.current[i] = rotor
            }}
          />
        </group>
      ))}
      <SolarField progress={() => v.current.solar} sunX={() => v.current.sun} />
      <mesh ref={sun}>
        <sphereGeometry args={[3.1, 48, 32]} />
        <meshBasicMaterial color={[1.5, 0.62, 0.14]} toneMapped={false} fog={false} />
      </mesh>
      <Reactor progress={() => v.current.reactor} ignition={() => v.current.ignition} />
      <City progress={() => v.current.city} />
      <Conduits progress={() => v.current.conduit} />
    </group>
  )
}

/** Small plasma ring reused by the finale. */
export function MiniTorus() {
  const geometry = useDisposable(() => new TorusGeometry(1.5, 0.1, 10, 80), [])
  const ref = useRef<Mesh>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.set(Math.PI / 2 + Math.sin(clock.elapsedTime * 0.4) * 0.2, 0, clock.elapsedTime * 0.5)
  })
  return (
    <mesh ref={ref} geometry={geometry}>
      <meshBasicMaterial color={new Color(2.2, 1.2, 0.5)} toneMapped={false} />
    </mesh>
  )
}

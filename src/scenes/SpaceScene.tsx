/**
 * Exhibition 03. Four places, one for each thing the text speaks of: a booster landing by the sea,
 * Perseverance on a plain at dusk, Webb alone before a nebula, and, across the turn of time, the lights of a first settlement under a blue Martian sunset.
 */
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AnimationMixer,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  InstancedMesh,
  LoopPingPong,
  MathUtils,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  type AnimationAction,
  type Group,
  Vector3,
  type Mesh,
} from 'three'
import { Flare } from '@/components/three/Flare'
import { Model } from '@/components/three/Model'
import { Webb } from '@/components/three/Webb'
import { Visitor } from '@/components/three/Visitor'
import { LandingZone } from '@/scenes/LandingZone'
import { chapterIndex } from '@/config/chapters'
import { HALL_POSITION } from '@/config/world'
import { useDisposable, useExhibit, usePortrait, useQuality } from '@/hooks/three'
import { AIR, AIR_GLSL } from '@/lib/air'
import { NOISE } from '@/lib/glsl'
import { lerp, rng, smooth } from '@/lib/math'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'

// ── ground ────────────────────────────────────────────────────────────────────
/** Height of the Martian plain: calm near the visitor, ridges and mesas far away. */
export function marsHeight(x: number, z: number) {
  const r = Math.hypot(x, z + 8)
  const ripple = Math.sin(x * 0.5 + Math.sin(z * 0.11) * 3 + z * 0.16) * 0.09 + Math.sin(z * 0.37 - x * 0.21 + 2) * 0.12
  const dunes = (Math.sin(x * 0.055 + z * 0.032 + 1) + Math.sin(z * 0.07 - x * 0.03)) * 1.6 * smooth(24, 80, r)
  const ridge = Math.pow(Math.abs(Math.sin(x * 0.011 + 0.6) * Math.cos(z * 0.009 + x * 0.004)), 1.4) * 46 * smooth(110, 300, r)
  const broken = Math.sin(x * 0.09) * Math.sin(z * 0.08 + x * 0.05) * 3.2 * smooth(120, 260, r)
  return ripple * (1 - 0.6 * smooth(40, 90, r)) + dunes + ridge + broken
}

function Terrain() {
  const geometry = useDisposable(() => {
    const g = new PlaneGeometry(2, 2, 260, 260)
    g.rotateX(-Math.PI / 2)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      // vertices crowd around the visitor and thin out towards the horizon
      const u = p.getX(i)
      const v = p.getZ(i)
      const x = Math.sign(u) * Math.pow(Math.abs(u), 2.6) * 460
      const z = Math.sign(v) * Math.pow(Math.abs(v), 2.6) * 460
      p.setXYZ(i, x, marsHeight(x, z), z)
    }
    g.computeVertexNormals()
    return g
  }, [])
  const material = useDisposable(() => {
    const m = new MeshStandardMaterial({ color: '#8a4a2c', roughness: 1, metalness: 0, envMapIntensity: 0.1 })
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vLand; ${NOISE}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float n = fbm(vec3(vLand.xz * .16, 2.), 4);
          float grit = vnoise(vec3(vLand.xz * 7., 1.)) * .6 + vnoise(vec3(vLand.xz * 23., 5.)) * .4;
          diffuseColor.rgb = mix(vec3(.20, .085, .045), vec3(.44, .22, .125), n) * (.72 + .5 * grit);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.14, .09, .075), smoothstep(.66, .8, vnoise(vec3(vLand.xz * 2.6, 9.))) * .5);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          { float e = .05; vec2 q = vLand.xz; vec2 s2 = q * 3.; float h0 = vnoise(vec3(s2, 4.));
            vec3 bump = vec3(vnoise(vec3(s2 + vec2(e * 3., 0.), 4.)) - h0, 0., vnoise(vec3(s2 + vec2(0., e * 3.), 4.)) - h0) / e * .07 * exp(-length(vViewPosition) * .03);
            normal = normalize(normal - (viewMatrix * vec4(bump, 0.)).xyz); }`,
        )
    }
    return m
  }, [])
  const { particles } = useQuality()
  const ROCKS = Math.round(420 * Math.max(0.4, particles))
  const rocks = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const r = rng(4)
    const d = new Object3D()
    for (let i = 0; i < ROCKS; i++) {
      const a = r() * Math.PI * 2
      const rad = 5 + Math.pow(r(), 1.6) * 90
      const size = (0.05 + Math.pow(r(), 5) * 1.1) * (0.6 + rad * 0.018)
      const x = Math.cos(a) * rad
      const z = Math.sin(a) * rad - 6
      d.position.set(x, marsHeight(x, z) + size * 0.12, z)
      d.rotation.set(r() * 3, r() * 6, r() * 3)
      d.scale.set(size * (0.7 + r() * 0.7), size * (0.4 + r() * 0.4), size)
      d.updateMatrix()
      rocks.current?.setMatrixAt(i, d.matrix)
    }
    if (rocks.current) rocks.current.instanceMatrix.needsUpdate = true
  }, [ROCKS])
  return (
    <>
      <mesh geometry={geometry} material={material} receiveShadow frustumCulled={false} />
      <instancedMesh ref={rocks} args={[undefined, undefined, ROCKS]} castShadow receiveShadow frustumCulled={false}>
        <dodecahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#5d2c19" roughness={1} flatShading envMapIntensity={0.1} />
      </instancedMesh>
    </>
  )
}

/** Sand carried low over the ground. */
function Drift() {
  const { particles } = useQuality()
  const COUNT = Math.round(26 * Math.max(0.5, particles))
  const ref = useRef<InstancedMesh>(null)
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
        uniforms: { ...AIR, uTime: { value: 0 } },
        vertexShader: `uniform float uTime; varying vec2 vUv; varying vec3 vView; varying float vS;
          void main(){ vUv = uv; vec4 c = instanceMatrix * vec4(0., 0., 0., 1.); vS = fract(c.x * 1.37 + c.z * .71);
            c.x = mod(c.x + uTime * (2.2 + vS * 2.) + 60., 120.) - 60.;
            vec4 mv = modelViewMatrix * vec4(c.xyz + vec3(position.x * 30., position.y * 1.5 + .5, 0.), 1.); vView = mv.xyz; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `${NOISE}${AIR_GLSL} uniform float uTime; varying vec2 vUv; varying vec3 vView; varying float vS;
          void main(){ vec2 e = smoothstep(vec2(0.), vec2(.3, .5), vUv) * smoothstep(vec2(0.), vec2(.3, .6), 1. - vUv);
            float n = fbm(vec3(vUv * vec2(8., 2.) - vec2(uTime * .25, 0.), vS * 30.), 4);
            vec3 d = normalize(airWorld(vView));
            gl_FragColor = vec4(airSky(normalize(vec3(d.x, max(d.y, 0.) + .03, d.z))) * 1.1, e.x * e.y * smoothstep(.45, .85, n) * .5 * smoothstep(3., 9., -vView.z)); }`,
      }),
    [],
  )
  useLayoutEffect(() => {
    const r = rng(17)
    const d = new Object3D()
    for (let i = 0; i < COUNT; i++) {
      d.position.set((r() - 0.5) * 120, 0.3, 8 - r() * 70)
      d.updateMatrix()
      ref.current?.setMatrixAt(i, d.matrix)
    }
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  }, [COUNT])
  useFrame(() => void (material.uniforms.uTime.value = journey.time))
  return (
    <instancedMesh ref={ref} args={[undefined, material, COUNT]} frustumCulled={false} renderOrder={4}>
      <planeGeometry />
    </instancedMesh>
  )
}

// ── the settlement ────────────────────────────────────────────────────────────
const DOMES = [
  { x: -11, z: -17, r: 5.2 },
  { x: 1, z: -24, r: 8 },
  { x: 14, z: -18, r: 4.6 },
  { x: -22, z: -27, r: 3.6 },
  { x: 25, z: -30, r: 4 },
  { x: 11, z: -42, r: 6 },
] as const
const TUNNELS = [
  [0, 1],
  [1, 2],
  [0, 3],
  [2, 4],
  [1, 5],
] as const

function Habitat({ progress }: { progress: () => number }) {
  const uniforms = useMemo(() => ({ ...AIR, uOn: { value: 0 }, uTime: { value: 0 } }), [])
  const glass = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
        vertexShader: `varying vec3 vN, vView, vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vView = mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: /* glsl */ `
          ${AIR_GLSL}
          uniform float uOn; varying vec3 vN, vView, vP;
          void main(){
            float f = pow(1. - abs(dot(normalize(vN), normalize(-vView))), 2.4);
            vec3 p = normalize(vP);
            // geodesic struts
            float a = atan(p.z, p.x) * 8. / 6.2832 * 3.;
            float s1 = abs(fract(a + p.y * 4.) - .5), s2 = abs(fract(a - p.y * 4.) - .5), s3 = abs(fract(p.y * 5.) - .5);
            float strut = smoothstep(.06, .02, min(min(s1, s2), s3));
            vec3 warm = vec3(1.6, .86, .36) * exp(-p.y * 2.1) * uOn;
            vec3 c = warm * (.55 + .5 * f) + airSky(reflect(normalize(airWorld(vView)), normalize(transpose(mat3(viewMatrix)) * vN))) * f * .7;
            c = mix(c, vec3(.02, .018, .02), strut * .8);
            gl_FragColor = vec4(airApply(c, vView), mix(.2 + .75 * f + exp(-p.y * 2.4) * .34 * uOn, .95, strut * .75));
          }`,
      }),
    [uniforms],
  )
  const shell = useDisposable(() => new MeshStandardMaterial({ color: '#b39a86', roughness: 0.8, metalness: 0.1, envMapIntensity: 0.3 }), [])
  const lamp = useDisposable(() => new MeshBasicMaterial({ color: new Color(0, 0, 0), toneMapped: false }), [])
  const plant = useDisposable(() => new MeshStandardMaterial({ color: '#1e3d22', emissive: '#6a6a2a', emissiveIntensity: 0, roughness: 0.9, flatShading: true }), [])
  const plants = useRef<InstancedMesh>(null)
  const N = 90
  useLayoutEffect(() => {
    const r = rng(12)
    const d = new Object3D()
    for (let i = 0; i < N; i++) {
      const dome = DOMES[i % 3]
      const a = r() * 6.283
      const rad = Math.sqrt(r()) * dome.r * 0.78
      const s = 0.25 + r() * 0.75
      d.position.set(dome.x + Math.cos(a) * rad, marsHeight(dome.x, dome.z) + 0.7 + s * 0.7, dome.z + Math.sin(a) * rad)
      d.scale.set(s, s * 1.4, s)
      d.rotation.set(r(), r() * 6, r())
      d.updateMatrix()
      plants.current?.setMatrixAt(i, d.matrix)
    }
    if (plants.current) plants.current.instanceMatrix.needsUpdate = true
  }, [])
  useFrame(() => {
    const k = progress()
    uniforms.uOn.value = k
    lamp.color.setRGB(4.4 * k, 2.6 * k, 1.2 * k)
    plant.emissiveIntensity = 0.16 * k
  })
  return (
    <group>
      {DOMES.map((d, i) => (
        <group key={i} position={[d.x, marsHeight(d.x, d.z) - 0.2, d.z]}>
          <mesh material={shell} castShadow receiveShadow position-y={0.4}>
            <cylinderGeometry args={[d.r * 1.03, d.r * 1.2, 1, 48]} />
          </mesh>
          <mesh material={lamp} position-y={0.92} rotation-x={Math.PI / 2}>
            <torusGeometry args={[d.r * 1.01, 0.05, 6, 90]} />
          </mesh>
          <mesh material={glass} position-y={0.9} scale={d.r} renderOrder={3}>
            <sphereGeometry args={[1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <mesh material={lamp} position={[0, 1, 0]}>
            <boxGeometry args={[d.r * 0.5, 0.12, 0.2]} />
          </mesh>
          <Flare color="#ffb468" size={d.r * 1.5} gain={() => progress() * 0.32} position-y={1.6} />
        </group>
      ))}
      <instancedMesh ref={plants} args={[undefined, plant, N]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 0]} />
      </instancedMesh>
      {TUNNELS.map(([a, b], i) => {
        const A = DOMES[a]
        const B = DOMES[b]
        const dx = B.x - A.x
        const dz = B.z - A.z
        return (
          <group key={i} position={[(A.x + B.x) / 2, 0.7, (A.z + B.z) / 2]} rotation-y={Math.atan2(dx, dz)}>
            <mesh rotation-x={Math.PI / 2} material={shell} castShadow receiveShadow>
              <cylinderGeometry args={[1, 1, Math.hypot(dx, dz), 24]} />
            </mesh>
          </group>
        )
      })}
      {/* communications mast */}
      <group position={[-5, 0, -34]}>
        <mesh material={shell} position-y={9} castShadow>
          <cylinderGeometry args={[0.08, 0.32, 18, 10]} />
        </mesh>
        <mesh material={lamp} position-y={18.1}>
          <sphereGeometry args={[0.22, 16, 12]} />
        </mesh>
      </group>
    </group>
  )
}

// ── the bubble ship ───────────────────────────────────────────────────────────
/** From the far ridge, round the domes, to a hover beside the crew. */
const approach = (end: Vector3) => new CatmullRomCurve3([
  new Vector3(-58, 30, -120),
  new Vector3(-20, 21, -70),
  new Vector3(22, 13, -34),
  new Vector3(17, 7.4, -15),
  end,
])
const WIDE = approach(new Vector3(10.4, 4.5, -7))
const TALL = approach(new Vector3(4.4, 8.6, -14))

function Ship({ progress }: { progress: () => number }) {
  const ship = useRef<Group>(null)
  const course = usePortrait() ? TALL : WIDE
  const ahead = useMemo(() => new Vector3(), [])
  const here = useMemo(() => new Vector3(), [])
  useFrame(() => {
    const g = ship.current
    if (!g) return
    const k = progress()
    g.visible = k > 0.001
    if (!g.visible) return
    course.getPoint(k, here)
    course.getPoint(Math.min(1, k + 0.02), ahead)
    // the nose (+z) follows the course, then turns to the visitor as the ship settles
    const settle = smooth(0.82, 1, k)
    const heading = k < 0.98 ? Math.atan2(ahead.x - here.x, ahead.z - here.z) : (g.userData.heading ?? 0)
    const turn = heading - (g.userData.heading ?? heading)
    g.userData.heading = heading
    g.rotation.y = lerp(heading, -0.62, settle)
    g.rotation.z = MathUtils.lerp(g.rotation.z, MathUtils.clamp(-turn * 30, -0.4, 0.4), 0.06)
    g.rotation.x = lerp(0.14, 0, settle)
    const bob = Math.sin(journey.time * 0.9) * 0.1 * settle
    g.position.set(here.x, here.y + bob, here.z)
  })
  return (
    <group ref={ship}>
      <Model id="ship" fallback={null} onModel={prepareShip} />
      {[-1, 1].map((side) => (
        <Flare key={side} color="#9fd8ff" size={2.6} gain={() => 0.5 * progress()} position={[side * 2.1, -0.4, -1.2]} />
      ))}
    </group>
  )
}

const prepareShip = (root: Group) =>
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    const m = mesh.material as MeshStandardMaterial
    if (m.transparent) {
      // cockpit glass: clear, glossy, and never hiding what is behind it
      m.roughness = 0.1
      m.metalness = 0.1
      m.depthWrite = false
      m.envMapIntensity = 1.6
      mesh.renderOrder = 3
      mesh.castShadow = false
    } else {
      // polished metal only shows what it reflects, and this sky is dark
      m.metalness = Math.min(m.metalness, 0.55)
      m.roughness = Math.max(m.roughness, 0.28)
      m.envMapIntensity = 1.9
    }
    m.needsUpdate = true
  })

const SPACE = chapterIndex('space')

export function SpaceScene() {
  const orbit = useRef<Group>(null)
  const ground = useRef<Group>(null)
  const roverSide = useRef<Group>(null)
  const settlement = useRef<Group>(null)
  const jwstSpin = useRef<Group>(null)
  const rover = useRef<Group>(null)
  const anim = useRef<{ mixer: AnimationMixer; actions: AnimationAction[] }>(null)
  const habitat = useRef(0)
  const coast = useRef<Group>(null)
  const landing = useRef(0)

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

  const group = useExhibit('space', ({ t, time, dt, act }) => {
    if (coast.current) coast.current.visible = act === 0
    if (ground.current) ground.current.visible = act === 1 || act === 3
    if (roverSide.current) roverSide.current.visible = act === 1
    if (orbit.current) orbit.current.visible = act === 2
    if (settlement.current) settlement.current.visible = act === 3
    if (jwstSpin.current) {
      // three-quarter view with the gold primary mirror towards the visitor
      jwstSpin.current.rotation.y = -0.5 + Math.sin(time * 0.1) * 0.12 + t * 0.9
      jwstSpin.current.rotation.x = 0.16 + Math.sin(time * 0.17) * 0.04
    }
    if (rover.current) rover.current.position.x = lerp(-1.2, 0.5, smooth(0.2, 0.32, t))
    anim.current?.mixer.update(dt)
    habitat.current = smooth(0.54, 0.74, t)
    landing.current = act === 3 ? smooth(0.52, 0.8, t) : 0
    if (act > 0) mood.focusSize = act === 1 ? 14 : act === 2 ? 12 : 36
    if (act === 3) {
      mood.focus.z -= 12
      mood.glowColor.set('#ffa95c')
      mood.glowGain = 0.35 * habitat.current
      mood.glowAt.set(mood.origin.x, 5, mood.origin.z - 22)
    }
  })

  return (
    <group ref={group} position={HALL_POSITION.space}>
      <group ref={coast}>
        <LandingZone active={() => journey.chapter === SPACE && journey.act === 0} />
      </group>
      <group ref={orbit}>
        <group ref={jwstSpin} scale={1.35}>
          <Webb />
        </group>
      </group>
      <group ref={ground}>
        <Terrain />
        <Drift />
        <group ref={roverSide}>
          <group ref={rover} rotation-y={0.5}>
            <Model id="rover" onModel={prepareRover} position-y={0.02} />
          </group>
        </group>
        <group ref={settlement}>
          <Habitat progress={() => habitat.current} />
          {/* both look away from the camera, at what they came to build */}
          <Model id="astronaut" clip="idle" position={[-2.5, marsHeight(-2.5, 3.6), 3.6]} rotation-y={Math.PI - 0.15} fallback={<Visitor suit position={[-2.5, marsHeight(-2.5, 3.6), 3.6]} rotation-y={-0.15} />} />
          <Model id="astronaut" clip="idle" offset={3.7} position={[-1.1, marsHeight(-1.1, 4.1), 4.1]} rotation-y={Math.PI + 0.3} scale={0.96} fallback={<Visitor suit position={[-1.1, marsHeight(-1.1, 4.1), 4.1]} rotation-y={0.2} scale={0.94} />} />
          <Ship progress={() => landing.current} />
          {/* home, seen from here: a bright blue star */}
          <Flare color="#9fc6ff" size={9} gain={() => 0.7} position={[-70, 92, -300]} />
        </group>
      </group>
    </group>
  )
}

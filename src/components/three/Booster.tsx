/** A Falcon 9 first stage coming home: the origin is the base of its engines, and it stands along +y. */
import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  DoubleSide,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
} from 'three'
import { Flare } from '@/components/three/Flare'
import { Model } from '@/components/three/Model'
import { ASSETS } from '@/config/assets'
import { useDisposable } from '@/hooks/three'
import { NOISE } from '@/lib/glsl'
import { lerp } from '@/lib/math'
import { journey } from '@/state/journey'

/** World units per millimetre of the model, whose booster is 255 mm tall. */
const MM = ASSETS.falcon.size / 255.1
/** From the feet to the engines once the legs are open. */
export const LEG_CLEARANCE = 13.8 * MM - 7.1 * MM
const PLUME = 13
const OPEN = (115 * Math.PI) / 180
const FOLD = new Vector3(0, 0, -1)
const ENGINES = 7.1

interface Leg {
  node: Object3D
  rest: Quaternion
  angle: number
}

/** Soot from the climb and the re-entry burn: the lower half of a returned booster is never white. */
function weather(m: MeshStandardMaterial) {
  m.envMapIntensity = 0.75
  m.customProgramCacheKey = () => 'sooted'
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRaw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRaw = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRaw;\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float s = fbm(vec3(vRaw.x * .22, vRaw.y * .02, vRaw.z * .22), 4);
          float fine = vnoise(vec3(vRaw.x * 1.4, vRaw.y * .1, vRaw.z * 1.4));
          float low = 1. - smoothstep(20., 175., vRaw.y + (s - .5) * 120.);
          float soot = clamp(low * (.45 + .6 * s) + (fine - .5) * .12, 0., .78);
          // the cold oxygen tank sheds ice, which keeps a clean band
          soot *= 1. - .75 * smoothstep(96., 102., vRaw.y) * (1. - smoothstep(150., 156., vRaw.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.045, .042, .04), soot);
          // joint of the interstage
          diffuseColor.rgb *= 1. - .6 * smoothstep(1.1, .3, abs(vRaw.y - 197.));
        }`,
      )
  }
  m.needsUpdate = true
}

export function Booster({ thrust, height, legs, ...group }: ThreeElements['group'] & {
  thrust: () => number
  /** Distance from the engines to the ground. */
  height: () => number
  /** 0 folded, 1 open. */
  legs: () => number
}) {
  const rig = useRef<Leg[]>([])
  const struts = useRef<Group>(null)
  const fire = useRef<Group>(null)
  const turn = useMemo(() => new Quaternion(), [])
  const foot = useMemo(() => new Vector3(), [])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uTime: { value: 0 }, uOn: { value: 0 } },
        vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: /* glsl */ `
          ${NOISE}
          uniform float uTime, uOn; varying vec2 vUv; varying vec3 vN, vV;
          void main(){
            float d = 1. - vUv.y; // 0 at the nozzles
            float f = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.), 1.7);
            float n = fbm(vec3(vUv.x * 8., d * 5. - uTime * 5., uTime * .6), 3);
            vec3 c = mix(vec3(3.2, 2.4, 1.7), vec3(1.9, .75, .26), smoothstep(0., .3, d));
            gl_FragColor = vec4(c * f * (.45 + n) * pow(clamp(1. - d, 0., 1.), 1.2) * uOn, 1.);
          }`,
      }),
    [],
  )

  useFrame(() => {
    const on = thrust()
    const open = legs()
    material.uniforms.uTime.value = journey.time
    material.uniforms.uOn.value = on * (0.92 + 0.08 * Math.sin(journey.time * 41))
    if (fire.current) {
      fire.current.visible = on > 0.01
      // the flame stops where the ground is
      fire.current.scale.y = Math.max(0.05, Math.min(1, height() / PLUME))
    }
    turn.setFromAxisAngle(FOLD, OPEN * open)
    rig.current.forEach(({ node, rest, angle }, i) => {
      node.quaternion.copy(rest).multiply(turn)
      const strut = struts.current?.children[i]
      if (!strut) return
      // a telescopic strut from the hull to the leg, in the plane of both
      const a = OPEN * open
      const out = (10.5 + 36 * Math.sin(a) - 2 * Math.cos(a)) * MM
      const up = (ENGINES + 6 + 36 * Math.cos(a) + 2 * Math.sin(a)) * MM
      const hull = (ENGINES + 58) * MM
      const r = 10.2 * MM
      const length = Math.hypot(out - r, up - hull)
      strut.visible = open > 0.15
      foot.set((out + r) / 2, (up + hull) / 2, 0)
      strut.position.set(foot.x * Math.cos(angle), foot.y, -foot.x * Math.sin(angle))
      strut.rotation.set(0, angle, Math.atan2(out - r, hull - up), 'YXZ')
      strut.scale.y = length
    })
  })

  return (
    <group {...group}>
      <Model
        id="falcon"
        fallback={<PlainBooster />}
        onModel={(root) => {
          rig.current = []
          root.traverse((o) => {
            if (/^leg_\d/.test(o.name)) {
              const flat = Math.atan2(-o.position.z, o.position.x)
              rig.current.push({ node: o, rest: o.quaternion.clone(), angle: flat })
            }
            const m = (o as Mesh).material as MeshStandardMaterial | undefined
            if (!m) return
            if (/ABS/.test(m.name)) weather(m)
            else m.envMapIntensity = 1
          })
        }}
      />
      <group ref={struts}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} visible={false} castShadow>
            <cylinderGeometry args={[0.075, 0.12, 1, 14]} />
            <meshStandardMaterial color="#26282d" metalness={0.5} roughness={0.4} />
          </mesh>
        ))}
      </group>
      <group ref={fire}>
        <mesh material={material} position-y={-PLUME / 2} renderOrder={4}>
          <cylinderGeometry args={[0.34, 1.15, PLUME, 40, 1, true]} />
        </mesh>
        <mesh material={material} position-y={-PLUME / 4} renderOrder={4}>
          <cylinderGeometry args={[0.24, 0.55, PLUME / 2, 32, 1, true]} />
        </mesh>
      </group>
      <Flare color="#ffb36b" size={lerp(6, 8, 0.5)} gain={() => thrust() * 1.2} position-y={-0.5} />
    </group>
  )
}

/** Shown when the model is left out of a build. */
function PlainBooster() {
  const h = ASSETS.falcon.size
  return (
    <group>
      <mesh position-y={h / 2} castShadow>
        <cylinderGeometry args={[0.92, 0.92, h, 48]} />
        <meshStandardMaterial color="#c9c9c6" roughness={0.45} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} rotation-y={(i * Math.PI) / 2 + 0.78}>
          <mesh position={[2.6, 0.2, 0]} rotation-z={1.95} castShadow>
            <boxGeometry args={[0.2, 4, 1]} />
            <meshStandardMaterial color="#131418" />
          </mesh>
          <mesh position={[1.6, h * 0.8, 0]}>
            <boxGeometry args={[1.1, 0.2, 1.2]} />
            <meshStandardMaterial color="#5a5c62" metalness={0.7} roughness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

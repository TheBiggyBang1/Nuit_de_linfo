/** A person seen from behind. Nothing tells the eye how big a place is like a person in it. */
import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import { Model } from '@/components/three/Model'
import { NOISE } from '@/lib/glsl'
import { humanGeometry } from '@/lib/human'
import { journey } from '@/state/journey'

/** What each visitor wears: the model's own suit becomes a loose top and trousers. */
const LOOKS = [
  { top: '#3b4a63', legs: '#1d2129', shoe: '#8a8078', hair: '#17110d', skin: '#ffffff' },
  { top: '#8c6a4c', legs: '#2b3038', shoe: '#6a5546', hair: '#3a2416', skin: '#f6e2d0' },
  { top: '#545a54', legs: '#3a342c', shoe: '#57524c', hair: '#2a2420', skin: '#cda482' },
  { top: '#8d8a83', legs: '#232833', shoe: '#4a4642', hair: '#0d0b0a', skin: '#94694e' },
  { top: '#6a3f44', legs: '#22242b', shoe: '#75706a', hair: '#5a4632', skin: '#ffe9da' },
] as const
const STANCES = ['idle', 'look', 'turn'] as const

/** Heights are in the bind pose, in the model's own units (it is 3.7 tall). */
function clothe(m: MeshStandardMaterial, top: string, legs: string) {
  m.metalness = 0
  m.roughness = 0.92
  m.metalnessMap = null
  m.roughnessMap = null
  const uTop = { value: new Color(top) }
  const uLegs = { value: new Color(legs) }
  m.customProgramCacheKey = () => 'clothes'
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTop, uLegs })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRaw;\n${NOISE}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRaw = position;
        // cloth hangs off the body: a top down to the hips, wide sleeves, straight trousers
        float over = smoothstep(1.86, 1.9, position.y);
        float arm = smoothstep(.45, .7, abs(position.x));
        float fold = vnoise(vec3(position.x * 5., position.y * 4.2, position.z * 6.)) - .5;
        float ease = mix(.03 + .03 * smoothstep(1.5, .5, position.y), .055 + .03 * smoothstep(2.5, 1.95, position.y), over);
        ease = mix(ease, .04, arm);
        ease *= 1. - .75 * smoothstep(3.0, 3.12, position.y);
        transformed += normal * (ease + fold * .045 * (1. - .6 * smoothstep(2.9, 3.1, position.y)));`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRaw; uniform vec3 uTop, uLegs;\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float over = smoothstep(1.875, 1.885, vRaw.y);
          float worn = vnoise(vRaw * 7.) * .22 + vnoise(vRaw * vec3(60., 90., 60.)) * .14;
          vec3 cloth = mix(uLegs, uTop, over) * (.78 + worn);
          cloth *= 1. - .35 * (1. - smoothstep(0., .03, abs(vRaw.y - 1.9)));
          cloth *= 1. - .3 * smoothstep(1.44, 1.46, abs(vRaw.x));
          diffuseColor.rgb = cloth;
        }`,
      )
  }
}

/** The hair's strips face both ways in the file: it is lit as one soft volume around the head instead. */
function comb(m: MeshStandardMaterial, tint: string) {
  m.color.set(tint)
  m.normalMap = null
  m.roughness = 0.95
  m.customProgramCacheKey = () => 'hair'
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRaw;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(position - vec3(0., 3.4, -.06));')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRaw = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRaw;\n${NOISE}`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      // strands
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .55 + .9 * vnoise(vec3(vRaw.x * 70., vRaw.y * 9., vRaw.z * 70.));')
  }
}

const dressed = new WeakMap<MeshStandardMaterial, MeshStandardMaterial[]>()

function dress(root: Group, look: number) {
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    const own = mesh.material as MeshStandardMaterial
    const copies = dressed.get(own) ?? []
    dressed.set(own, copies)
    if (!copies[look]) {
      const m = own.clone()
      const { top, legs, shoe, hair, skin } = LOOKS[look]
      if (/suite/.test(m.name)) clothe(m, top, legs)
      else if (/Skin/.test(m.name)) m.color.multiply(new Color(skin))
      else if (/Hair/.test(m.name)) comb(m, hair)
      else if (/shoe/.test(m.name)) m.color.multiply(new Color(shoe))
      m.envMapIntensity = /Hair/.test(m.name) ? 0.35 : 0.9
      copies[look] = m
    }
    mesh.material = copies[look]
    // the suit's belt would show through the cloth
    if (!own.name) mesh.visible = false
  })
}

type Props = ThreeElements['group'] & {
  /** A pressure suit: helmet, pack, bulk. Only drawn when the astronaut is missing. */
  suit?: boolean
  /** Which of the visitors this is. */
  look?: number
  stance?: (typeof STANCES)[number]
}

export function Visitor({ suit = false, look = 0, stance, ...group }: Props) {
  const who = look % LOOKS.length
  if (suit) return <Silhouette suit {...group} />
  return (
    <group {...group}>
      {/* the model faces +z; visitors look away from the camera, into the scene */}
      <Model id="man" clip={stance ?? STANCES[look % STANCES.length]} offset={look * 0.83} rotation-y={Math.PI} onModel={(root) => dress(root, who)} fallback={<Silhouette />} />
    </group>
  )
}

/** A plain figure, for builds published without the character. */
function Silhouette({ suit = false, ...group }: Props) {
  const geometry = useMemo(() => humanGeometry(0.02, !suit), [suit])
  const body = useRef<Group>(null)
  useFrame(() => {
    if (!body.current) return
    const b = Math.sin(journey.time * 1.2)
    body.current.scale.set(suit ? 1.28 : 1.04, 1 + b * 0.004, suit ? 1.4 : 1.06)
    body.current.rotation.z = Math.sin(journey.time * 0.5) * 0.008
  })
  return (
    <group {...group}>
      <group ref={body} rotation-y={Math.PI}>
        <mesh geometry={geometry} dispose={null} castShadow>
          <meshStandardMaterial color={suit ? '#8d9098' : '#0b0d12'} roughness={suit ? 0.6 : 0.85} />
        </mesh>
        {suit && (
          <>
            <mesh position={[0, 1.64, 0.01]} castShadow>
              <sphereGeometry args={[0.15, 24, 18]} />
              <meshStandardMaterial color="#9a9da5" roughness={0.35} />
            </mesh>
            <mesh position={[0, 1.65, 0.05]}>
              <sphereGeometry args={[0.128, 24, 18]} />
              <meshStandardMaterial color="#3a2408" metalness={1} roughness={0.12} />
            </mesh>
            <mesh position={[0, 1.27, -0.13]} castShadow>
              <capsuleGeometry args={[0.15, 0.26, 6, 16]} />
              <meshStandardMaterial color="#74777f" roughness={0.6} />
            </mesh>
          </>
        )}
      </group>
    </group>
  )
}

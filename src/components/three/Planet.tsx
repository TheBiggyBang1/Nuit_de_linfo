import type { ThreeElements } from '@react-three/fiber'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { AdditiveBlending, BackSide, Color, ShaderMaterial, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import type { AssetId } from '@/config/assets'
import { useDisposable } from '@/hooks/three'
import { journey } from '@/state/journey'
import { Model } from './Model'

type Props = Omit<ThreeElements['group'], 'id'> & {
  id: Extract<AssetId, 'earth' | 'mars'>
  radius: number
  spin?: number
  tilt?: number
  atmosphere: string
  /** Direction the light comes from, for the sunlit side of the halo. */
  sun?: [number, number, number]
  /** Read every frame, so a scene can fade the halo. */
  glow?: () => number
}

/** A textured planet with a sun-aware atmospheric halo. */
export function Planet({ id, radius, spin = 0.03, tilt = 0.4, atmosphere, sun = [0.45, 0.75, 0.5], glow, ...group }: Props) {
  const body = useRef<Group>(null)
  const halo = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: BackSide,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uColor: { value: new Color(atmosphere) }, uSun: { value: sun }, uAlpha: { value: 1 } },
        vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW;
          void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
            vW = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uColor, uSun; uniform float uAlpha; varying vec3 vN; varying vec3 vV; varying vec3 vW;
          void main(){
            float rim = pow(clamp(dot(-vN, vV) * 1.75, 0., 1.), 3.2);
            float day = smoothstep(-.35, .75, dot(vW, normalize(uSun)));
            gl_FragColor = vec4(uColor * (rim * (.12 + day * 1.15)) * uAlpha, 1.);
          }`,
      }),
    [atmosphere],
  )
  useFrame((_, dt) => {
    if (body.current) body.current.rotation.y += dt * spin * journey.motion
    halo.uniforms.uAlpha.value = (glow?.() ?? 1) * journey.opening
  })
  return (
    <group {...group}>
      <group rotation-z={tilt}>
        <group ref={body}>
          <Model
            id={id}
            scale={radius}
            onModel={(root) =>
              root.traverse((o) => {
                const mesh = o as Mesh
                if (!mesh.isMesh) return
                mesh.castShadow = mesh.receiveShadow = false
                const m = mesh.material as MeshStandardMaterial
                m.fog = false
                m.metalness = 0
                m.envMapIntensity = 0.15
                m.needsUpdate = true
              })
            }
          />
        </group>
      </group>
      <mesh material={halo} scale={radius * 1.14}>
        <sphereGeometry args={[1, 64, 48]} />
      </mesh>
    </group>
  )
}

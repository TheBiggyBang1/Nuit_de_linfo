/** Anamorphic flare: a soft core and a horizontal streak, the signature of a wide cinema lens. */
import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useRef } from 'react'
import { AdditiveBlending, Color, ShaderMaterial, type Mesh } from 'three'
import { useDisposable } from '@/hooks/three'

export function Flare({ color, size = 10, gain, ...props }: ThreeElements['group'] & { color: string; size?: number; gain: () => number }) {
  const ref = useRef<Mesh>(null)
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uColor: { value: new Color(color) }, uGain: { value: 0 }, uSize: { value: size } },
        vertexShader: `varying vec2 vP; uniform float uSize; void main(){ vP = position.xy * 2.; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * vec2(uSize * 4., uSize); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uColor; uniform float uGain; varying vec2 vP;
          void main(){
            float r = length(vP * vec2(4., 1.));
            float halo = pow(max(1. - r, 0.), 3.) * .9;
            float streak = exp(-abs(vP.y) * 90.) * pow(max(1. - abs(vP.x), 0.), 2.4) * .85;
            float core = exp(-r * r * 260.) * 3.;
            gl_FragColor = vec4((uColor * (halo * .5 + streak) + mix(uColor, vec3(1.), .7) * core) * uGain, 1.);
          }`,
      }),
    [color, size],
  )
  useFrame(() => {
    const g = gain()
    material.uniforms.uGain.value = g
    if (ref.current) ref.current.visible = g > 0.005
  })
  return (
    <group {...props}>
      <mesh ref={ref} material={material} frustumCulled={false} renderOrder={5}>
        <planeGeometry />
      </mesh>
    </group>
  )
}

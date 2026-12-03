/**
 * The crossing between two places, drawn over the whole frame: light stretches into a tunnel,
 * swallows the scene, and opens on the next one. No cut is ever seen bare.
 */
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { BufferAttribute, BufferGeometry, Color, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, type Mesh } from 'three'
import { useDisposable } from '@/hooks/three'
import { NOISE } from '@/lib/glsl'
import { passage } from '@/lib/passage'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'

export function Passage() {
  const ref = useRef<Mesh>(null)
  const geometry = useDisposable(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    return g
  }, [])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: { uW: { value: 0 }, uTurn: { value: 0 }, uSide: { value: 1 }, uTime: { value: 0 }, uAspect: { value: 2 }, uA: { value: new Color() }, uB: { value: new Color() } },
        vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`,
        fragmentShader: /* glsl */ `
          ${NOISE}
          uniform float uW, uTurn, uSide, uTime, uAspect; uniform vec3 uA, uB; varying vec2 vP;
          void main(){
            vec2 p = vP * vec2(uAspect, 1.);
            float r = length(p), a = atan(p.y, p.x);
            vec2 dir = vec2(cos(a), sin(a));
            float z = 1. / (r + .06);
            float travel = uTime * (1.6 + uTurn) + uW * uSide * 4.;
            // streaks of light, drawn out along the direction of travel
            float s1 = vnoise(vec3(dir * 34., z * .9 + travel));
            float s2 = vnoise(vec3(dir * 88. + 9., z * .5 + travel * 1.7));
            float s = pow(smoothstep(.56, 1., s1), 2.) * 1.5 + pow(smoothstep(.66, 1., s2), 2.) * 2.4;
            s *= smoothstep(.02, .55, r);
            float swirl = fbm(vec3(dir * 2.2 + z * .3, z * .55 + travel * .35), 4);
            float nebula = smoothstep(.35, .85, swirl) * smoothstep(.1, 1., r) * .5;
            // rings of passing years, only at the turn of time
            float rings = pow(max(.5 + .5 * sin(z * 7. + travel * 6.), 0.), 24.) * uTurn * smoothstep(.12, .7, r) * .7;
            // scattered light at the far end
            float core = exp(-r * (5.5 - 3.6 * uW)) * (.25 + uW * 1.5);
            vec3 c = mix(uA, uB, smoothstep(.2, .9, swirl)) * (s + nebula + rings) + mix(uA, vec3(1.), .55) * core * 1.2;
            c *= smoothstep(0., .5, uW);
            // the scene is eaten from the edges inward
            float cover = smoothstep(0., 1., uW * 2.3 - .75 * smoothstep(1.6, 0., r));
            gl_FragColor = vec4(c, clamp(cover, 0., 1.));
          }`,
      }),
    [],
  )
  useFrame(({ size }) => {
    if (!ref.current) return
    ref.current.visible = passage.w > 0.003
    const u = material.uniforms
    u.uW.value = passage.w
    u.uTurn.value = passage.turn
    u.uSide.value = passage.side
    u.uTime.value = journey.time
    u.uAspect.value = size.width / size.height
    u.uA.value.copy(mood.accent)
    u.uB.value.copy(mood.accent2)
  })
  return <mesh ref={ref} geometry={geometry} material={material} frustumCulled={false} renderOrder={999} visible={false} />
}

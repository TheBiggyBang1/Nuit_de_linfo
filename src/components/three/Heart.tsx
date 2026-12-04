/** A beating heart of clear red liquid: it bends the light of the hall's own sky. */
import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useRef } from 'react'
import { DoubleSide, ShaderMaterial, type Group, type Mesh } from 'three'
import { Model } from '@/components/three/Model'
import { useDisposable } from '@/hooks/three'
import { AIR, AIR_GLSL } from '@/lib/air'
import { NOISE } from '@/lib/glsl'
import { journey } from '@/state/journey'

/** Two pulses, close together, then rest: one heartbeat of period 1.1 s. */
function heartbeat(time: number) {
  const p = (time % 1.1) / 1.1
  const pulse = (at: number, width: number) => Math.exp(-(((p - at) / width) ** 2))
  return pulse(0.12, 0.06) + 0.6 * pulse(0.36, 0.08)
}

export function Heart({ alpha, ...group }: ThreeElements['group'] & { alpha: () => number }) {
  const body = useRef<Group>(null)
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms: { ...AIR, uTime: { value: 0 }, uBeat: { value: 0 }, uAlpha: { value: 0 } },
        transparent: true,
        side: DoubleSide,
        toneMapped: false,
        vertexShader: /* glsl */ `
          ${NOISE}
          uniform float uTime, uBeat; varying vec3 vN, vView, vP;
          void main(){
            vP = (modelMatrix * vec4(position, 1.)).xyz;
            vN = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.);
            mv.xyz += vN * (uBeat * .1 + (vnoise(vP * 1.6 + uTime * .7) - .5) * .12);
            vView = mv.xyz; gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          ${NOISE}${AIR_GLSL}
          uniform float uTime, uBeat, uAlpha; varying vec3 vN, vView, vP;
          void main(){
            mat3 toWorld = transpose(mat3(viewMatrix));
            vec3 v = normalize(vView);
            vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
            float ndv = clamp(dot(n, -v), 0., 1.);
            vec3 flow = (vec3(vnoise(vP * 2.2 + uTime * .35), vnoise(vP * 2.2 - uTime * .3 + 7.), vnoise(vP * 2.2 + 19.)) - .5) * .35;
            vec3 bent = toWorld * refract(v, normalize(n + flow), 1. / 1.33);
            vec3 mirror = toWorld * reflect(v, n);
            float f = .03 + .97 * pow(1. - ndv, 4.);
            // the more liquid the light crosses, the deeper the red
            vec3 absorb = pow(vec3(.5, .02, .035), vec3(.4 + 1.5 * ndv));
            vec3 c = airSky(bent) * absorb * .75 + vec3(.3, .004, .012) * (.25 + .75 * ndv) * (.3 + uBeat * 1.3);
            c += airSky(mirror) * f * .7 + airSunColor * pow(max(dot(mirror, airSun), 0.), 140.) * 1.4;
            c += vec3(1., .9, .85) * pow(max(dot(mirror, normalize(vec3(.3, .9, .3))), 0.), 90.) * .9;
            // kept clearer than the haze around it, or the red would turn to chalk
            gl_FragColor = vec4(mix(c, airApply(c, vView), .25), uAlpha * mix(.84, 1., f));
          }`,
      }),
    [],
  )
  useFrame(() => {
    const a = alpha()
    if (!body.current) return
    body.current.visible = a > 0.01
    const beat = heartbeat(journey.time)
    material.uniforms.uTime.value = journey.time
    material.uniforms.uBeat.value = beat
    material.uniforms.uAlpha.value = a
    body.current.rotation.y = journey.time * 0.22
    body.current.scale.setScalar((0.7 + 0.3 * a) * (1 + 0.035 * beat))
  })
  return (
    <group {...group}>
      <group ref={body}>
        <Model
          id="heart"
          fallback={null}
          onModel={(root) =>
            root.traverse((o) => {
              const mesh = o as Mesh
              if (mesh.isMesh) mesh.material = material
            })
          }
        />
      </group>
    </group>
  )
}

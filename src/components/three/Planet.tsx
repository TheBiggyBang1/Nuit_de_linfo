import type { ThreeElements } from '@react-three/fiber'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { AdditiveBlending, BackSide, Color, ShaderMaterial, SphereGeometry, Vector3, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import type { AssetId } from '@/config/assets'
import { useDisposable } from '@/hooks/three'
import { AIR, AIR_GLSL } from '@/lib/air'
import { NOISE } from '@/lib/glsl'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'
import { Model } from './Model'

type Props = Omit<ThreeElements['group'], 'id'> & {
  id: Extract<AssetId, 'earth' | 'mars'>
  radius: number
  spin?: number
  tilt?: number
  atmosphere: string
  /** Read every frame, so a scene can fade the planet. */
  glow?: () => number
  /** Sunlight on the day side. */
  light?: number
  /** Fixed light direction; by default the sun of the current sky. */
  sun?: [number, number, number]
}

/** A planet lit by its sky: terminator, night lights, ocean glint and a scattering limb. */
export function Planet({ id, radius, spin = 0.03, tilt = 0.4, atmosphere, glow, light = 1.9, sun, ...group }: Props) {
  const body = useRef<Group>(null)
  const uniforms = useDisposable(
    () => ({ uSun: { value: new Vector3(0, 0, 1) }, uColor: { value: new Color(atmosphere) }, uAlpha: { value: 1 }, uLight: { value: light }, dispose() {} }),
    [atmosphere, light],
  )
  const shared = { uSun: uniforms.uSun, uColor: uniforms.uColor, uAlpha: uniforms.uAlpha, uLight: uniforms.uLight }
  const limb = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: BackSide,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { ...AIR, ...shared },
        vertexShader: `varying vec3 vW; varying vec3 vC; varying float vR; varying vec3 vView;
          void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vC = modelMatrix[3].xyz; vR = length(modelMatrix[0].xyz) / 1.22;
            vec4 mv = viewMatrix * w; vView = mv.xyz; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: /* glsl */ `
          ${AIR_GLSL}
          uniform vec3 uSun, uColor; uniform float uAlpha; varying vec3 vW, vC, vView; varying float vR;
          void main(){
            vec3 rd = normalize(vW - cameraPosition);
            vec3 oc = vC - cameraPosition;
            vec3 closest = oc - rd * dot(oc, rd);
            float alt = length(closest) / vR - 1.;
            vec3 n = normalize(-closest);
            float day = smoothstep(-.42, .5, dot(n, uSun));
            float front = pow(max(dot(rd, uSun), 0.), 10.);
            float thin = exp(-max(alt, 0.) * 62.) * 1.5, wide = exp(-max(alt, 0.) * 15.) * .28;
            vec3 c = mix(uColor, vec3(1.), .55) * thin + uColor * wide;
            c = mix(c, c * vec3(1.5, .95, .6), front * (1. - smoothstep(.0, .35, day - .35)));
            gl_FragColor = vec4(c * (day + front * 1.6) * uAlpha * smoothstep(.22, .1, alt) * airFade(vView), 1.);
          }`,
      }),
    [uniforms],
  )
  const surface = useDisposable(
    () =>
      new ShaderMaterial({
        toneMapped: false,
        uniforms: { ...AIR, ...shared, uMap: { value: null }, uEarth: { value: id === 'earth' ? 1 : 0 } },
        vertexShader: `varying vec2 vUv; varying vec3 vN, vW, vP, vView;
          void main(){ vUv = uv; vP = normalize(position); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
            vec4 mv = viewMatrix * w; vView = mv.xyz; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: /* glsl */ `
          ${NOISE}${AIR_GLSL}
          uniform sampler2D uMap; uniform vec3 uSun, uColor; uniform float uAlpha, uLight, uEarth; varying vec2 vUv; varying vec3 vN, vW, vP, vView;
          void main(){
            vec3 t = texture2D(uMap, vUv).rgb;
            float detail = fbm(vP * 46., 3);
            t *= .82 + .36 * detail;
            vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
            float ndl = dot(n, uSun);
            float day = smoothstep(-.06, .5, ndl);
            float lum = dot(t, vec3(.3, .6, .1));
            float ocean = uEarth * smoothstep(.015, .07, t.b - t.r) * smoothstep(.45, .2, lum);
            float land = uEarth * (1. - ocean) * smoothstep(.34, .14, lum);
            vec3 c = t * day * uLight;
            // sunset band along the terminator
            c *= mix(vec3(1.), vec3(1.5, .72, .42), smoothstep(.3, .0, ndl) * smoothstep(-.15, .05, ndl));
            vec3 h = normalize(uSun + v);
            c += vec3(1., .86, .66) * pow(max(dot(n, h), 0.), 90.) * ocean * day * 1.6;
            // cities on the night side
            float city = smoothstep(.62, .84, fbm(vP * 30., 4)) * smoothstep(.45, .8, vnoise(vP * 190.));
            c += vec3(1., .6, .26) * city * land * smoothstep(.02, -.22, ndl) * 1.5;
            float rim = pow(1. - max(dot(n, v), 0.), 3.2);
            c += uColor * rim * smoothstep(-.35, .55, ndl) * .95;
            c = mix(c, uColor * .9 * day, rim * .35 * day);
            gl_FragColor = vec4(airApply(c * uAlpha, vView), 1.);
          }`,
      }),
    [uniforms, id],
  )
  useFrame((_, dt) => {
    if (body.current) body.current.rotation.y += dt * spin * journey.motion
    uniforms.uAlpha.value = (glow?.() ?? 1) * journey.opening
    if (sun) uniforms.uSun.value.set(...sun).normalize()
    else uniforms.uSun.value.copy(mood.sun)
  })
  const sphere = useDisposable(() => new SphereGeometry(1, 96, 64), [])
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
                const map = (mesh.material as MeshStandardMaterial).map
                if (!map) return
                surface.uniforms.uMap.value = map
                mesh.material = surface
              })
            }
          />
        </group>
      </group>
      <mesh geometry={sphere} material={limb} scale={radius * 1.22} renderOrder={1} />
    </group>
  )
}

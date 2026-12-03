/** Sky, stars, drifting dust and fog. Everything here follows the visitor. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, FogExp2, ShaderMaterial, type Group } from 'three'
import { useDisposable, useQuality } from '@/hooks/three'
import { NOISE, SPRITE_FRAGMENT } from '@/lib/glsl'
import { mood } from '@/lib/theme'
import { rng, smooth } from '@/lib/math'
import { journey } from '@/state/journey'

function Sky() {
  const { nebulaOctaves } = useQuality()
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        toneMapped: false,
        defines: { OCT: nebulaOctaves },
        uniforms: {
          uBase: { value: new Color() },
          uNebula: { value: new Color() },
          uNebula2: { value: new Color() },
          uStrength: { value: 0 },
          uHorizon: { value: new Color() },
          uHorizonStrength: { value: 0 },
          uTime: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `
          ${NOISE}
          uniform vec3 uBase, uNebula, uNebula2, uHorizon; uniform float uStrength, uHorizonStrength, uTime;
          varying vec3 vDir;
          void main(){
            vec3 d = normalize(vDir);
            float n = fbm(d * 2.4 + vec3(0., uTime * .004, 3.), OCT);
            float m = fbm(d * 5.1 + n * 1.7 + 9., OCT);
            float cloud = smoothstep(.42, .82, n) * (.35 + m);
            vec3 c = uBase + mix(uNebula, uNebula2, smoothstep(.35, .7, m)) * cloud * uStrength * .42;
            c += uNebula * .07 * uStrength * exp(-abs(d.y) * 4.);
            float h = exp(-max(d.y + .02, 0.) * 5.2) * smoothstep(-.5, .0, d.y);
            c += uHorizon * h * uHorizonStrength * (.42 + .5 * smoothstep(.2, -1., d.z));
            gl_FragColor = vec4(c, 1.);
          }`,
      }),
    [nebulaOctaves],
  )
  useFrame(() => {
    const u = material.uniforms
    u.uBase.value.copy(mood.background)
    u.uNebula.value.copy(mood.nebula)
    u.uNebula2.value.copy(mood.accent2).multiplyScalar(0.4)
    u.uStrength.value = mood.nebulaStrength * smooth(0.25, 1, journey.opening)
    u.uHorizon.value.copy(mood.horizon)
    u.uHorizonStrength.value = mood.horizonStrength
    u.uTime.value = journey.time
  })
  return (
    <mesh material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[700, 32, 24]} />
    </mesh>
  )
}

function Stars() {
  const { stars } = useQuality()
  const dpr = useThree((s) => s.viewport.dpr)
  const geometry = useDisposable(() => {
    const r = rng(7)
    const pos = new Float32Array(stars * 3)
    const col = new Float32Array(stars * 3)
    const size = new Float32Array(stars)
    const palette = ['#ffffff', '#cfe0ff', '#fff0d8', '#b9ccff', '#ffd9c4'].map((c) => new Color(c))
    for (let i = 0; i < stars; i++) {
      const z = r() * 2 - 1
      const a = r() * Math.PI * 2
      const s = Math.sqrt(1 - z * z)
      pos.set([Math.cos(a) * s * 650, z * 650, Math.sin(a) * s * 650], i * 3)
      const c = palette[Math.floor(r() * palette.length)]
      const b = 0.25 + 0.75 * Math.pow(r(), 2.2)
      col.set([c.r * b, c.g * b, c.b * b], i * 3)
      size[i] = 0.9 + Math.pow(r(), 9) * 4.2
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aColor', new BufferAttribute(col, 3))
    g.setAttribute('aSize', new BufferAttribute(size, 1))
    return g
  }, [stars])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uDpr: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute vec3 aColor; attribute float aSize; uniform float uTime, uFade, uDpr;
          varying vec3 vColor; varying float vAlpha;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.);
            gl_Position = projectionMatrix * mv;
            float tw = .75 + .25 * sin(uTime * (1. + fract(aSize * 13.) * 2.) + position.x);
            vColor = aColor * tw; vAlpha = uFade;
            gl_PointSize = (aSize + 1.1) * uDpr * 1.25;
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [],
  )
  useFrame(() => {
    material.uniforms.uTime.value = journey.time
    // stars recede as daylight arrives over the restored landscape
    material.uniforms.uFade.value = smooth(0.02, 0.5, journey.opening) * (1 - mood.horizonStrength * 0.75)
    material.uniforms.uDpr.value = dpr
  })
  return <points geometry={geometry} material={material} renderOrder={-9} frustumCulled={false} />
}

const BOX = 46

function Dust() {
  const { dust } = useQuality()
  const dpr = useThree((s) => s.viewport.dpr)
  const geometry = useDisposable(() => {
    const r = rng(21)
    const pos = new Float32Array(dust * 3)
    const seed = new Float32Array(dust)
    for (let i = 0; i < dust; i++) {
      pos.set([r() * BOX, r() * BOX, r() * BOX], i * 3)
      seed[i] = r()
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 1))
    return g
  }, [dust])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uTime: { value: 0 }, uColor: { value: new Color() }, uFade: { value: 0 }, uDpr: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute float aSeed; uniform float uTime, uFade, uDpr; uniform vec3 uColor;
          varying vec3 vColor; varying float vAlpha;
          void main(){
            vec3 drift = vec3(sin(uTime * .11 + aSeed * 40.) * 1.4, uTime * (.10 + aSeed * .16), cos(uTime * .09 + aSeed * 60.) * 1.4);
            // an endless field: the box wraps around the camera
            vec3 p = mod(position + drift - cameraPosition, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
            vec4 mv = viewMatrix * vec4(p + cameraPosition, 1.);
            gl_Position = projectionMatrix * mv;
            float d = -mv.z;
            vAlpha = uFade * smoothstep(.6, 4., d) * smoothstep(${(BOX / 2).toFixed(1)}, 9., d) * (.25 + .75 * aSeed) * .55;
            vColor = uColor;
            gl_PointSize = min((.6 + aSeed * 1.1) * 26. / max(d, .5), 9.) * uDpr;
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [],
  )
  useFrame(() => {
    const u = material.uniforms
    u.uTime.value = journey.time
    u.uColor.value.copy(mood.dust)
    u.uFade.value = smooth(0.1, 0.7, journey.opening)
    u.uDpr.value = dpr
  })
  return <points geometry={geometry} material={material} frustumCulled={false} />
}

export function Atmosphere() {
  const scene = useThree((s) => s.scene)
  const follow = useRef<Group>(null)
  const fog = useMemo(() => new FogExp2('#000000', 0.01), [])
  useEffect(() => {
    scene.fog = fog
    return () => {
      scene.fog = null
    }
  }, [scene, fog])
  useFrame(({ camera }) => {
    follow.current?.position.copy(camera.position)
    fog.color.copy(mood.fog)
    fog.density = mood.fogDensity
  })
  return (
    <>
      <group ref={follow}>
        <Sky />
        <Stars />
      </group>
      <Dust />
    </>
  )
}

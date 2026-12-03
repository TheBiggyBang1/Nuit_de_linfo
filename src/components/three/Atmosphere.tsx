/** Sky, stars, drifting mist and dust. Everything here follows the visitor. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, FogExp2, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, ShaderMaterial, type Group } from 'three'
import { useDisposable, useQuality } from '@/hooks/three'
import { AIR, AIR_GLSL } from '@/lib/air'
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
          ...AIR,
          uTime: { value: 0 },
          uClouds: { value: 0 },
          uCloud: { value: new Color() },
          uLit: { value: new Color() },
          uNebula: { value: 0 },
          uA: { value: new Color() },
          uB: { value: new Color() },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `
          ${NOISE}${AIR_GLSL}
          uniform vec3 uCloud, uLit, uA, uB; uniform float uTime, uClouds, uNebula; varying vec3 vDir;
          void main(){
            vec3 d = normalize(vDir);
            vec3 c = airSky(d);
            if (uNebula > .01) {
              vec3 q = d * 1.9 + vec3(0., 0., uTime * .002);
              float w = fbm(q + 4., OCT);
              float n = fbm(q * 1.4 + w * 2.1, OCT);
              float m = fbm(q * 3.2 + n * 2.4 + 9., OCT);
              float gas = smoothstep(.36, .86, n) * (.25 + m * 1.2);
              float lanes = smoothstep(.62, .4, fbm(q * 2.3 + m * 1.6 + 31., OCT));
              vec3 tint = mix(uA * vec3(.35, .3, .6), uB, smoothstep(.36, .64, m));
              c += tint * gas * (.18 + .82 * lanes) * uNebula * .62;
              c += uB * pow(max(gas, 0.), 3.) * uNebula * .5;
            }
            float s = max(dot(d, airSun), 0.);
            if (uClouds > .01 && d.y > 0.) {
              vec2 p = d.xz / (d.y + .14);
              float n = fbm(vec3(p * vec2(.9, 1.5) + vec2(uTime * .006, 0.), uTime * .004), OCT);
              float e = fbm(vec3(p * vec2(.9, 1.5) + airSun.xz * .22 + vec2(uTime * .006, 0.), uTime * .004), OCT);
              float m = smoothstep(.44, .74, n + (uClouds - .7) * .25);
              float lit = clamp(.5 + (n - e) * 3.6, 0., 1.);
              vec3 k = mix(uCloud, uLit, lit * (.3 + .7 * pow(s, 2.))) + airSunColor * pow(s, 14.) * (1. - m) * .9;
              k = mix(k * .55, c, .28);
              c = mix(c, k, m * uClouds * smoothstep(.015, .16, d.y) * smoothstep(1.2, .3, d.y));
            }
            float disc = acos(clamp(s, 0., 1.));
            c += airSunColor * airGlow.w * smoothstep(airGlow.z * 1.12, airGlow.z * .88, disc) * step(.0001, airGlow.z) * smoothstep(-.012, .012, d.y + .008);
            gl_FragColor = vec4(max(c, 0.), 1.);
          }`,
      }),
    [nebulaOctaves],
  )
  useFrame(() => {
    const u = material.uniforms
    u.uTime.value = journey.time
    u.uClouds.value = mood.clouds
    u.uCloud.value.copy(mood.cloud)
    u.uLit.value.copy(mood.cloudLit)
    u.uNebula.value = mood.nebula * journey.opening
    u.uA.value.copy(mood.accent)
    u.uB.value.copy(mood.accent2)
  })
  return (
    <mesh material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[900, 48, 32]} />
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
      pos.set([Math.cos(a) * s * 850, z * 850, Math.sin(a) * s * 850], i * 3)
      const c = palette[Math.floor(r() * palette.length)]
      const b = 0.14 + 0.86 * Math.pow(r(), 3.4)
      col.set([c.r * b, c.g * b, c.b * b], i * 3)
      size[i] = 0.5 + Math.pow(r(), 14) * 3.6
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
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uDpr: { value: 1 }, uFloor: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec3 aColor; attribute float aSize; uniform float uTime, uFade, uDpr, uFloor;
          varying vec3 vColor; varying float vAlpha;
          void main(){
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
            float tw = .78 + .22 * sin(uTime * (1. + fract(aSize * 13.) * 2.) + position.x);
            vColor = aColor * tw * 1.9;
            vAlpha = uFade * mix(1., smoothstep(.03, .32, position.y / 850.), uFloor);
            gl_PointSize = (aSize + 1.1) * uDpr * 1.7;
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [],
  )
  useFrame(() => {
    const u = material.uniforms
    u.uTime.value = journey.time
    u.uFade.value = smooth(0.02, 0.5, journey.opening) * mood.stars
    u.uFloor.value = mood.fog > 0.001 ? 1 : 0
    u.uDpr.value = dpr
  })
  return <points geometry={geometry} material={material} renderOrder={-9} frustumCulled={false} />
}

/** Sheets of mist at several depths: they separate foreground, subject and horizon. */
function Mist() {
  const geometry = useDisposable(() => {
    const plane = new PlaneGeometry(1, 1)
    const g = new InstancedBufferGeometry()
    g.index = plane.index
    g.setAttribute('position', plane.getAttribute('position'))
    g.setAttribute('uv', plane.getAttribute('uv'))
    const r = rng(51)
    const N = 12
    const a = new Float32Array(N * 4)
    for (let i = 0; i < N; i++) a.set([(r() - 0.5) * 120, 1.5 + r() * 3, -78 + (i / N) * 92, r()], i * 4)
    g.setAttribute('aSeed', new InstancedBufferAttribute(a, 4))
    return g
  }, [])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: { ...AIR, uTime: { value: 0 }, uFade: { value: 0 }, uOrigin: { value: mood.origin } },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; uniform float uTime; uniform vec3 uOrigin; varying vec2 vUv; varying vec3 vView; varying float vS;
          void main(){
            vUv = uv; vS = aSeed.w;
            vec3 c = uOrigin + aSeed.xyz + vec3(sin(uTime * .03 + aSeed.w * 30.) * 14., 0., 0.);
            vec2 size = vec2(70. + aSeed.w * 50., 9. + aSeed.w * 7.);
            vec3 right = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]));
            vec4 mv = viewMatrix * vec4(c + right * position.x * size.x + vec3(0., position.y * size.y, 0.), 1.);
            vView = mv.xyz; gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          ${NOISE}${AIR_GLSL}
          uniform float uTime, uFade; varying vec2 vUv; varying vec3 vView; varying float vS;
          void main(){
            vec2 e = smoothstep(vec2(0.), vec2(.3, .45), vUv) * smoothstep(vec2(0.), vec2(.3, .5), 1. - vUv);
            float n = fbm(vec3(vUv * vec2(5., 1.5) + vS * 40. - vec2(uTime * .02, 0.), uTime * .03 + vS * 9.), 4);
            float a = e.x * e.y * smoothstep(.28, .8, n) * uFade * smoothstep(5., 22., -vView.z);
            vec3 d = normalize(airWorld(vView));
            gl_FragColor = vec4(airSky(normalize(vec3(d.x, max(d.y, 0.) + .03, d.z))) * 1.12, a * .6);
          }`,
      }),
    [],
  )
  useFrame(() => {
    material.uniforms.uTime.value = journey.time
    material.uniforms.uFade.value = mood.mist * journey.opening
    material.visible = mood.mist > 0.01
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={6} />
}

const BOX = 40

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
            vec3 drift = vec3(sin(uTime * .11 + aSeed * 40.) * 1.4 + uTime * .12, uTime * (.05 + aSeed * .1), cos(uTime * .09 + aSeed * 60.) * 1.4);
            // an endless field: the box wraps around the camera
            vec3 p = mod(position + drift - cameraPosition, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
            vec4 mv = viewMatrix * vec4(p + cameraPosition, 1.);
            gl_Position = projectionMatrix * mv;
            float d = -mv.z;
            vAlpha = uFade * smoothstep(.6, 4., d) * smoothstep(${(BOX / 2).toFixed(1)}, 7., d) * (.2 + .8 * aSeed * aSeed) * .4;
            vColor = uColor;
            // motes near the lens fall out of focus
            float blur = smoothstep(5., 1., d);
            vAlpha *= 1. - blur * .8;
            gl_PointSize = min((.5 + aSeed) * 20. / max(d, .5), 7. + blur * 16.) * uDpr;
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [],
  )
  useFrame(() => {
    const u = material.uniforms
    u.uTime.value = journey.time
    u.uColor.value.copy(mood.dustColor)
    u.uFade.value = smooth(0.1, 0.7, journey.opening) * mood.dust
    u.uDpr.value = dpr
  })
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={7} />
}

export function Atmosphere() {
  const scene = useThree((s) => s.scene)
  const follow = useRef<Group>(null)
  // only switches the fog path on: its colour and density come from lib/air
  const fog = useMemo(() => new FogExp2('#000000', 0.01), [])
  useEffect(() => {
    scene.fog = fog
    return () => {
      scene.fog = null
    }
  }, [scene, fog])
  useFrame(({ camera }) => void follow.current?.position.copy(camera.position))
  return (
    <>
      <group ref={follow}>
        <Sky />
        <Stars />
      </group>
      <Mist />
      <Dust />
    </>
  )
}

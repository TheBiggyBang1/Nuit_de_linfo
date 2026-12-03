/** A still, endless water plane: the ground of most halls, and the mirror that doubles them. */
import { useFrame } from '@react-three/fiber'
import { Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { useDisposable, useQuality } from '@/hooks/three'
import { AIR, AIR_GLSL } from '@/lib/air'
import { NOISE } from '@/lib/glsl'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'

/** Centre (hall-local x, z) and strength of the rings spreading on the surface. */
export const ripples = { at: new Vector2(0, 0), strength: 0 }

const VERTEX = /* glsl */ `
uniform mat4 textureMatrix; varying vec4 vProj; varying vec3 vWorld, vView;
void main(){
  vProj = textureMatrix * vec4(position, 1.);
  vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz;
  vec4 mv = viewMatrix * w; vView = mv.xyz; gl_Position = projectionMatrix * mv;
}`
const FRAGMENT = /* glsl */ `
${NOISE}${AIR_GLSL}
uniform sampler2D tDiffuse; uniform vec3 uDeep, uOrigin, uGlow, uGlowAt; uniform vec2 uRippleAt; uniform float uTime, uRipple, uChop;
varying vec4 vProj; varying vec3 vWorld, vView;
float waves(vec2 p){
  return vnoise(vec3(p * .22, uTime * .16)) * 1.1 + vnoise(vec3(p * .75 + 7., uTime * .34)) * .42 + vnoise(vec3(p * vec2(2.4, 3.1) + 3., uTime * .6)) * .12;
}
void main(){
  vec2 p = vWorld.xz - uOrigin.xz;
  float dist = length(vView);
  float near = exp(-dist * .012);
  float e = .05 + dist * .004;
  float h = waves(p);
  vec2 g = vec2(waves(p + vec2(e, 0.)) - h, waves(p + vec2(0., e)) - h) / e;
  vec2 rp = p - uRippleAt; float rr = length(rp);
  g += rp / max(rr, .01) * sin(rr * 3.4 - uTime * 2.1) * exp(-rr * .14) * uRipple * .5 * smoothstep(0., .6, rr);
  g *= uChop * (.18 + .82 * near);
  vec3 n = normalize(vec3(-g.x * .13, 1., -g.y * .13));
  vec3 v = normalize(cameraPosition - vWorld);
  float f = .035 + .965 * pow(1. - max(dot(n, v), 0.), 4.2);
  vec3 refl;
  #ifdef MIRROR
    vec2 uv = vProj.xy / vProj.w + n.xz * vec2(.16, .34) * (.3 + .7 * near);
    refl = texture2D(tDiffuse, uv).rgb * .75 + texture2D(tDiffuse, uv + vec2(0., .0032)).rgb * .25;
  #else
    vec3 r = reflect(-v, n); refl = airSky(normalize(vec3(r.x, abs(r.y), r.z)));
  #endif
  refl = min(refl, vec3(24.));
  vec3 gl = uGlow / (1. + dot(vWorld - uGlowAt, vWorld - uGlowAt) * .006);
  vec3 c = uDeep * (1. + gl) + gl * .012 + refl * clamp(f * 1.18, 0., 1.);
  gl_FragColor = vec4(airApply(c, vView), 1.);
}`

export function Water() {
  const { reflector } = useQuality()
  const mesh = useDisposable(() => {
    const uniforms = {
      ...AIR,
      tDiffuse: { value: null },
      color: { value: null },
      textureMatrix: { value: null },
      uDeep: { value: mood.waterColor },
      uOrigin: { value: mood.origin },
      uGlow: { value: mood.glowColor.clone() },
      uGlowAt: { value: mood.glowAt },
      uRippleAt: { value: ripples.at },
      uTime: { value: 0 },
      uRipple: { value: 0 },
      uChop: { value: 1 },
    }
    const geometry = new PlaneGeometry(2400, 2400)
    let m: Mesh
    if (reflector > 0) {
      m = new Reflector(geometry, { textureWidth: 1400 * reflector, textureHeight: 700 * reflector, multisample: 0, clipBias: 0.001, shader: { name: 'Water', uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT } })
      ;(m.material as ShaderMaterial).defines = { MIRROR: 1 }
    } else {
      const { textureMatrix: _t, color: _c, tDiffuse: _d, ...rest } = uniforms
      m = new Mesh(geometry, new ShaderMaterial({ uniforms: { ...rest }, vertexShader: VERTEX.replace('uniform mat4 textureMatrix; ', '').replace('textureMatrix * ', ''), fragmentShader: FRAGMENT }))
    }
    m.rotation.x = -Math.PI / 2
    m.frustumCulled = false
    return Object.assign(m, {
      dispose() {
        geometry.dispose()
        if ('getRenderTarget' in m) (m as unknown as Reflector).getRenderTarget().dispose()
        ;(m.material as ShaderMaterial).dispose()
      },
    })
  }, [reflector])

  useFrame(({ camera }) => {
    mesh.visible = mood.water > 0.5 && journey.opening > 0.01
    if (!mesh.visible) return
    mesh.position.set(camera.position.x, mood.origin.y, camera.position.z)
    const u = (mesh.material as ShaderMaterial).uniforms
    u.uDeep.value.copy(mood.waterColor)
    u.uOrigin.value.copy(mood.origin)
    u.uGlow.value.copy(mood.glowColor).multiplyScalar(mood.glowGain)
    u.uGlowAt.value.copy(mood.glowAt)
    u.uRippleAt.value.copy(ripples.at)
    u.uTime.value = journey.time
    u.uRipple.value = ripples.strength
    u.uChop.value = mood.ripple
  }, 0.6)

  return <primitive object={mesh} dispose={null} />
}

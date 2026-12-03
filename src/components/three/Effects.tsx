/** The lens and the film stock: halation, light shafts, tone curve, colour grade, grain. */
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { BlendFunction, Effect, ToneMappingMode } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { Color, PerspectiveCamera, Uniform, Vector2, Vector3 } from 'three'
import { useQuality } from '@/hooks/three'
import { passage } from '@/lib/passage'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'
import { useStore } from '@/state/store'

/** Screen-space shafts: bright pixels are smeared away from the sun, silhouettes cut into them. */
class ShaftsEffect extends Effect {
  constructor(samples: number) {
    super(
      'Shafts',
      /* glsl */ `
      uniform vec2 uSun; uniform float uStrength, uAspect;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        if (uStrength < .004) { outputColor = inputColor; return; }
        vec2 step2 = (uSun - uv) * (.82 / float(N));
        float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        vec2 p = uv + step2 * j; vec3 acc = vec3(0.); float w = 1.;
        for (int i = 0; i < N; i++) {
          vec3 s = min(texture2D(inputBuffer, clamp(p, .002, .998)).rgb, vec3(5.));
          float l = max(s.r, max(s.g, s.b));
          acc += s * smoothstep(.8, 2.4, l) * w; w *= DECAY; p += step2;
        }
        vec2 q = (uv - uSun) * vec2(uAspect, 1.);
        outputColor = vec4(inputColor.rgb + acc / float(N) * uStrength * exp(-dot(q, q) * .55), inputColor.a);
      }`,
      {
        blendFunction: BlendFunction.NORMAL,
        defines: new Map([
          ['N', String(samples)],
          ['DECAY', samples > 24 ? '.955' : '.93'],
        ]),
        uniforms: new Map<string, Uniform>([
          ['uSun', new Uniform(new Vector2(0.5, 0.6))],
          ['uStrength', new Uniform(0)],
          ['uAspect', new Uniform(2.2)],
        ]),
      },
    )
  }
}

class GradeEffect extends Effect {
  constructor() {
    super(
      'Grade',
      /* glsl */ `
      uniform vec3 uShadow, uHigh; uniform float uTime, uGrain, uDip;
      float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        // graded in display space, where the eye judges it
        vec3 c = pow(max(inputColor.rgb, 0.), vec3(1. / 2.2));
        float l = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(l), c, 1.08);
        // split tone: cool shadows, warm light, and blacks that are never quite black
        c += uShadow * (1. - smoothstep(0., .5, l)) * .06;
        c = mix(c, c * uHigh, smoothstep(.35, 1., l) * .55);
        c = mix(c, c * c * (3. - 2. * c), .38);
        vec2 q = (uv - .5) * vec2(1.15, .9);
        c *= 1. - smoothstep(.16, .62, dot(q, q) * 1.35) * .42;
        float g = rnd(uv * 917. + fract(uTime) * 71.) + rnd(uv * 531. - fract(uTime * 1.7) * 37.) - 1.;
        c += g * uGrain * (1. - l * .7);
        outputColor = vec4(pow(max(c, 0.), vec3(2.2)) * (1. - uDip), inputColor.a);
      }`,
      {
        blendFunction: BlendFunction.NORMAL,
        uniforms: new Map<string, Uniform>([
          ['uShadow', new Uniform(new Color('#2f6fb0'))],
          ['uHigh', new Uniform(new Color('#fff0dc'))],
          ['uTime', new Uniform(0)],
          ['uGrain', new Uniform(0.026)],
          ['uDip', new Uniform(0)],
        ]),
      },
    )
  }
}

const p = new Vector3()
const fwd = new Vector3()

export function Effects() {
  const { post } = useQuality()
  const tier = useStore((s) => s.tier)
  const reduced = useStore((s) => s.reducedMotion)
  const size = useThree((s) => s.size)
  const shafts = useMemo(() => new ShaftsEffect(tier === 'high' ? 36 : 18), [tier])
  const grade = useMemo(() => new GradeEffect(), [])
  useEffect(() => () => shafts.dispose(), [shafts])
  useEffect(() => () => grade.dispose(), [grade])

  useFrame(({ camera, gl }) => {
    gl.toneMappingExposure = mood.exposure
    const cam = camera as PerspectiveCamera
    p.copy(cam.position).addScaledVector(mood.sun, 100).project(cam)
    cam.getWorldDirection(fwd)
    const ahead = Math.max(0, fwd.dot(mood.sun))
    const sun = shafts.uniforms.get('uSun')!.value as Vector2
    sun.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5)
    const off = Math.max(0, Math.hypot(sun.x - 0.5, sun.y - 0.5) - 0.5)
    shafts.uniforms.get('uStrength')!.value = ahead > 0.1 ? mood.shafts * 1.5 * Math.max(0, 1 - off * 1.4) * journey.opening : 0
    shafts.uniforms.get('uAspect')!.value = size.width / size.height
    const g = grade.uniforms
    g.get('uTime')!.value = reduced ? 0 : journey.time
    g.get('uShadow')!.value.copy(mood.zenith).lerp(mood.accent, 0.25).multiplyScalar(0.8)
    g.get('uDip')!.value = passage.dip
  }, 0.7)

  if (!post)
    return (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <primitive object={grade} />
      </EffectComposer>
    )
  return (
    <EffectComposer multisampling={tier === 'high' ? 4 : 0} enableNormalPass={false}>
      <Bloom mipmapBlur intensity={0.62} luminanceThreshold={0.6} luminanceSmoothing={0.5} radius={0.82} />
      <primitive object={shafts} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <primitive object={grade} />
    </EffectComposer>
  )
}

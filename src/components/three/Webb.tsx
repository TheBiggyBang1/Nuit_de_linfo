/**
 * The James Webb Space Telescope: NASA's model with its eighteen mirror segments rebuilt, polished
 * gold that reflects a real sky, and sunshield layers as thin and creased as the foil they are.
 */
import { useThree, type ThreeElements } from '@react-three/fiber'
import { useMemo } from 'react'
import { BackSide, Color, DoubleSide, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, type Group, type MeshStandardMaterial, type Texture, type WebGLRenderer } from 'three'
import { Model } from '@/components/three/Model'
import { useDisposable } from '@/hooks/three'
import { NOISE } from '@/lib/glsl'

/** What the telescope sees around it: black sky, banks of lit dust, and the sun behind its shield. */
function surroundings(gl: WebGLRenderer) {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec3 vD;
      float lobe(vec3 d, vec3 to, float k){ return pow(max(dot(d, normalize(to)), 0.), k); }
      void main(){
        vec3 d = normalize(vD);
        float n = fbm(d * 2.6 + 3., 5), m = fbm(d * 6. + 11., 4);
        float bank = smoothstep(.42, .72, n + (m - .5) * .35);
        vec3 c = vec3(.012, .013, .024);
        // a long bright cloud crosses the half of the sky the mirror looks at
        float belt = exp(-pow((d.y - .12 - d.x * .28) * 2.6, 2.));
        c += mix(vec3(.5, .4, .42), vec3(1.5, 1.25, 1.05), m) * bank * (.25 + 1.5 * belt);
        c += vec3(1.8, 1.65, 1.5) * lobe(d, vec3(.75, .42, .6), 7.);
        c += vec3(.35, .42, .75) * lobe(d, vec3(-.8, .5, .35), 5.);
        c += vec3(.5, .5, .66) * lobe(d, vec3(-.25, 1., .3), 2.5) * (.45 + n);
        c += vec3(6., 5.4, 4.6) * lobe(d, vec3(.2, -.9, -.45), 26.);
        gl_FragColor = vec4(c, 1.);
      }`,
  })
  const geometry = new SphereGeometry(10, 48, 32)
  const scene = new Scene()
  scene.add(new Mesh(geometry, material))
  const pmrem = new PMREMGenerator(gl)
  const target = pmrem.fromScene(scene, 0, 0.1, 50)
  pmrem.dispose()
  geometry.dispose()
  material.dispose()
  return target
}

/** Creases of hand-laid foil, as a bump derived on screen: the model carries no textures. */
function crease(m: MeshStandardMaterial, scale: number, depth: number) {
  m.customProgramCacheKey = () => `crease${scale}/${depth}`
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRaw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRaw = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRaw;\n${NOISE}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 q = vRaw * ${scale.toFixed(2)};
          float a = abs(vnoise(q) - .5) + abs(vnoise(q * 2.3 + 5.) - .5) * .5 + abs(vnoise(q * 5.1 + 9.) - .5) * .22;
          // fades before it turns to noise in the distance
          float fade = 1. / (1. + 60. * length(fwidth(q)));
          float h = a * ${depth.toFixed(3)} * fade;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
          normal = normalize(abs(det) * normal - grad);
        }`,
      )
  }
}

interface Finish {
  color: [number, number, number]
  metal: number
  rough: number
  env?: number
  crease?: [scale: number, depth: number]
}

/** First match wins. Colours are linear. */
const FINISHES: [RegExp, Finish][] = [
  [/^mirror$/, { color: [1, 0.66, 0.22], metal: 1, rough: 0.045, env: 1.25 }],
  [/^mirror_edge|TopReflector|gold|bronze/, { color: [0.86, 0.5, 0.15], metal: 1, rough: 0.32 }],
  [/FoilLayer[1-4]/, { color: [0.74, 0.71, 0.78], metal: 1, rough: 0.2, crease: [0.8, 0.05] }],
  [/PURPLEY|pmli|smli/, { color: [0.6, 0.36, 0.52], metal: 0.95, rough: 0.26, crease: [1.4, 0.05] }],
  [/silverfoil/, { color: [0.62, 0.61, 0.6], metal: 1, rough: 0.28, crease: [5, 0.05] }],
  [/SolarPanel/, { color: [0.02, 0.035, 0.14], metal: 0.5, rough: 0.16 }],
  [/mirror|silver/, { color: [0.78, 0.78, 0.78], metal: 1, rough: 0.2 }],
  [/black/, { color: [0.014, 0.014, 0.016], metal: 0.2, rough: 0.5 }],
  [/bracket/, { color: [0.13, 0.13, 0.14], metal: 0.6, rough: 0.42 }],
]

function finish(root: Group, env: Texture) {
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    const m = mesh.material as MeshStandardMaterial
    const look = FINISHES.find(([name]) => name.test(m.name))?.[1]
    m.envMap = env
    m.envMapIntensity = look?.env ?? 1
    m.side = DoubleSide
    if (look) {
      m.color = new Color(...look.color)
      m.metalness = look.metal
      m.roughness = look.rough
      if (look.crease) crease(m, ...look.crease)
    } else {
      m.roughness = 0.55
    }
    m.needsUpdate = true
  })
}

export function Webb(props: ThreeElements['group']) {
  const gl = useThree((s) => s.gl)
  const target = useDisposable(() => surroundings(gl), [gl])
  const prepare = useMemo(() => (root: Group) => finish(root, target.texture), [target])
  return (
    <group {...props}>
      <Model id="jwst" onModel={prepare} />
    </group>
  )
}

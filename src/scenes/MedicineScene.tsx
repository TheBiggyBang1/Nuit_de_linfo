/**
 * Exhibition 02. Droplets leave the vaccine's needle, spiral upward and assemble the double
 * helix. A faulty sequence is marked, then rewritten as time moves into the future.
 */
import { useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  MathUtils,
  ShaderMaterial,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
} from 'three'
import { Model } from '@/components/three/Model'
import { HALL_POSITION, THEMES } from '@/config/world'
import { useDisposable, useExhibit, useQuality } from '@/hooks/three'
import { NOISE, SPRITE_FRAGMENT } from '@/lib/glsl'
import { lerp, rng, smooth } from '@/lib/math'

const CENTER_Y = 5.8
const HEIGHT = 9

export function MedicineScene() {
  const { particles } = useQuality()
  const dpr = useThree((s) => s.viewport.dpr)
  const syringe = useRef<Group>(null)
  const syringeFloat = useRef<Group>(null)
  const dna = useRef<Group>(null)
  const dnaSpin = useRef<Group>(null)
  const scanner = useRef<Group>(null)
  const scannerMaterial = useRef<MeshBasicMaterial>(null)
  const profile = useRef<Group>(null)

  // shared by the injected DNA shader
  const dnaUniforms = useMemo(
    () => ({
      uReveal: { value: 0 },
      uTime: { value: 0 },
      uMark: { value: 0 },
      uFix: { value: 0 },
      uScan: { value: 0 },
      uCyan: { value: new Color('#6fe9ff') },
      uBad: { value: new Color('#ff3d6e') },
      uGood: { value: new Color('#7dffcf') },
    }),
    [],
  )

  /** Adds a dissolve reveal and highlighted base-pair bands to the original DNA material. */
  const enhance = (root: Group) => {
    root.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const source = mesh.material as MeshStandardMaterial
      const m = source.clone()
      m.envMapIntensity = 1.3
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, dnaUniforms)
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vWorldDna;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvWorldDna = (modelMatrix * vec4(transformed, 1.)).xyz;')
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            varying vec3 vWorldDna;
            uniform float uReveal, uTime, uMark, uFix, uScan; uniform vec3 uCyan, uBad, uGood;
            ${NOISE}
            float band(float y, float c, float w){ return smoothstep(w, w * .35, abs(y - c)); }`,
          )
          .replace(
            '#include <clipping_planes_fragment>',
            `#include <clipping_planes_fragment>
            float hDna = (vWorldDna.y - ${(CENTER_Y - HEIGHT / 2).toFixed(2)}) / ${HEIGHT.toFixed(2)};
            float edgeDna = uReveal * 1.2 - hDna - .12 * vnoise(vWorldDna * 5.);
            if (edgeDna < 0.) discard;`,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            totalEmissiveRadiance += uCyan * smoothstep(.07, 0., edgeDna) * 2.4 * step(uReveal, .995);
            float blink = .65 + .35 * sin(uTime * 4.);
            float bands = band(hDna, .34, .022) + band(hDna, .71, .022);
            float target = band(hDna, .55, .035);
            totalEmissiveRadiance += uCyan * bands * uMark * .9;
            totalEmissiveRadiance += mix(uBad * (1.5 * blink), uGood * 1.5, uFix) * target * uMark;
            totalEmissiveRadiance += uCyan * band(hDna, uScan, .012) * 2.;`,
          )
      }
      mesh.material = m
    })
  }

  // ── droplets that become the helix ──
  const geometry = useDisposable(() => {
    const n = Math.round(2400 * particles)
    const r = rng(2020)
    const seed = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) seed.set([r(), r(), r(), i / n], i * 4)
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 4))
    return g
  }, [particles])
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uFlow: { value: 0 },
          uFade: { value: 0 },
          uFuture: { value: 0 },
          uDpr: { value: 1 },
          uColor: { value: new Color(THEMES.medicine.accent) },
          uGood: { value: new Color('#7dffcf') },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; uniform float uTime, uFlow, uFade, uFuture, uDpr; uniform vec3 uColor, uGood;
          varying vec3 vColor; varying float vAlpha;
          void main(){
            float k = clamp(uFlow * 1.9 - aSeed.x * .9, 0., 1.);
            k = k * k * (3. - 2. * k);
            float h = aSeed.w;
            float strand = step(.5, aSeed.y) * 3.14159;
            float a = h * 15.7 + strand + uTime * .35;
            // a minority become rungs between the strands
            float rung = step(.8, aSeed.z);
            float rad = mix(1.55, (aSeed.y * 2. - 1.) * 1.5, rung);
            vec3 helix = vec3(cos(a) * rad, (h - .5) * ${HEIGHT.toFixed(1)}, sin(a) * rad) + (vec3(aSeed.y, aSeed.z, aSeed.x) - .5) * .12;
            vec3 tip = vec3(0., -1.9, 0.) + (aSeed.yzx - .5) * .08;
            // spiral outward and up on the way
            float w = 1. - k;
            float sa = aSeed.z * 6.28 + w * 5.;
            vec3 orbit = vec3(cos(sa), (aSeed.y - .5) * 1.2, sin(sa)) * (1.2 + aSeed.x * 2.6) * sin(k * 3.14159);
            vec3 p = mix(tip, helix, k) + orbit;
            p += helix * uFuture * vec3(.5 + aSeed.x * .9, 0., .5 + aSeed.x * .9) * step(.55, aSeed.x);
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            gl_Position = projectionMatrix * mv;
            vColor = mix(uColor, uGood, uFuture * step(.55, aSeed.x)) * .9;
            vAlpha = uFade * smoothstep(0., .06, k) * (.35 + .65 * aSeed.y);
            gl_PointSize = (.5 + aSeed.z * .8) * 105. / -mv.z * uDpr;
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [],
  )

  const group = useExhibit('medicine', ({ t, time, dt }) => {
    const reveal = smooth(0.05, 0.17, t)
    const toDna = smooth(0.25, 0.4, t)
    const shift = smooth(0.46, 0.58, t)
    const future = smooth(0.56, 0.72, t)

    if (syringe.current) {
      // the needle points straight down, then the whole vaccine rises out of the story
      syringe.current.position.y = CENTER_Y + 1.1 + toDna * 7.5
      syringe.current.rotation.z = lerp(0.5, 0, smooth(0.14, 0.26, t))
      syringe.current.scale.setScalar(0.4 + 0.6 * reveal - 0.45 * toDna)
      syringe.current.visible = reveal > 0.01 && toDna < 0.99
    }
    if (syringeFloat.current) {
      syringeFloat.current.rotation.y += dt * 0.35
      syringeFloat.current.position.y = Math.sin(time * 0.8) * 0.12
    }

    dnaUniforms.uTime.value = time
    dnaUniforms.uReveal.value = smooth(0.29, 0.44, t)
    dnaUniforms.uMark.value = smooth(0.38, 0.45, t)
    dnaUniforms.uFix.value = smooth(0.58, 0.66, t)
    dnaUniforms.uScan.value = t < 0.57 ? -1 : 0.5 + 0.55 * Math.sin(time * 0.7)
    if (dna.current) {
      dna.current.visible = t > 0.28
      dna.current.position.y = CENTER_Y + Math.sin(time * 0.5) * 0.1
    }
    if (dnaSpin.current) dnaSpin.current.rotation.y += dt * (0.28 + shift * (1 - future) * 3.4)

    const u = material.uniforms
    u.uTime.value = time
    u.uDpr.value = dpr
    u.uFlow.value = smooth(0.19, 0.4, t)
    u.uFade.value = smooth(0.18, 0.22, t) * (1 - 0.55 * smooth(0.4, 0.5, t)) + future * 0.35
    u.uFuture.value = future

    if (scanner.current && scannerMaterial.current) {
      scanner.current.visible = t > 0.4
      const editing = smooth(0.44, 0.52, t)
      const y = t < 0.57 ? lerp(HEIGHT / 2, HEIGHT * 0.05, editing) : HEIGHT * (dnaUniforms.uScan.value - 0.5)
      scanner.current.position.y = CENTER_Y + MathUtils.clamp(y, -HEIGHT / 2, HEIGHT / 2)
      scanner.current.rotation.y = time * 0.5
      scannerMaterial.current.opacity = smooth(0.4, 0.46, t) * 0.9
    }
    if (profile.current) {
      const k = smooth(0.62, 0.8, t)
      profile.current.visible = k > 0.01
      profile.current.children.forEach((c, i) => {
        c.rotation.z += dt * (0.12 + i * 0.03) * (i % 2 ? -1 : 1)
        c.scale.setScalar(0.4 + 0.6 * smooth(i * 0.1, 0.5 + i * 0.1, k))
      })
    }
  })

  return (
    <group ref={group} position={HALL_POSITION.medicine}>
      <group ref={syringe}>
        <group ref={syringeFloat}>
          {/* the needle is the model's +X end: turn it to face the floor */}
          <Model id="syringe" rotation={[0, 0, -Math.PI / 2]} />
        </group>
      </group>

      <group ref={dna}>
        <group ref={dnaSpin}>
          <Model id="dna" onModel={enhance} />
        </group>
      </group>

      <points geometry={geometry} material={material} position-y={CENTER_Y} frustumCulled={false} />

      <group ref={scanner}>
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[2.5, 0.022, 6, 120]} />
          <meshBasicMaterial ref={scannerMaterial} color={[0.9, 2, 2.2]} transparent toneMapped={false} />
        </mesh>
        {[0, 2.1, 4.2].map((r) => (
          <mesh key={r} rotation={[Math.PI / 2, 0, r]}>
            <torusGeometry args={[2.75, 0.05, 6, 40, 0.5]} />
            <meshBasicMaterial color={[0.5, 1.1, 1.3]} toneMapped={false} />
          </mesh>
        ))}
      </group>

      {/* one patient, one profile: rings of personal data around the corrected helix */}
      <group ref={profile} position-y={CENTER_Y}>
        {[3.6, 4.3, 5, 5.7].map((r, i) => (
          <group key={r} rotation={[Math.PI / 2 + (i - 1.5) * 0.3, (i - 1.5) * 0.22, 0]}>
            <mesh>
              <torusGeometry args={[r, 0.012, 4, 140, Math.PI * (0.9 + i * 0.25)]} />
              <meshBasicMaterial color={[0.5, 1.4, 1.2]} toneMapped={false} transparent opacity={0.75} />
            </mesh>
            {Array.from({ length: 5 + i }, (_, k) => {
              const a = (k / (5 + i)) * Math.PI * (0.9 + i * 0.25)
              return (
                <mesh key={k} position={[Math.cos(a) * r, Math.sin(a) * r, 0]}>
                  <icosahedronGeometry args={[0.075 + ((k * 7) % 3) * 0.03, 1]} />
                  <meshStandardMaterial color="#e9ffff" emissive={k % 3 ? '#39d0ff' : '#7dffcf'} emissiveIntensity={1.4} roughness={0.3} />
                </mesh>
              )
            })}
          </group>
        ))}
      </group>
    </group>
  )
}

/**
 * Exhibition 02. A flooded nave of pale stone. One drop leaves a needle and touches the water;
 * out of the rings a double helix rises as tall as the hall. A faulty sequence is marked, then
 * rewritten as time moves into the future.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  InstancedMesh,
  MathUtils,
  MeshStandardMaterial,
  Object3D,
  ShaderMaterial,
  TubeGeometry,
  Vector3,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
} from 'three'
import { Heart } from '@/components/three/Heart'
import { Model } from '@/components/three/Model'
import { Visitor } from '@/components/three/Visitor'
import { ripples } from '@/components/three/Water'
import { TURN } from '@/config/acts'
import { HALL_POSITION, THEMES } from '@/config/world'
import { useDisposable, useExhibit, usePortrait, useQuality } from '@/hooks/three'
import { NOISE, SPRITE_FRAGMENT } from '@/lib/glsl'
import { lerp, rng, smooth } from '@/lib/math'
import { mood } from '@/lib/theme'
import { journey } from '@/state/journey'

const CENTER_Y = 13
const HEIGHT = 27
const SCALE = 3

export function MedicineScene() {
  const { particles } = useQuality()
  const portrait = usePortrait()
  const dpr = useThree((s) => s.viewport.dpr)
  const syringe = useRef<Group>(null)
  const syringeFloat = useRef<Group>(null)
  const dna = useRef<Group>(null)
  const dnaSpin = useRef<Group>(null)
  const scanner = useRef<Group>(null)
  const scannerMaterial = useRef<MeshBasicMaterial>(null)
  const family = useRef<Group>(null)
  const visitor = useRef<Group>(null)
  const bead = useRef<Mesh>(null)
  const heart = useRef(0)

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
  const prepareSyringe = (root: Group) =>
    root.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const m = mesh.material as MeshStandardMaterial
      m.envMapIntensity = 1.4
      if (/glass/i.test(m.name)) {
        // the barrel is drawn after the dose it holds
        m.transparent = true
        m.depthWrite = false
        m.metalness = 0.1
        m.roughness = 0.08
        m.roughnessMap = m.metalnessMap = null
        mesh.renderOrder = 2
        mesh.castShadow = false
      } else if (/liquid/i.test(m.name)) {
        m.transparent = false
        m.roughness = 0.2
        // the dose keeps its colour through the haze of the nave
        m.emissive.set('#ffffff')
        m.emissiveMap = m.map
        m.emissiveIntensity = 1.4
        m.fog = false
      }
      m.needsUpdate = true
    })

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
            float edgeDna = uReveal * 1.2 - hDna - .12 * vnoise(vWorldDna * 1.7);
            if (edgeDna < 0.) discard;`,
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            // pearl and glass rather than the file's toy colours; a trace of each base remains
            float lumDna = dot(diffuseColor.rgb, vec3(.3, .59, .11));
            diffuseColor.rgb = mix(vec3(.5, .62, .66) * (.35 + 1.2 * lumDna), diffuseColor.rgb, .16);`,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            totalEmissiveRadiance += uCyan * smoothstep(.05, 0., edgeDna) * 2.2 * step(uReveal, .995);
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
    const n = Math.round(5200 * particles)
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
            float rad = mix(4.5, (aSeed.y * 2. - 1.) * 4.3, rung);
            vec3 helix = vec3(cos(a) * rad, (h - .5) * ${HEIGHT.toFixed(1)}, sin(a) * rad) + (vec3(aSeed.y, aSeed.z, aSeed.x) - .5) * .9;
            vec3 tip = vec3(0., -12.6, 0.) + (aSeed.yzx - .5) * .3;
            // spiral outward and up on the way
            float w = 1. - k;
            float sa = aSeed.z * 6.28 + w * 5.;
            vec3 orbit = vec3(cos(sa), (aSeed.y - .5) * 1.2, sin(sa)) * (2. + aSeed.x * 6.) * sin(k * 3.14159);
            vec3 p = mix(tip, helix, k) + orbit;
            p += helix * uFuture * vec3(.5 + aSeed.x * .9, 0., .5 + aSeed.x * .9) * step(.55, aSeed.x);
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            gl_Position = projectionMatrix * mv;
            vColor = mix(uColor, uGood, uFuture * step(.55, aSeed.x)) * .9;
            vAlpha = uFade * smoothstep(0., .06, k) * (.35 + .65 * aSeed.y);
            gl_PointSize = (.4 + aSeed.z * .9) * 130. / -mv.z * uDpr;
          }`,
        fragmentShader: SPRITE_FRAGMENT,
      }),
    [],
  )

  const group = useExhibit('medicine', ({ t, time, dt, act }) => {
    const reveal = smooth(0.02, 0.14, t)
    const drop = smooth(0.17, 0.215, t)
    const toDna = smooth(0.21, 0.32, t)
    const shift = smooth(0.46, 0.56, t)
    const future = smooth(0.56, 0.72, t)

    if (syringe.current) {
      // the needle points straight down; once its drop has fallen it rises back into the light
      syringe.current.position.y = 9.4 + (1 - reveal) * 5 + toDna * 34
      syringe.current.rotation.z = lerp(0.5, 0, smooth(0.08, 0.16, t))
      syringe.current.visible = act === 0 && toDna < 0.99
    }
    if (syringeFloat.current) {
      syringeFloat.current.rotation.y += dt * 0.35
      syringeFloat.current.position.y = Math.sin(time * 0.8) * 0.16
    }
    if (bead.current) {
      bead.current.visible = act === 0 && t > 0.15 && drop < 1
      bead.current.position.y = lerp(4.6, 0, drop * drop)
      bead.current.scale.setScalar(0.22 * smooth(0.15, 0.17, t))
    }
    ripples.at.set(0, 0)
    ripples.strength = act === 0 ? 0.08 + 1.5 * smooth(0.212, 0.23, t) * (1 - 0.8 * smooth(0.3, 0.46, t)) : 0.3

    dnaUniforms.uTime.value = time
    dnaUniforms.uReveal.value = smooth(0.215, 0.33, t)
    dnaUniforms.uMark.value = smooth(0.36, 0.44, t)
    dnaUniforms.uFix.value = smooth(0.6, 0.68, t)
    dnaUniforms.uScan.value = t < 0.57 ? -1 : 0.5 + 0.55 * Math.sin(time * 0.5)
    if (dna.current) {
      dna.current.visible = t > 0.22
      dna.current.position.y = CENTER_Y + Math.sin(time * 0.4) * 0.15
    }
    if (dnaSpin.current) dnaSpin.current.rotation.y += dt * (0.14 + shift * (1 - future) * 1.6)

    const u = material.uniforms
    u.uTime.value = time
    u.uDpr.value = dpr
    u.uFlow.value = smooth(0.21, 0.38, t)
    u.uFade.value = smooth(0.2, 0.24, t) * (1 - 0.6 * smooth(0.4, 0.5, t)) + future * 0.4
    u.uFuture.value = future

    if (scanner.current && scannerMaterial.current) {
      const on = smooth(0.4, 0.46, t)
      scanner.current.visible = on > 0.01
      const y = t < TURN ? lerp(HEIGHT * 0.5, HEIGHT * 0.05, smooth(0.42, 0.5, t)) : HEIGHT * (dnaUniforms.uScan.value - 0.5)
      scanner.current.position.y = CENTER_Y + MathUtils.clamp(y, -HEIGHT * 0.46, HEIGHT / 2)
      scannerMaterial.current.opacity = on * 0.9
    }
    heart.current = act === 1 ? future : 0
    if (family.current) family.current.visible = act === 1
    if (visitor.current) visitor.current.visible = act === 0
    mood.focusSize = 34
    mood.glowColor.set('#dffcff')
    mood.glowGain = 0.8
    mood.glowAt.set(mood.origin.x, 24, mood.origin.z + 4)
  })

  return (
    <group ref={group} position={HALL_POSITION.medicine}>
      <Nave />
      <group ref={syringe}>
        <group ref={syringeFloat} scale={1.7}>
          {/* the needle is the model's -X end: turn it to face the water */}
          <Model id="syringe" rotation={[0, 0, Math.PI / 2]} onModel={prepareSyringe} />
        </group>
      </group>
      <mesh ref={bead}>
        <sphereGeometry args={[1, 24, 18]} />
        <meshStandardMaterial color="#d8fbff" roughness={0.05} metalness={0.1} envMapIntensity={2} emissive="#8feaff" emissiveIntensity={0.8} />
      </mesh>

      <group ref={dna}>
        <group ref={dnaSpin} scale={SCALE}>
          <Model id="dna" onModel={enhance} />
        </group>
      </group>
      <points geometry={geometry} material={material} position-y={CENTER_Y} frustumCulled={false} />

      <group ref={scanner}>
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[6.6, 0.035, 8, 180]} />
          <meshBasicMaterial ref={scannerMaterial} color={[1.6, 3.4, 3.6]} transparent toneMapped={false} fog={false} />
        </mesh>
      </group>

      <Heart alpha={() => heart.current} position={portrait ? [-3.2, 14, 7] : [-7.4, 10.5, 4]} scale={portrait ? 0.6 : 1} />

      <group ref={visitor}>
        <Visitor position={[-1.6, 0, 15]} />
      </group>
      <group ref={family}>
        <Visitor look={2} position={[-0.78, 0, 12]} rotation-y={-0.1} />
        <Visitor look={1} position={[0.02, 0, 12.2]} scale={0.96} />
        <Visitor look={4} position={[0.82, 0, 12.1]} rotation-y={0.12} scale={0.98} />
      </group>
    </group>
  )
}

// ── the place ─────────────────────────────────────────────────────────────────
const BAYS = 11
const COLUMN_H = 30

/** Columns and pointed ribs receding into light, with one shaft falling on the exhibit. */
function Nave() {
  const columns = useRef<InstancedMesh>(null)
  const ribs = useRef<InstancedMesh>(null)
  const stone = useDisposable(() => new MeshStandardMaterial({ color: '#a7bcc2', roughness: 0.75 }), [])
  const rib = useDisposable(() => {
    // half of a pointed arch, from the capital to the keystone
    const c = new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(2.2, 6.5, 0), new Vector3(6.6, 12, 0), new Vector3(13.6, 15.6, 0)])
    return new TubeGeometry(c, 24, 0.42, 8)
  }, [])
  useLayoutEffect(() => {
    const d = new Object3D()
    let k = 0
    let q = 0
    for (let i = 0; i < BAYS; i++)
      for (const side of [-1, 1]) {
        const z = 30 - i * 12
        d.position.set(side * 13.6, COLUMN_H / 2, z)
        d.rotation.set(0, 0, 0)
        d.updateMatrix()
        columns.current?.setMatrixAt(k++, d.matrix)
        // across the nave, then along it to the next bay
        for (const [yaw, len] of [[side > 0 ? Math.PI : 0, 1], [Math.PI / 2, 0.44]] as const) {
          d.position.set(side * 13.6, COLUMN_H, z)
          d.rotation.set(0, yaw, 0)
          d.scale.set(len, len === 1 ? 1 : 0.6, 1)
          d.updateMatrix()
          ribs.current?.setMatrixAt(q++, d.matrix)
        }
        d.scale.set(1, 1, 1)
      }
    for (const m of [columns.current, ribs.current]) if (m) m.instanceMatrix.needsUpdate = true
  }, [])
  const shaft = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `${NOISE} uniform float uTime; varying vec2 vUv; varying vec3 vN, vV;
          void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float n = .6 + .4 * vnoise(vec3(vUv.x * 14., vUv.y * 2. - uTime * .05, uTime * .1));
            gl_FragColor = vec4(vec3(.85, 1., 1.) * f * n * smoothstep(0., .25, vUv.y) * .2, 1.); }`,
      }),
    [],
  )
  useFrame(() => void (shaft.uniforms.uTime.value = journey.time))
  return (
    <>
      <instancedMesh ref={columns} args={[undefined, stone, BAYS * 2]} frustumCulled={false} castShadow>
        <cylinderGeometry args={[0.95, 1.15, COLUMN_H, 20]} />
      </instancedMesh>
      <instancedMesh ref={ribs} args={[rib, stone, BAYS * 4]} frustumCulled={false} />
      <mesh material={shaft} position-y={27} renderOrder={4}>
        <cylinderGeometry args={[4.4, 10.5, 54, 64, 1, true]} />
      </mesh>
    </>
  )
}

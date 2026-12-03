/** The single persistent WebGL canvas. */
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { lazy, Suspense, useEffect, useMemo, useState, type ComponentType } from 'react'
import { ACESFilmicToneMapping, NoToneMapping, PCFShadowMap } from 'three'
import { CHAPTER_RANGE, CHAPTERS } from '@/config/chapters'
import { ASSETS, type AssetId } from '@/config/assets'
import { QUALITY, type Tier } from '@/config/quality'
import type { ChapterId } from '@/config/world'
import { preload, releaseAsset } from '@/lib/assetLoader'
import { scrollToProgress } from '@/lib/scroll'
import { journey, snapJourney } from '@/state/journey'
import { getState, useStore } from '@/state/store'
import { Atmosphere } from './Atmosphere'
import { CameraRig } from './CameraRig'
import { Effects } from './Effects'
import { LightRig } from './LightRig'
import { Museum } from './Museum'
import { TimeRift } from './TimeRift'

/** Scene code is split per hall and fetched as the visitor approaches. */
const SCENES: Record<ChapterId, ComponentType> = {
  prologue: lazy(() => import('@/scenes/EarthScenes').then((m) => ({ default: m.OpeningEarth }))),
  ai: lazy(() => import('@/scenes/AIScene').then((m) => ({ default: m.AIScene }))),
  medicine: lazy(() => import('@/scenes/MedicineScene').then((m) => ({ default: m.MedicineScene }))),
  space: lazy(() => import('@/scenes/SpaceScene').then((m) => ({ default: m.SpaceScene }))),
  energy: lazy(() => import('@/scenes/EnergyScene').then((m) => ({ default: m.EnergyScene }))),
  body: lazy(() => import('@/scenes/BodyScene').then((m) => ({ default: m.BodyScene }))),
  environment: lazy(() => import('@/scenes/EnvironmentScene').then((m) => ({ default: m.EnvironmentScene }))),
  finale: lazy(() => import('@/scenes/EarthScenes').then((m) => ({ default: m.FinaleScene }))),
}

/** Mounts the current hall and its neighbours; fetches ahead; frees what is far behind. */
function Halls() {
  const chapter = useStore((s) => s.chapter)
  const started = useStore((s) => s.phase !== 'loading')
  const keep = useStore((s) => QUALITY[s.tier].keepChapters)

  useEffect(() => {
    if (!started) return
    // next hall first, then the one after, then the one behind
    const order = [chapter, chapter + 1, chapter + 2, chapter - 1]
    let cancelled = false
    void (async () => {
      for (const c of order) {
        if (cancelled) return
        if (CHAPTERS[c]) await preload(CHAPTERS[c].assets)
      }
    })()
    const needed = new Set<AssetId>(CHAPTERS.flatMap((c, i) => (Math.abs(i - chapter) <= keep ? c.assets : [])))
    for (const id of Object.keys(ASSETS) as AssetId[]) if (!needed.has(id)) releaseAsset(id)
    return () => {
      cancelled = true
    }
  }, [chapter, started, keep])

  return CHAPTERS.map((c, i) => {
    if (Math.abs(i - chapter) > 1) return null
    const Scene = SCENES[c.id]
    return (
      <Suspense key={c.id} fallback={null}>
        <Scene />
        <Precompile />
      </Suspense>
    )
  })
}

/** Compiles a hall's shaders while it is still out of sight, so arriving never stutters. */
function Precompile() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    gl.compileAsync(scene, camera).catch(() => {
      // a failed warm-up only means the first frame compiles normally
    })
  }, [gl, scene, camera])
  return null
}

/** Reflections for metal and glass, generated once from a few light panels. No HDR download. */
function Studio() {
  return (
    <Environment resolution={128} frames={1}>
      <color attach="background" args={['#05070d']} />
      <Lightformer form="rect" intensity={2.4} color="#dfeaff" position={[0, 6, 4]} rotation-x={Math.PI / 2.4} scale={[9, 3, 1]} />
      <Lightformer form="rect" intensity={1.6} color="#7fb4ff" position={[-7, 2, 0]} rotation-y={Math.PI / 2} scale={[8, 2.4, 1]} />
      <Lightformer form="rect" intensity={1.3} color="#ffd9b0" position={[7, 2, -2]} rotation-y={-Math.PI / 2} scale={[8, 2.4, 1]} />
      <Lightformer form="ring" intensity={1.6} color="#ffffff" position={[0, 8, -6]} rotation-x={Math.PI / 2} scale={3} />
      <Lightformer form="rect" intensity={0.7} color="#8fa6ff" position={[0, 1, -9]} scale={[12, 1.4, 1]} />
    </Environment>
  )
}

const LOWER: Record<Tier, Tier | null> = { high: 'medium', medium: 'low', low: null }

/** Three consecutive declines on a tier step the whole experience down one tier. */
function useAdaptiveDpr() {
  const tier = useStore((s) => s.tier)
  const [min, max] = QUALITY[tier].dpr
  const cap = Math.min(max, window.devicePixelRatio)
  const [factor, setFactor] = useState(1)
  const dpr = Math.max(Math.min(min, cap), cap * (0.6 + 0.4 * factor))
  const step = useMemo(() => ({ declines: 0 }), [])
  return {
    dpr,
    onChange: ({ factor: f }: { factor: number }) => setFactor(f),
    onDecline: () => {
      step.declines++
      const { autoTier, tier: t, set, phase } = getState()
      const lower = LOWER[t]
      if (phase === 'journey' && autoTier && lower && step.declines >= 3) {
        step.declines = 0
        set({ tier: lower })
      }
    },
  }
}

function ToneMapping() {
  const post = useStore((s) => QUALITY[s.tier].post)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.toneMapping = post ? NoToneMapping : ACESFilmicToneMapping
  }, [gl, post])
  return null
}

/** `?debug`: renderer statistics on `window.__chronos`, and `window.__go(chapter, t)` to hold any moment. */
function DebugStats() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.info.autoReset = false
    ;(window as unknown as Record<string, unknown>).__go = (c: number, t: number) => {
      const [a, b] = CHAPTER_RANGE[c]
      getState().set({ phase: 'journey', playing: false, muted: true })
      journey.opening = 1
      scrollToProgress(a + (b - a) * t)
      snapJourney()
    }
  }, [gl])
  useFrame(() => {
    ;(window as unknown as Record<string, unknown>).__chronos = { calls: gl.info.render.calls, triangles: gl.info.render.triangles, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries }
    gl.info.reset()
  }, -3)
  return null
}

export default function Experience() {
  const { dpr, onChange, onDecline } = useAdaptiveDpr()
  const tier = useStore((s) => s.tier)
  const { shadows } = QUALITY[tier]
  const debug = new URLSearchParams(location.search).has('debug')
  return (
    <Canvas
      className="!fixed inset-0"
      dpr={dpr}
      shadows={shadows ? { type: PCFShadowMap } : false}
      gl={{ antialias: tier === 'low' ? false : !QUALITY[tier].post, powerPreference: 'high-performance', stencil: false, alpha: false }}
      camera={{ fov: 42, near: 0.1, far: 1600, position: [0, 46, 232] }}
      onCreated={({ gl }) => {
        gl.setClearColor('#000000')
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault()
          // unmounting the canvas also loses its context; only react to a real failure
          if (getState().mode === '3d') getState().set({ mode: 'text' })
        })
      }}
      aria-hidden
      tabIndex={-1}
    >
      <PerformanceMonitor onChange={onChange} onDecline={onDecline} ms={300} iterations={8} bounds={() => [38, 58]} flipflops={6} />
      {debug && <DebugStats />}
      <ToneMapping />
      <CameraRig />
      <LightRig />
      <Atmosphere />
      <Suspense fallback={null}>
        <Studio />
      </Suspense>
      <Museum />
      <Halls />
      <TimeRift />
      <Effects />
    </Canvas>
  )
}

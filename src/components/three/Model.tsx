import type { ThreeElements } from '@react-three/fiber'
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { AnimationMixer, type AnimationClip, type Group, type Mesh, type Object3D } from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { ASSETS, hasAsset, type AssetId } from '@/config/assets'
import { useAsset } from '@/hooks/three'
import { journey } from '@/state/journey'

type Props = Omit<ThreeElements['group'], 'id'> & {
  id: AssetId
  /** Receives the cloned model once, for tweaks and animation handles. */
  onModel?: (root: Group, clips: AnimationClip[]) => void
  /** Clip played in a loop on the model's own rig. */
  clip?: string
  /** Seconds into the clip to start at, so that figures do not move in step. */
  offset?: number
  /** What to show instead of a model that cannot be loaded. */
  fallback?: ReactNode
}

/** False when the model's hall, or its place in the hall, is hidden. */
function onScreen(o: Object3D | null): boolean {
  return !o || (o.visible && onScreen(o.parent))
}

function Loaded({ id, onModel, clip, offset = 0, fallback: _, ...props }: Props) {
  const { scene, clips } = useAsset(id)
  const object = useMemo<Group>(
    () => (ASSETS[id].skinned ? (cloneSkinned(scene) as Group) : scene.clone(true)),
    [id, scene],
  )
  const mixer = useMemo(() => {
    const take = clip && clips.find((c) => c.name === clip)
    if (!take) return null
    const m = new AnimationMixer(object)
    m.clipAction(take).play()
    m.setTime(offset)
    return m
  }, [object, clips, clip, offset])
  useFrame((_, dt) => {
    if (mixer && onScreen(object)) mixer.update(Math.min(dt, 0.05) * journey.motion)
  })
  const notify = useRef(onModel)
  useEffect(() => {
    notify.current?.(object, clips)
  }, [object, clips])
  return (
    <group {...props}>
      {/* geometry and materials belong to the cache, so React must not dispose them */}
      <primitive object={object} dispose={null} />
    </group>
  )
}

/** Shown if a model fails to load: a quiet holographic marker instead of a hole. */
export function HoloFallback(props: ThreeElements['group']) {
  const ref = useRef<Mesh>(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.3
  })
  return (
    <group {...props}>
      <mesh ref={ref}>
        <icosahedronGeometry args={[1.4, 1]} />
        <meshBasicMaterial color="#6fd6ff" wireframe transparent opacity={0.35} />
      </mesh>
    </group>
  )
}

export class ModelBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/** A museum model: lazy, centred, scaled, and safe to fail. */
export function Model(props: Props) {
  const { id: _id, onModel: _onModel, clip: _clip, offset: _offset, fallback, ...group } = props
  const instead = fallback === undefined ? <HoloFallback {...group} /> : fallback
  if (!hasAsset(props.id)) return instead
  return (
    <ModelBoundary fallback={instead}>
      <Suspense fallback={null}>
        <Loaded {...props} />
      </Suspense>
    </ModelBoundary>
  )
}

export function findByName(root: Object3D, name: string): Object3D | undefined {
  let hit: Object3D | undefined
  root.traverse((o) => {
    if (o.name === name) hit = o
  })
  return hit
}

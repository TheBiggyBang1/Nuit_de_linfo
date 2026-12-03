import type { ThreeElements } from '@react-three/fiber'
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import type { AnimationClip, Group, Mesh, Object3D } from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { ASSETS, type AssetId } from '@/config/assets'
import { useAsset } from '@/hooks/three'

type Props = Omit<ThreeElements['group'], 'id'> & {
  id: AssetId
  /** Receives the cloned model once, for tweaks and animation handles. */
  onModel?: (root: Group, clips: AnimationClip[]) => void
}

function Loaded({ id, onModel, ...props }: Props) {
  const { scene, clips } = useAsset(id)
  const object = useMemo<Group>(
    () => (ASSETS[id].skinned ? (cloneSkinned(scene) as Group) : scene.clone(true)),
    [id, scene],
  )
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
  const { id: _id, onModel: _onModel, ...group } = props
  return (
    <ModelBoundary fallback={<HoloFallback {...group} />}>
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

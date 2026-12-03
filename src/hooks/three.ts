/** Hooks shared by the exhibits. */
import { useFrame } from '@react-three/fiber'
import { use, useEffect, useMemo, useRef, type DependencyList } from 'react'
import type { Group, Vector3 } from 'three'
import type { AssetId } from '@/config/assets'
import { chapterIndex } from '@/config/chapters'
import { QUALITY, type QualitySettings } from '@/config/quality'
import { HALL_POSITION, type ChapterId } from '@/config/world'
import { loadAsset, type LoadedAsset } from '@/lib/assetLoader'
import { journey } from '@/state/journey'
import { useStore } from '@/state/store'

/** Suspends until the model is loaded and normalised. */
export const useAsset = (id: AssetId): LoadedAsset => use(loadAsset(id))

export const useQuality = (): QualitySettings => QUALITY[useStore((s) => s.tier)]

/** Creates a disposable resource and frees it when the exhibit unmounts. */
export function useDisposable<T extends { dispose(): void }>(create: () => T, deps: DependencyList): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(create, deps)
  useEffect(() => () => value.dispose(), [value])
  return value
}

export interface ExhibitFrame {
  /** Progress inside the hall, 0..1. */
  t: number
  time: number
  dt: number
  /** True while the visitor is in this chapter. */
  active: boolean
  camera: Vector3
}

const VISIBLE_RANGE = 118

/**
 * Drives one hall: positions nothing, but hides the group (and skips its work) when the
 * camera is too far away to see it through the fog.
 */
export function useExhibit(id: ChapterId, update: (f: ExhibitFrame) => void, range = VISIBLE_RANGE) {
  const group = useRef<Group>(null)
  const chapter = chapterIndex(id)
  const origin = HALL_POSITION[id]
  useFrame(({ camera }, dt) => {
    const g = group.current
    if (!g) return
    const distance = camera.position.distanceTo(origin)
    // a finished hall stays visible until the visitor has properly left it
    g.visible = distance < range && Math.abs(journey.chapter - chapter) <= 1
    if (!g.visible) return
    update({
      t: journey.local[chapter],
      time: journey.time,
      dt: Math.min(dt, 0.05) * journey.motion,
      active: journey.chapter === chapter,
      camera: camera.position,
    })
  })
  return group
}

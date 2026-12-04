/** Hooks shared by the exhibits. */
import { useFrame, useThree } from '@react-three/fiber'
import { use, useEffect, useMemo, useRef, type DependencyList } from 'react'
import type { Group, Vector3 } from 'three'
import type { AssetId } from '@/config/assets'
import { chapterIndex } from '@/config/chapters'
import { QUALITY, type QualitySettings } from '@/config/quality'
import type { ChapterId } from '@/config/world'
import { loadAsset, type LoadedAsset } from '@/lib/assetLoader'
import { journey } from '@/state/journey'
import { useStore } from '@/state/store'

/** Suspends until the model is loaded and normalised. */
export const useAsset = (id: AssetId): LoadedAsset => use(loadAsset(id))

export const useQuality = (): QualitySettings => QUALITY[useStore((s) => s.tier)]

/** True on a screen held upright, where the sides of a wide composition are out of frame. */
export const usePortrait = () => useThree((s) => s.size.width < s.size.height)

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
  /** Which place of the hall the visitor is in. */
  act: number
  camera: Vector3
}

/**
 * Drives one hall: positions nothing, but hides the group (and skips its work) while the
 * visitor is in another one. Cuts between halls are covered by `Passage`.
 */
export function useExhibit(id: ChapterId, update: (f: ExhibitFrame) => void) {
  const group = useRef<Group>(null)
  const chapter = chapterIndex(id)
  useFrame(({ camera }, dt) => {
    const g = group.current
    if (!g) return
    g.visible = journey.chapter === chapter
    if (!g.visible) return
    update({
      t: journey.local[chapter],
      time: journey.time,
      dt: Math.min(dt, 0.05) * journey.motion,
      act: journey.act,
      camera: camera.position,
    })
  })
  return group
}

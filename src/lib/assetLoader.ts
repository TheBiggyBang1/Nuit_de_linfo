/**
 * Loads, caches, normalises and releases the museum's models.
 * - progress is real: bytes received, weighted by each file's size
 * - an optimised copy falls back to the untouched original
 * - every model is measured once, centred (or grounded) and scaled to its registry size
 */
import {
  AnimationMixer,
  Box3,
  Group,
  Quaternion,
  Vector3,
  type AnimationClip,
  type Material,
  type Mesh,
  type MeshPhysicalMaterial,
  type Object3D,
  type SkinnedMesh,
  type Texture,
} from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { ASSETS, assetSources, assetUrl, type AssetEntry, type AssetId } from '@/config/assets'
import { getState } from '@/state/store'

// three ships the Draco decoder; Vite bundles it, so nothing comes from a CDN
const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader())

export interface LoadedAsset {
  id: AssetId
  /** Normalised root: origin at the registry anchor, longest side = registry size. */
  scene: Group
  clips: AnimationClip[]
}

const cache = new Map<AssetId, Promise<LoadedAsset>>()
const ready = new Map<AssetId, LoadedAsset>()
const received = new Map<AssetId, number>()

function load(url: string, id: AssetId): Promise<GLTF> {
  return loader.loadAsync(url, (e) => {
    received.set(id, Math.min(e.loaded, ASSETS[id].bytes * 0.98))
  })
}

/** Principal axis of a model: power iteration on the covariance of its vertices. */
function longestAxis(root: Object3D): Vector3 {
  const points: Vector3[] = []
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    const p = mesh.geometry.attributes.position
    const step = Math.max(1, Math.floor(p.count / 4000))
    for (let i = 0; i < p.count; i += step) points.push(new Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld))
  })
  const mean = points.reduce((m, p) => m.add(p), new Vector3()).divideScalar(points.length)
  let axis = new Vector3(1, 1, 1)
  for (let k = 0; k < 24; k++) {
    const next = new Vector3()
    for (const p of points) {
      p.sub(mean)
      next.addScaledVector(p, p.dot(axis))
      p.add(mean)
    }
    axis = next.normalize()
  }
  return axis.y < 0 ? axis.negate() : axis
}

/** Where a trunk meets the ground: the middle of the lowest vertices, in world space. */
function footOf(root: Object3D, box: Box3): Vector3 {
  const limit = box.min.y + (box.max.y - box.min.y) * 0.03
  const sum = new Vector3()
  const p = new Vector3()
  let n = 0
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    const position = mesh.geometry.attributes.position
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      if (p.y > limit) continue
      sum.add(p)
      n++
    }
  })
  return sum.divideScalar(Math.max(1, n))
}

/**
 * Scales a model so its longest side is `targetMaxDimension`, then centres it ("center"), or
 * rests it on y = 0, centred in x and z on its bounds ("ground") or on its foot ("trunk").
 * The outer group returned is free for callers to transform.
 */
export function normalizeModel(model: Object3D, targetMaxDimension: number, anchorMode: AssetEntry['anchor']): Group {
  const inner = new Group()
  inner.add(model)
  inner.updateMatrixWorld(true)
  const size = new Box3().setFromObject(inner).getSize(new Vector3())
  inner.scale.setScalar(targetMaxDimension / Math.max(size.x, size.y, size.z, 1e-6))
  inner.updateMatrixWorld(true)
  const box = new Box3().setFromObject(inner)
  const pivot = anchorMode === 'trunk' ? footOf(inner, box) : box.getCenter(new Vector3())
  if (anchorMode !== 'center') pivot.y = box.min.y
  inner.position.copy(pivot).negate()
  const outer = new Group()
  outer.add(inner)
  return outer
}

function normalise(id: AssetId, gltf: GLTF): LoadedAsset {
  const { size, anchor, rotation, upright, pose } = ASSETS[id]
  const rest = pose && gltf.animations.find((c) => c.name === pose)
  if (rest) {
    const mixer = new AnimationMixer(gltf.scene)
    mixer.clipAction(rest).play()
    mixer.setTime(0)
  }
  const pivot = new Group()
  if (rotation) pivot.rotation.set(...rotation)
  pivot.add(gltf.scene)
  if (upright) {
    pivot.updateMatrixWorld(true)
    pivot.quaternion.premultiply(new Quaternion().setFromUnitVectors(longestAxis(pivot), new Vector3(0, 1, 0)))
  }
  const scene = normalizeModel(pivot, size, anchor)
  scene.name = id
  scene.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    // a rig moves its vertices out of the bounds measured here
    if ((mesh as SkinnedMesh).isSkinnedMesh) mesh.frustumCulled = false
    // lighter copies for instancing at a distance
    if (/_far$/.test(mesh.name)) mesh.visible = false
    for (const m of [mesh.material].flat() as MeshPhysicalMaterial[]) {
      // transmission triggers an extra full-scene pass; plain blending reads the same here
      if (m.transmission > 0) {
        m.transmission = 0
        m.transparent = true
        m.opacity = 0.35
      }
    }
  })
  return { id, scene, clips: gltf.animations }
}

export function loadAsset(id: AssetId): Promise<LoadedAsset> {
  let job = cache.get(id)
  if (!job) {
    const [first, ...others] = assetSources(ASSETS[id])
    const missing = Promise.reject<GLTF>(new Error('not part of this build'))
    missing.catch(() => {})
    job = others
      .reduce((p, path) => p.catch(() => load(assetUrl(path), id)), first ? load(assetUrl(first), id) : missing)
      .then((gltf) => {
        const asset = normalise(id, gltf)
        received.set(id, ASSETS[id].bytes)
        ready.set(id, asset)
        return asset
      })
      .catch((err: unknown) => {
        if (first) {
          console.warn(`[CHRONOS] could not load "${ASSETS[id].label}"`, err)
          const { assetErrors, set } = getState()
          if (!assetErrors.includes(id)) set({ assetErrors: [...assetErrors, id] })
        }
        received.set(id, ASSETS[id].bytes)
        throw err
      })
    cache.set(id, job)
  }
  return job
}

/** Fraction of the bytes received for a set of assets. */
export function progressOf(ids: AssetId[]): number {
  let got = 0
  let total = 0
  for (const id of ids) {
    total += ASSETS[id].bytes
    got += ready.has(id) ? ASSETS[id].bytes : (received.get(id) ?? 0)
  }
  return total ? got / total : 1
}

export const preload = (ids: AssetId[]) => Promise.allSettled(ids.map(loadAsset))

function disposeObject(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    mesh.geometry.dispose()
    for (const m of [mesh.material].flat() as Material[]) {
      for (const v of Object.values(m)) if ((v as Texture | null)?.isTexture) (v as Texture).dispose()
      m.dispose()
    }
  })
}

/** Frees a model's GPU and CPU memory. It is fetched again (from HTTP cache) if revisited. */
export function releaseAsset(id: AssetId) {
  const asset = ready.get(id)
  if (!asset) return
  disposeObject(asset.scene)
  ready.delete(id)
  cache.delete(id)
  received.delete(id)
}

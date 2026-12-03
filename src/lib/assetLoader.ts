/**
 * Loads, caches, normalises and releases the museum's models.
 * - progress is real: bytes received, weighted by each file's size
 * - an optimised copy falls back to the untouched original
 * - every model is measured once, centred (or grounded) and scaled to its registry size
 */
import {
  Box3,
  Group,
  Quaternion,
  Vector3,
  type AnimationClip,
  type Material,
  type Mesh,
  type MeshPhysicalMaterial,
  type Object3D,
  type Texture,
} from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { ASSETS, assetUrl, type AssetId } from '@/config/assets'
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

function normalise(id: AssetId, gltf: GLTF): LoadedAsset {
  const { size, anchor, rotation, upright } = ASSETS[id]
  const pivot = new Group()
  if (rotation) pivot.rotation.set(...rotation)
  pivot.add(gltf.scene)
  if (upright) {
    pivot.updateMatrixWorld(true)
    pivot.quaternion.premultiply(new Quaternion().setFromUnitVectors(longestAxis(pivot), new Vector3(0, 1, 0)))
  }
  const root = new Group()
  root.add(pivot)
  root.updateMatrixWorld(true)
  const box = new Box3().setFromObject(root)
  const dims = box.getSize(new Vector3())
  const center = box.getCenter(new Vector3())
  pivot.position.set(-center.x, anchor === 'ground' ? -box.min.y : -center.y, -center.z)
  root.scale.setScalar(size / Math.max(dims.x, dims.y, dims.z))

  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    for (const m of [mesh.material].flat() as MeshPhysicalMaterial[]) {
      // transmission triggers an extra full-scene pass; plain blending reads the same here
      if (m.transmission > 0) {
        m.transmission = 0
        m.transparent = true
        m.opacity = 0.35
      }
    }
  })
  // an outer wrapper leaves callers a clean transform
  const scene = new Group()
  scene.name = id
  scene.add(root)
  return { id, scene, clips: gltf.animations }
}

export function loadAsset(id: AssetId): Promise<LoadedAsset> {
  let job = cache.get(id)
  if (!job) {
    const { optimized, src } = ASSETS[id]
    job = (optimized ? load(assetUrl(optimized), id).catch(() => load(assetUrl(src), id)) : load(assetUrl(src), id))
      .then((gltf) => {
        const asset = normalise(id, gltf)
        received.set(id, ASSETS[id].bytes)
        ready.set(id, asset)
        return asset
      })
      .catch((err: unknown) => {
        console.warn(`[CHRONOS] could not load "${ASSETS[id].label}"`, err)
        const { assetErrors, set } = getState()
        if (!assetErrors.includes(id)) set({ assetErrors: [...assetErrors, id] })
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

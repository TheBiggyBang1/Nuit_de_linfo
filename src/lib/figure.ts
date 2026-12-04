/**
 * The human figure the museum draws in light: the male model in its resting pose, flattened to
 * one smooth surface (feet at y = 0, facing +z). Without that file, the mathematical silhouette
 * of `human.ts` takes its place.
 */
import { useEffect, useState } from 'react'
import { BufferAttribute, BufferGeometry, Vector3, type Mesh, type SkinnedMesh } from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { loadAsset, type LoadedAsset } from '@/lib/assetLoader'
import { humanGeometry } from '@/lib/human'

let cached: Promise<BufferGeometry> | undefined
let ready: BufferGeometry | undefined

/** Every mesh of a posed model as one welded surface, in the model's normalised space. */
export function surfaceOf({ scene }: LoadedAsset): BufferGeometry {
  scene.updateMatrixWorld(true)
  const parts: BufferGeometry[] = []
  const v = new Vector3()
  scene.traverse((o) => {
    const mesh = o as Mesh | SkinnedMesh
    // the eyes lie under the lids: invisible as a surface, wasted as points of light
    if (!mesh.isMesh || /eye/i.test(mesh.name + mesh.parent?.name)) return
    const n = mesh.geometry.attributes.position.count
    const position = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).toArray(position, i * 3)
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(position, 3))
    if (mesh.geometry.index) g.setIndex(mesh.geometry.index.clone())
    parts.push(g)
  })
  // texture seams split the surface: weld them so that light runs across
  const merged = mergeVertices(mergeGeometries(parts), 1e-4)
  merged.computeVertexNormals()
  parts.forEach((p) => p.dispose())
  return merged
}

/** Null until the model is there (or known to be missing). */
export function useFigure(): BufferGeometry | null {
  const [geometry, setGeometry] = useState(ready ?? null)
  useEffect(() => {
    let alive = true
    cached ??= loadAsset('man')
      .then(surfaceOf)
      .catch(() => humanGeometry(0.0155, false))
      .then((g) => (ready = g))
    void cached.then((g) => alive && setGeometry(g))
    return () => void (alive = false)
  }, [])
  return geometry
}

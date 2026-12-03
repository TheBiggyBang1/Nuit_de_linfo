/**
 * Central asset registry. Nothing else in the app knows a model's path.
 * Paths are written exactly as they are on disk; `assetUrl` does the encoding.
 */
export type AssetId = 'earth' | 'mars' | 'jwst' | 'rover' | 'dna' | 'syringe' | 'turbine' | 'birch'

export interface AssetEntry {
  id: AssetId
  label: string
  /** Original file, relative to the site root. Never modified. */
  src: string
  /** Optional lighter derivative; the original is the fallback. */
  optimized?: string
  /** Transfer size of the file actually fetched, used to weight loading progress. */
  bytes: number
  /** Longest side after normalisation, in world units. */
  size: number
  /** Where the origin sits after normalisation. */
  anchor: 'center' | 'ground'
  /** Corrective rotation (radians, XYZ) applied before measuring. */
  rotation?: [number, number, number]
  /** Turns the model's longest axis (measured from its vertices) to vertical. */
  upright?: boolean
  /** True when the file contains a skinned rig, which needs a skeleton-aware clone. */
  skinned?: boolean
  credit: string
}

export const ASSETS: Record<AssetId, AssetEntry> = {
  earth: {
    id: 'earth',
    label: 'Earth with clouds',
    src: 'assets/EarthClouds_1_12756.glb',
    optimized: 'optimized/earth.glb',
    bytes: 1_480_000,
    size: 2,
    anchor: 'center',
    credit: 'NASA — Earth with Clouds 3D model',
  },
  mars: {
    id: 'mars',
    label: 'Planet Mars',
    src: 'assets/24881_Mars_1_6792.glb',
    optimized: 'optimized/mars.glb',
    bytes: 370_000,
    size: 2,
    anchor: 'center',
    credit: 'NASA — Planet Mars 3D model',
  },
  jwst: {
    id: 'jwst',
    label: 'James Webb Space Telescope',
    src: 'assets/nasa-james-webb-space-telescope.glb',
    bytes: 1_004_248,
    size: 10,
    anchor: 'center',
    credit: 'NASA — James Webb Space Telescope',
  },
  rover: {
    id: 'rover',
    label: 'Mars 2020 Perseverance rover',
    src: 'assets/Mars 2020 Perseverance Rover.glb',
    bytes: 4_987_176,
    size: 4.2,
    anchor: 'ground',
    skinned: true,
    credit: 'NASA/JPL-Caltech — Mars 2020 Perseverance Rover',
  },
  dna: {
    id: 'dna',
    label: 'DNA double helix',
    src: 'assets/dna-3d-model-gltf-1k/gltf/dna-3d-model.gltf',
    bytes: 5_090_000,
    size: 9,
    anchor: 'center',
    // the helix lies at an angle in the file
    upright: true,
    credit:
      '"DNA" by LucasPresoto (sketchfab.com/LucasPresoto), licensed under CC BY 4.0, distributed by AiZity. Displayed here with an added highlight shader.',
  },
  syringe: {
    id: 'syringe',
    label: 'Vaccine syringe',
    src: 'assets/syringe.glb',
    bytes: 669_768,
    size: 5,
    anchor: 'center',
    credit: 'Syringe — CC0, Grab3D',
  },
  turbine: {
    id: 'turbine',
    label: 'Helical vertical-axis wind turbine',
    src: 'assets/helical-vertical-wind-turbine.glb',
    bytes: 139_432,
    size: 8,
    anchor: 'ground',
    credit: 'Helical wind turbine — CC BY 4.0, vinish.dev',
  },
  birch: {
    id: 'birch',
    label: 'Silver birch, summer foliage',
    src: 'assets/silver-birch-summer.glb',
    bytes: 1_117_952,
    size: 5,
    anchor: 'ground',
    credit: 'Silver birch — CC0, mint.gg',
  },
}

const base = import.meta.env.BASE_URL

/** Encodes each path segment, so names containing spaces resolve everywhere. */
export function assetUrl(path: string): string {
  return base + path.split('/').map(encodeURIComponent).join('/')
}

/**
 * Central asset registry. Nothing else in the app knows a model's path.
 * Paths are written exactly as they are on disk; `assetUrl` does the encoding.
 */
export type AssetId =
  | 'earth'
  | 'mars'
  | 'jwst'
  | 'rover'
  | 'dna'
  | 'syringe'
  | 'turbine'
  | 'tree'
  | 'ship'
  | 'astronaut'
  | 'falcon'
  | 'heart'
  | 'man'
  | 'violetArm'
  | 'robotArm'

/** Files in `assets/models` when the app was built. Some may not be published with the code. */
const MODELS: readonly string[] = __MODELS__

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
  anchor: 'center' | 'ground' | 'trunk'
  /** Corrective rotation (radians, XYZ) applied before measuring. */
  rotation?: [number, number, number]
  /** Turns the model's longest axis (measured from its vertices) to vertical. */
  upright?: boolean
  /** Animation clip whose first frame is the resting pose, applied before measuring. */
  pose?: string
  /** True when the file contains a skinned rig, which needs a skeleton-aware clone. */
  skinned?: boolean
  credit: string
}

export const ASSETS: Record<AssetId, AssetEntry> = {
  earth: {
    id: 'earth',
    label: 'Terre et nuages',
    src: 'assets/EarthClouds_1_12756.glb',
    optimized: 'optimized/earth.glb',
    bytes: 1_480_000,
    size: 2,
    anchor: 'center',
    credit: 'NASA — modèle 3D « Earth with Clouds »',
  },
  mars: {
    id: 'mars',
    label: 'Planète Mars',
    src: 'assets/24881_Mars_1_6792.glb',
    optimized: 'optimized/mars.glb',
    bytes: 370_000,
    size: 2,
    anchor: 'center',
    credit: 'NASA — modèle 3D « Planet Mars »',
  },
  jwst: {
    id: 'jwst',
    label: 'Télescope spatial James-Webb',
    src: 'assets/nasa-james-webb-space-telescope.glb',
    optimized: 'assets/models/webb.glb',
    bytes: 440_000,
    size: 10,
    anchor: 'center',
    credit: 'NASA — James Webb Space Telescope. Miroir primaire reconstruit en dix-huit segments.',
  },
  rover: {
    id: 'rover',
    label: 'Astromobile Perseverance',
    src: 'assets/Mars 2020 Perseverance Rover.glb',
    bytes: 4_987_176,
    size: 4.2,
    anchor: 'ground',
    skinned: true,
    credit: 'NASA/JPL-Caltech — Mars 2020 Perseverance Rover',
  },
  dna: {
    id: 'dna',
    label: 'Double hélice d’ADN',
    src: 'assets/dna-3d-model-gltf-1k/gltf/dna-3d-model.gltf',
    bytes: 5_090_000,
    size: 9,
    anchor: 'center',
    // the helix lies at an angle in the file
    upright: true,
    credit:
      '« DNA », par LucasPresoto (sketchfab.com/LucasPresoto), licence CC BY 4.0, distribué par AiZity. Présenté ici avec un shader de surbrillance.',
  },
  syringe: {
    id: 'syringe',
    label: 'Seringue médicale',
    src: 'assets/models/medical-syringe.glb',
    bytes: 474_000,
    size: 5,
    anchor: 'center',
    credit: '« Medical syringe », par Alexander Troianovskyi (Sketchfab), licence CC BY 4.0. Compressé pour le web.',
  },
  turbine: {
    id: 'turbine',
    label: 'Éolienne hélicoïdale à axe vertical',
    src: 'assets/helical-vertical-wind-turbine.glb',
    bytes: 139_432,
    size: 8,
    anchor: 'ground',
    credit: 'Éolienne hélicoïdale — CC BY 4.0, vinish.dev',
  },
  tree: {
    id: 'tree',
    label: 'Févier d’Amérique',
    // the birch stands in where the locust may not be published
    src: 'assets/silver-birch-summer.glb',
    optimized: 'assets/models/honey-locust-tree.glb',
    bytes: 500_000,
    size: 5,
    anchor: 'trunk',
    credit: 'Févier d’Amérique (Gleditsia triacanthos) — xfrog, CGTrader Royalty Free. À défaut : bouleau verruqueux — CC0, mint.gg',
  },
  ship: {
    id: 'ship',
    label: 'Vaisseau Bubble Ship',
    src: 'assets/models/bubble-ship.glb',
    bytes: 333_000,
    size: 9,
    anchor: 'center',
    credit: '« Bubble Ship », par T-FLEX CAD ST (Free) (Sketchfab), licence CC BY 4.0. Simplifié pour le web.',
  },
  astronaut: {
    id: 'astronaut',
    label: 'Astronaute',
    src: 'assets/models/astronaut.glb',
    bytes: 1_520_000,
    size: 1.9,
    anchor: 'ground',
    pose: 'idle',
    skinned: true,
    credit: '« Astronaut », par aqsaaptechmsg (Sketchfab), licence CC BY 4.0. Simplifié pour le web.',
  },
  falcon: {
    id: 'falcon',
    label: 'Premier étage de Falcon 9',
    src: 'assets/models/falcon-9.glb',
    bytes: 131_000,
    size: 22,
    anchor: 'ground',
    credit: 'Falcon 9 — Soleg, CGTrader Royalty Free. Premier étage seul, simplifié pour le web.',
  },
  heart: {
    id: 'heart',
    label: 'Cœur',
    src: 'assets/models/liquid-heart.glb',
    bytes: 201_000,
    size: 6,
    anchor: 'center',
    credit: 'Cœur — stolyarovalesya, CGTrader Royalty Free. Simplifié pour le web.',
  },
  man: {
    id: 'man',
    label: 'Homme debout',
    src: 'assets/models/male-character.glb',
    bytes: 795_000,
    size: 1.8,
    anchor: 'ground',
    pose: 'idle',
    skinned: true,
    credit: 'Personnage masculin — Jaburudeen, CGTrader Royalty Free. Simplifié pour le web, avec des poses debout ajoutées ; des vêtements ordinaires sont dessinés par-dessus la combinaison.',
  },
  violetArm: {
    id: 'violetArm',
    label: 'Prothèse de bras Violet',
    src: 'assets/models/violets-prosthetic-arm.glb',
    bytes: 347_000,
    size: 38,
    anchor: 'center',
    // along +x, fingers first, with the palm down
    rotation: [0, Math.PI / 2, 0],
    pose: 'ClawKinda',
    skinned: true,
    credit: '« Violet’s prosthetic arm », par drei_icari (Sketchfab), licence CC BY 4.0. Simplifié pour le web.',
  },
  robotArm: {
    id: 'robotArm',
    label: 'Bras prothétique robotisé',
    src: 'assets/models/robotic-prosthetic-arm.glb',
    bytes: 2_140_000,
    size: 23,
    anchor: 'center',
    pose: 'Movement',
    skinned: true,
    credit: '« Robotic prosthetic arm », par Daz (Darren.Hogan) (Sketchfab), licence CC BY 4.0. Compressé pour le web.',
  },
}

export const SOUND_CREDITS = [
  'Voix : Kokoro-82M (hexgrad), licence Apache 2.0, voix ff_siwis issue du corpus SIWIS (CC BY 4.0).',
  'Musique et sons : composés et synthétisés pour ce musée.',
]

/** Where to look for a model, best first. Empty when its file was left out of the build. */
export function assetSources({ optimized, src }: AssetEntry): string[] {
  const all = optimized ? [optimized, src] : [src]
  return all.filter((path) => !path.startsWith('assets/models/') || MODELS.includes(path.slice('assets/models/'.length)))
}

/** False when a model was left out of this build. */
export const hasAsset = (id: AssetId) => assetSources(ASSETS[id]).length > 0

const base = import.meta.env.BASE_URL

/** Encodes each path segment, so names containing spaces resolve everywhere. */
export function assetUrl(path: string): string {
  return base + path.split('/').map(encodeURIComponent).join('/')
}

export type Tier = 'high' | 'medium' | 'low'

export interface QualitySettings {
  dpr: [number, number]
  shadows: boolean
  shadowMap: number
  /** Bloom and light shafts. Tone mapping and the grade always run. */
  post: boolean
  /** Scale of the water reflection; 0 reflects the sky only. */
  reflector: number
  stars: number
  dust: number
  /** Multiplier on exhibit particle counts. */
  particles: number
  trees: number
  /** Trees closer than this to the dais use the full model. */
  fullTrees: number
  nebulaOctaves: number
  /** Unload a hall's models once the visitor is this many chapters away. */
  keepChapters: number
}

export const QUALITY: Record<Tier, QualitySettings> = {
  high: { dpr: [1, 1.75], shadows: true, shadowMap: 2048, post: true, reflector: 1, stars: 5200, dust: 1100, particles: 1, trees: 72, fullTrees: 9, nebulaOctaves: 4, keepChapters: 99 },
  medium: { dpr: [0.85, 1.3], shadows: true, shadowMap: 1024, post: true, reflector: 0.55, stars: 3200, dust: 600, particles: 0.6, trees: 44, fullTrees: 4, nebulaOctaves: 3, keepChapters: 3 },
  low: { dpr: [0.6, 1], shadows: false, shadowMap: 512, post: false, reflector: 0, stars: 1600, dust: 240, particles: 0.35, trees: 24, fullTrees: 0, nebulaOctaves: 2, keepChapters: 2 },
}

/** First guess before any frame has been measured; PerformanceMonitor refines it. */
export function detectTier(): Tier {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const mobile = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900
  const cores = nav.hardwareConcurrency ?? 4
  const memory = nav.deviceMemory ?? 8
  let renderer = ''
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    renderer = String(gl && info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '').toLowerCase()
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    // detection is best effort
  }
  if (/swiftshader|llvmpipe|software|basic render/.test(renderer)) return 'low'
  if (mobile) return memory <= 4 ? 'low' : 'medium'
  if (cores <= 4 || memory <= 4) return 'medium'
  if (/intel|uhd|iris|mali|adreno|radeon\(tm\) graphics|vega \d+/.test(renderer)) return 'medium'
  return 'high'
}

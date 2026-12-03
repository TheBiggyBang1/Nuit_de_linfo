/**
 * A human silhouette from pure maths: smooth-blended distance fields, meshed with surface
 * nets. Units are metres (about 1.78 tall). The right forearm is left out on purpose — that
 * is where the prosthesis attaches.
 */
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three'

type V = [number, number, number]

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

function cone(x: number, y: number, z: number, a: V, b: V, ra: number, rb: number) {
  const bx = b[0] - a[0]
  const by = b[1] - a[1]
  const bz = b[2] - a[2]
  const px = x - a[0]
  const py = y - a[1]
  const pz = z - a[2]
  const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)))
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h)
}

function ellipsoid(x: number, y: number, z: number, c: V, r: V) {
  const px = (x - c[0]) / r[0]
  const py = (y - c[1]) / r[1]
  const pz = (z - c[2]) / r[2]
  const k = Math.hypot(px, py, pz)
  return (k - 1) * Math.min(r[0], r[1], r[2]) * (k > 1 ? 1 : 1)
}

/** Joints of the raised right arm, shared with the robotic limb and the nerves. */
export const RIGHT = {
  shoulder: [0.205, 1.385, 0] as V,
  elbow: [0.37, 1.135, 0.05] as V,
  wrist: [0.53, 1.375, 0.16] as V,
}

/** `whole` gives both arms, for the silhouettes; otherwise the right forearm is missing. */
export function humanSDF(x: number, y: number, z: number, whole = false, coat = whole) {
  const ax = Math.abs(x)
  let d = ellipsoid(ax, y, z, [0, 1.645, 0.005], [0.083, 0.118, 0.1])
  d = smin(d, ellipsoid(ax, y, z, [0, 1.575, 0.035], [0.058, 0.07, 0.062]), 0.04)
  d = smin(d, cone(ax, y, z, [0, 1.4, -0.015], [0, 1.55, 0], 0.062, 0.052), 0.035)
  // torso
  let torso = ellipsoid(ax, y, z, [0, 1.26, 0], [0.172, 0.19, 0.108])
  torso = smin(torso, cone(ax, y, z, [0, 1.41, -0.015], [0.175, 1.385, -0.005], 0.068, 0.062), 0.09)
  torso = smin(torso, ellipsoid(ax, y, z, [0, 1.06, 0], [0.132, 0.16, 0.09]), 0.09)
  torso = smin(torso, ellipsoid(ax, y, z, [0, 0.92, -0.005], [0.158, 0.115, 0.105]), 0.08)
  d = smin(d, torso, 0.06)
  // legs
  let leg = cone(ax, y, z, [0.088, 0.88, 0], [0.105, 0.5, 0.012], 0.086, 0.056)
  leg = smin(leg, cone(ax, y, z, [0.105, 0.48, 0.006], [0.115, 0.28, -0.018], 0.052, 0.054), 0.05)
  leg = smin(leg, cone(ax, y, z, [0.115, 0.28, -0.018], [0.12, 0.08, -0.012], 0.054, 0.033), 0.04)
  leg = smin(leg, cone(ax, y, z, [0.12, 0.045, -0.04], [0.138, 0.032, 0.12], 0.04, 0.03), 0.04)
  d = smin(d, leg, 0.045)
  if (x < 0 || whole) {
    // relaxed arm
    let arm = cone(ax, y, z, [0.205, 1.385, -0.002], coat ? [0.262, 1.12, -0.015] : [0.285, 1.12, -0.015], 0.056, 0.042)
    arm = smin(arm, cone(ax, y, z, coat ? [0.262, 1.11, -0.015] : [0.285, 1.11, -0.015], coat ? [0.285, 0.88, 0.035] : [0.345, 0.88, 0.035], 0.044, 0.028), 0.03)
    // the silhouettes wear a long coat: they read as people, not mannequins
    if (coat) {
      d = smin(d, smin(arm, ellipsoid(ax, y, z, [0.29, 0.8, 0.052], [0.026, 0.075, 0.036]), 0.03), 0.05)
      return smin(d, cone(ax, y, z * 1.25, [0, 1.2, 0], [0, 0.5, -0.01], 0.15, 0.205), 0.06)
    }
    arm = smin(arm, ellipsoid(ax, y, z, [0.364, 0.8, 0.052], [0.028, 0.075, 0.038]), 0.03)
    arm = smin(arm, cone(ax, y, z, [0.352, 0.82, 0.07], [0.342, 0.76, 0.095], 0.016, 0.012), 0.015)
    arm = smin(arm, cone(ax, y, z, [0.37, 0.75, 0.055], [0.372, 0.69, 0.07], 0.024, 0.012), 0.02)
    d = smin(d, arm, 0.05)
  } else {
    let arm = cone(x, y, z, RIGHT.shoulder, RIGHT.elbow, 0.056, 0.044)
    arm = smin(arm, cone(x, y, z, RIGHT.elbow, [0.405, 1.185, 0.073], 0.044, 0.038), 0.03)
    d = smin(d, arm, 0.05)
  }
  return d
}

const cached: Record<string, BufferGeometry> = {}

/** Meshes the field once; later callers share the result. */
export function humanGeometry(step = 0.0155, whole = false, coat = whole): BufferGeometry {
  const name = `${step}${whole}${coat}`
  if (cached[name]) return cached[name]
  const min: V = [-0.46, -0.03, -0.18]
  const max: V = [0.48, 1.82, 0.2]
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / step) + 1)
  const [nx, ny, nz] = n
  const field = new Float32Array(nx * ny * nz)
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) field[at(i, j, k)] = humanSDF(min[0] + i * step, min[1] + j * step, min[2] + k * step, whole, coat)

  const vertex = new Int32Array(nx * ny * nz).fill(-1)
  const pos: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  const CORNERS: V[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  const h = 0.004
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const val = CORNERS.map(([a, b, c]) => field[at(i + a, j + b, k + c)])
        let mask = 0
        val.forEach((v, c) => (mask |= v < 0 ? 1 << c : 0))
        if (mask === 0 || mask === 255) continue
        let sx = 0
        let sy = 0
        let sz = 0
        let count = 0
        for (const [a, b] of EDGES) {
          if (val[a] < 0 === val[b] < 0) continue
          const t = val[a] / (val[a] - val[b])
          sx += CORNERS[a][0] + (CORNERS[b][0] - CORNERS[a][0]) * t
          sy += CORNERS[a][1] + (CORNERS[b][1] - CORNERS[a][1]) * t
          sz += CORNERS[a][2] + (CORNERS[b][2] - CORNERS[a][2]) * t
          count++
        }
        const x = min[0] + (i + sx / count) * step
        const y = min[1] + (j + sy / count) * step
        const z = min[2] + (k + sz / count) * step
        vertex[at(i, j, k)] = pos.length / 3
        pos.push(x, y, z)
        const g = new Vector3(
          humanSDF(x + h, y, z, whole, coat) - humanSDF(x - h, y, z, whole, coat),
          humanSDF(x, y + h, z, whole, coat) - humanSDF(x, y - h, z, whole, coat),
          humanSDF(x, y, z + h, whole, coat) - humanSDF(x, y, z - h, whole, coat),
        ).normalize()
        nor.push(g.x, g.y, g.z)
      }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) idx.push(a, c, b, b, c, d)
    else idx.push(a, b, c, b, d, c)
  }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v0 = field[at(i, j, k)] < 0
        if (v0 !== field[at(i + 1, j, k)] < 0)
          quad(vertex[at(i, j - 1, k - 1)], vertex[at(i, j, k - 1)], vertex[at(i, j - 1, k)], vertex[at(i, j, k)], !v0)
        if (v0 !== field[at(i, j + 1, k)] < 0)
          quad(vertex[at(i - 1, j, k - 1)], vertex[at(i, j, k - 1)], vertex[at(i - 1, j, k)], vertex[at(i, j, k)], v0)
        if (v0 !== field[at(i, j, k + 1)] < 0)
          quad(vertex[at(i - 1, j - 1, k)], vertex[at(i, j - 1, k)], vertex[at(i - 1, j, k)], vertex[at(i, j, k)], !v0)
      }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setIndex(idx)
  g.computeBoundingSphere()
  cached[name] = g
  return g
}

const curve = (pts: V[]) => new CatmullRomCurve3(pts.map((p) => new Vector3(...p)), false, 'centripetal')

/** Main nerve routes. `right` is the one that crosses into the prosthesis. */
export const NERVES = {
  spine: curve([[0, 1.67, -0.02], [0, 1.56, -0.035], [0, 1.4, -0.05], [0, 1.2, -0.06], [0, 1.0, -0.05], [0, 0.9, -0.04]]),
  left: curve([[0, 1.46, -0.045], [-0.1, 1.41, -0.03], [-0.2, 1.385, 0], [-0.285, 1.11, -0.012], [-0.345, 0.88, 0.035], [-0.37, 0.72, 0.06]]),
  right: curve([[0, 1.46, -0.045], [0.1, 1.41, -0.03], RIGHT.shoulder, RIGHT.elbow]),
  legL: curve([[0, 0.92, -0.04], [-0.08, 0.86, 0], [-0.105, 0.49, 0.006], [-0.12, 0.08, -0.01], [-0.135, 0.035, 0.09]]),
  legR: curve([[0, 0.92, -0.04], [0.08, 0.86, 0], [0.105, 0.49, 0.006], [0.12, 0.08, -0.01], [0.135, 0.035, 0.09]]),
  ribsL: [1.32, 1.22, 1.12].map((y) => curve([[0, y, -0.055], [-0.09, y - 0.02, -0.06], [-0.14, y - 0.05, 0.01], [-0.06, y - 0.08, 0.09]])),
  ribsR: [1.32, 1.22, 1.12].map((y) => curve([[0, y, -0.055], [0.09, y - 0.02, -0.06], [0.14, y - 0.05, 0.01], [0.06, y - 0.08, 0.09]])),
}

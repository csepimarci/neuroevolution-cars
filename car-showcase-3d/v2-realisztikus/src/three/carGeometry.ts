import * as THREE from 'three'
import { CAR, PANELS, uToZ, zToU } from './carDims'

/**
 * Procedural GT-R body built as lofted parametric surfaces.
 * A loft "grid" is sampled once; panels (hood, quarter, headlights …) are
 * extracted as sub-rectangles of the same grid so they share normals & UVs
 * and fit together seamlessly.
 */

// ---------------------------------------------------------------------------
// smooth 1D profiles (cubic Hermite through control points)
// ---------------------------------------------------------------------------

export function profile(points: [number, number][]) {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const n = points.length
  const m = ys.map((_, i) => {
    if (i === 0) return (ys[1] - ys[0]) / (xs[1] - xs[0])
    if (i === n - 1) return (ys[n - 1] - ys[n - 2]) / (xs[n - 1] - xs[n - 2])
    return (ys[i + 1] - ys[i - 1]) / (xs[i + 1] - xs[i - 1])
  })
  return (x: number) => {
    if (x <= xs[0]) return ys[0]
    if (x >= xs[n - 1]) return ys[n - 1]
    let i = 0
    while (i < n - 2 && x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i]
    const t = (x - xs[i]) / h
    const t2 = t * t
    const t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h * m[i + 1]
    )
  }
}

// Lower body profiles along z
const bodyTop = profile([
  [-2.355, 0.6],
  [-2.25, 0.7],
  [-2.05, 0.8],
  [-1.7, 0.86],
  [-1.2, 0.885],
  [-0.75, 0.925],
  [-0.3, 0.965],
  [0.4, 0.99],
  [1.1, 1.02],
  [1.6, 1.05],
  [2.1, 1.065],
  [2.3, 1.04],
  [2.355, 1.0],
])
const bodyBottom = profile([
  [-2.355, 0.2],
  [-2.15, 0.17],
  [-1.8, 0.15],
  [0, 0.14],
  [1.9, 0.16],
  [2.2, 0.27],
  [2.355, 0.34],
])
const bodyHalfWidth = profile([
  [-2.355, 0.8],
  [-2.2, 0.87],
  [-1.95, 0.925],
  [-1.4, 0.955],
  [-0.95, 0.925],
  [-0.2, 0.905],
  [0.7, 0.94],
  [1.35, 0.972],
  [1.95, 0.935],
  [2.355, 0.87],
])

export const bodyProfiles = { top: bodyTop, bottom: bodyBottom, halfWidth: bodyHalfWidth }

/** rounded nose / tail: circular end factor */
function endFactor(u: number) {
  const a = 0.034
  const b = 0.02
  if (u < a) {
    const t = 1 - u / a
    return Math.sqrt(Math.max(0, 1 - t * t))
  }
  if (u > 1 - b) {
    const t = 1 - (1 - u) / b
    return Math.sqrt(Math.max(0, 1 - t * t))
  }
  return 1
}

function archY(z: number) {
  let y = -Infinity
  for (const zc of [CAR.zFront, CAR.zRear]) {
    const dz = z - zc
    if (Math.abs(dz) < CAR.archR) y = Math.max(y, CAR.wheelR + Math.sqrt(CAR.archR * CAR.archR - dz * dz))
  }
  return y
}

// ---------------------------------------------------------------------------
// cross sections
// ---------------------------------------------------------------------------

interface SectionParams {
  wBottom: number
  wShoulder: number
  yb: number
  yt: number
  r: number
  crown: number
}

/** Left-half polyline from the sill (s=0) up and over to the roof centre (s=1), arc-length parameterised. */
function sectionPolyline(p: SectionParams) {
  const { wBottom, wShoulder, yb, yt, crown } = p
  const r = Math.max(0.005, Math.min(p.r, (yt - yb) * 0.45, wShoulder * 0.45))
  const ysh = Math.max(yb, yt - crown - r)
  const pts: [number, number][] = []
  const NS = 14
  for (let i = 0; i <= NS; i++) {
    const t = i / NS
    // bulged side: tucks in at the sill, full width at the shoulder
    const k = 1 - (1 - t) * (1 - t)
    const x = -(wBottom + (wShoulder - wBottom) * k)
    pts.push([x, yb + (ysh - yb) * t])
  }
  const NC = 14
  for (let i = 1; i <= NC; i++) {
    const phi = Math.PI - (i / NC) * (Math.PI / 2)
    pts.push([-wShoulder + r + r * Math.cos(phi), ysh + r * Math.sin(phi)])
  }
  const NT = 16
  const span = wShoulder - r
  for (let i = 1; i <= NT; i++) {
    const x = -span * (1 - i / NT)
    const q = span > 0 ? x / span : 0
    pts.push([x, ysh + r + crown * (1 - q * q)])
  }
  const cum = [0]
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  }
  const total = cum[cum.length - 1] || 1
  return (s: number): [number, number] => {
    const d = s * total
    let i = 1
    while (i < cum.length - 1 && cum[i] < d) i++
    const seg = cum[i] - cum[i - 1] || 1
    const t = Math.min(1, Math.max(0, (d - cum[i - 1]) / seg))
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]
  }
}

function fullSection(half: (s: number) => [number, number]) {
  return (v: number): [number, number] => {
    if (v <= 0.5) return half(v / 0.5)
    const [x, y] = half((1 - v) / 0.5)
    return [-x, y]
  }
}

// ---------------------------------------------------------------------------
// grid
// ---------------------------------------------------------------------------

export interface LoftGrid {
  us: number[]
  vs: number[]
  pos: Float32Array
  nor: Float32Array
}

function uniqueSorted(values: number[]) {
  const s = [...values].sort((a, b) => a - b)
  const out: number[] = []
  for (const v of s) if (out.length === 0 || Math.abs(v - out[out.length - 1]) > 1e-6) out.push(v)
  return out
}

function buildGrid(
  us: number[],
  vs: number[],
  station: (u: number) => (v: number) => [number, number, number],
  tipNormals?: { start: THREE.Vector3; end: THREE.Vector3 },
): LoftGrid {
  const nu = us.length
  const nv = vs.length
  const pos = new Float32Array(nu * nv * 3)
  for (let i = 0; i < nu; i++) {
    const sec = station(us[i])
    for (let j = 0; j < nv; j++) {
      const p = sec(vs[j])
      const k = (i * nv + j) * 3
      pos[k] = p[0]
      pos[k + 1] = p[1]
      pos[k + 2] = p[2]
    }
  }
  const nor = new Float32Array(nu * nv * 3)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const P = (i: number, j: number, out: THREE.Vector3) => {
    const k = (i * nv + j) * 3
    return out.set(pos[k], pos[k + 1], pos[k + 2])
  }
  const t1 = new THREE.Vector3()
  const t2 = new THREE.Vector3()
  const n = new THREE.Vector3()
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      // search outward for a non-degenerate tangent
      let du = 0
      for (let s = 1; s < 4 && du < 1e-7; s++) {
        P(Math.min(nu - 1, i + s), j, a)
        P(Math.max(0, i - s), j, b)
        t1.subVectors(a, b)
        du = t1.lengthSq()
      }
      let dv = 0
      for (let s = 1; s < 6 && dv < 1e-7; s++) {
        P(i, Math.min(nv - 1, j + s), a)
        P(i, Math.max(0, j - s), b)
        t2.subVectors(a, b)
        dv = t2.lengthSq()
      }
      n.crossVectors(t1, t2)
      if (n.lengthSq() < 1e-12) {
        if (tipNormals) n.copy(i < nu / 2 ? tipNormals.start : tipNormals.end)
        else n.set(0, 1, 0)
      }
      n.normalize()
      const k = (i * nv + j) * 3
      nor[k] = n.x
      nor[k + 1] = n.y
      nor[k + 2] = n.z
    }
  }
  return { us, vs, pos, nor }
}

function idx(arr: number[], value: number) {
  let best = 0
  let bd = Infinity
  arr.forEach((v, i) => {
    const d = Math.abs(v - value)
    if (d < bd) {
      bd = d
      best = i
    }
  })
  return best
}

export interface PatchOptions {
  /** push vertices along normal (m) */
  offset?: number
  /** remap uv to 0..1 inside the patch */
  localUV?: boolean
  /** subtract this point from every vertex (for pivots) */
  origin?: THREE.Vector3
  flip?: boolean
}

export function extractPatch(g: LoftGrid, u0: number, u1: number, v0: number, v1: number, o: PatchOptions = {}) {
  const i0 = idx(g.us, u0)
  const i1 = idx(g.us, u1)
  const j0 = idx(g.vs, v0)
  const j1 = idx(g.vs, v1)
  const nv = g.vs.length
  const cu = i1 - i0 + 1
  const cv = j1 - j0 + 1
  const positions = new Float32Array(cu * cv * 3)
  const normals = new Float32Array(cu * cv * 3)
  const uvs = new Float32Array(cu * cv * 2)
  const off = o.offset ?? 0
  for (let i = 0; i < cu; i++) {
    for (let j = 0; j < cv; j++) {
      const k = ((i0 + i) * nv + (j0 + j)) * 3
      const q = (i * cv + j) * 3
      positions[q] = g.pos[k] + g.nor[k] * off - (o.origin?.x ?? 0)
      positions[q + 1] = g.pos[k + 1] + g.nor[k + 1] * off - (o.origin?.y ?? 0)
      positions[q + 2] = g.pos[k + 2] + g.nor[k + 2] * off - (o.origin?.z ?? 0)
      normals[q] = g.nor[k]
      normals[q + 1] = g.nor[k + 1]
      normals[q + 2] = g.nor[k + 2]
      const uu = g.us[i0 + i]
      const vv = g.vs[j0 + j]
      const w = (i * cv + j) * 2
      if (o.localUV) {
        uvs[w] = (uu - g.us[i0]) / (g.us[i1] - g.us[i0] || 1)
        uvs[w + 1] = (vv - g.vs[j0]) / (g.vs[j1] - g.vs[j0] || 1)
      } else {
        uvs[w] = uu
        uvs[w + 1] = vv
      }
    }
  }
  const index: number[] = []
  for (let i = 0; i < cu - 1; i++) {
    for (let j = 0; j < cv - 1; j++) {
      const a = i * cv + j
      const b = (i + 1) * cv + j
      const c = (i + 1) * cv + j + 1
      const d = i * cv + j + 1
      // winding so that front faces point along +normal (du × dv)
      if (o.flip) index.push(a, d, b, b, d, c)
      else index.push(a, b, d, b, c, d)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(index)
  geo.computeBoundingSphere()
  geo.computeBoundingBox()
  return geo
}

/** iso-parametric line grid for the X-ray blueprint look */
export function gridLines(g: LoftGrid, everyU: number, everyV: number) {
  const nv = g.vs.length
  const nu = g.us.length
  const pts: number[] = []
  const push = (i: number, j: number) => {
    const k = (i * nv + j) * 3
    pts.push(g.pos[k], g.pos[k + 1], g.pos[k + 2])
  }
  for (let i = 0; i < nu; i += everyU) for (let j = 0; j < nv - 1; j++) { push(i, j); push(i, j + 1) }
  for (let j = 0; j < nv; j += everyV) for (let i = 0; i < nu - 1; i++) { push(i, j); push(i + 1, j) }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  return geo
}

// ---------------------------------------------------------------------------
// GT-R surfaces
// ---------------------------------------------------------------------------

function bodyStation(u: number) {
  const z = uToZ(u)
  const e = endFactor(u)
  const w = bodyHalfWidth(z)
  const yb0 = bodyBottom(z)
  const yt0 = bodyTop(z)
  const mid = yb0 + (yt0 - yb0) * 0.45
  const yb = mid + (yb0 - mid) * e
  const yt = mid + (yt0 - mid) * e
  const ww = w * e
  const half = sectionPolyline({ wBottom: ww * 0.915, wShoulder: ww, yb, yt, r: 0.23 * e, crown: 0.075 * e })
  const sec = fullSection(half)
  const ay = archY(z)
  return (v: number): [number, number, number] => {
    const [x, y] = sec(v)
    return [x, Math.max(y, ay), z]
  }
}

const greenTop = profile([
  [-0.84, 0.86],
  [-0.72, 0.95],
  [-0.4, 1.13],
  [-0.05, 1.3],
  [0.25, 1.36],
  [0.6, 1.365],
  [0.9, 1.33],
  [1.2, 1.23],
  [1.48, 1.11],
  [1.66, 1.02],
])
const greenTopHalfWidth = profile([
  [-0.84, 0.72],
  [-0.4, 0.63],
  [0.0, 0.57],
  [0.6, 0.57],
  [1.2, 0.61],
  [1.66, 0.72],
])

function greenStation(ug: number) {
  const { z0, z1 } = PANELS.greenhouse
  const z = z0 + (z1 - z0) * ug
  const yt = greenTop(z)
  const yb = bodyTop(z) - 0.16
  const wb = bodyHalfWidth(z) - 0.13
  const ws = Math.min(wb - 0.02, greenTopHalfWidth(z))
  const half = sectionPolyline({ wBottom: wb, wShoulder: ws, yb, yt, r: 0.14, crown: 0.045 })
  const sec = fullSection(half)
  return (v: number): [number, number, number] => {
    const [x, y] = sec(v)
    return [x, y, z]
  }
}

export interface CarGeometries {
  body: THREE.BufferGeometry[]
  hood: THREE.BufferGeometry
  hoodPivot: THREE.Vector3
  quarter: THREE.BufferGeometry
  greenhouse: THREE.BufferGeometry
  glass: THREE.BufferGeometry
  headlightL: THREE.BufferGeometry
  headlightR: THREE.BufferGeometry
  bodyLines: THREE.BufferGeometry
  greenLines: THREE.BufferGeometry
  ghostBody: THREE.BufferGeometry
}

let cached: CarGeometries | null = null

export function buildCarGeometries(): CarGeometries {
  if (cached) return cached
  const { hood: H, quarter: Q, cabin: C } = PANELS

  // --- lower body grid
  const us: number[] = []
  const N = 230
  for (let i = 0; i <= N; i++) us.push(0.5 - 0.5 * Math.cos((Math.PI * i) / N))
  for (let i = 0; i <= 120; i++) us.push(i / 120)
  for (const zc of [CAR.zFront, CAR.zRear]) for (let k = -14; k <= 14; k++) us.push(zToU(zc + (k / 14) * CAR.archR))
  us.push(H.u0, H.u1, Q.u0, Q.u1, C.u0, C.u1, 0.008, 0.075)
  const vs: number[] = []
  for (let j = 0; j <= 110; j++) vs.push(j / 110)
  vs.push(H.v0, H.v1, Q.v0, Q.v1, C.v0, C.v1, 0.17, 0.33, 0.67, 0.83)
  const grid = buildGrid(uniqueSorted(us.filter((u) => u >= 0 && u <= 1)), uniqueSorted(vs), bodyStation, {
    start: new THREE.Vector3(0, 0, -1),
    end: new THREE.Vector3(0, 0, 1),
  })

  const body = [
    extractPatch(grid, 0, H.u0, 0, 1),
    extractPatch(grid, H.u0, H.u1, 0, H.v0),
    extractPatch(grid, H.u0, H.u1, H.v1, 1),
    extractPatch(grid, H.u1, C.u0, 0, 1),
    extractPatch(grid, C.u0, Q.u0, 0, C.v0),
    extractPatch(grid, C.u0, Q.u0, C.v1, 1),
    extractPatch(grid, Q.u0, C.u1, Q.v1, C.v0),
    extractPatch(grid, Q.u0, C.u1, C.v1, 1),
    extractPatch(grid, C.u1, Q.u1, Q.v1, 1),
    extractPatch(grid, Q.u1, 1, 0, 1),
  ]
  // hood pivots about its trailing (windscreen) edge
  const hoodPivot = new THREE.Vector3(0, bodyTop(uToZ(H.u1)) + 0.02, uToZ(H.u1))
  const hood = extractPatch(grid, H.u0, H.u1, H.v0, H.v1, { origin: hoodPivot })
  const quarter = extractPatch(grid, Q.u0, Q.u1, Q.v0, Q.v1)

  const headlightL = extractPatch(grid, 0.008, 0.075, 0.17, 0.33, { offset: 0.004, localUV: true })
  const headlightR = extractPatch(grid, 0.008, 0.075, 0.67, 0.83, { offset: 0.004, localUV: true })

  // coarse grid for blueprint lines + ghost shell
  const cus: number[] = []
  for (let i = 0; i <= 64; i++) cus.push(0.5 - 0.5 * Math.cos((Math.PI * i) / 64))
  const cvs: number[] = []
  for (let j = 0; j <= 36; j++) cvs.push(j / 36)
  const coarse = buildGrid(cus, cvs, bodyStation, { start: new THREE.Vector3(0, 0, -1), end: new THREE.Vector3(0, 0, 1) })
  const bodyLines = gridLines(coarse, 2, 3)
  const ghostBody = extractPatch(grid, 0, 1, 0, 1)

  // --- greenhouse
  const gus: number[] = []
  for (let i = 0; i <= 120; i++) gus.push(i / 120)
  const gvs: number[] = []
  for (let j = 0; j <= 80; j++) gvs.push(j / 80)
  const ggrid = buildGrid(gus, gvs, greenStation)
  const greenhouse = extractPatch(ggrid, 0, 1, 0, 1)
  const glass = extractPatch(ggrid, 0, 1, 0, 1, { offset: -0.008 })
  const gcoarse = buildGrid(
    gus.filter((_, i) => i % 4 === 0),
    gvs.filter((_, i) => i % 4 === 0),
    greenStation,
  )
  const greenLines = gridLines(gcoarse, 2, 2)

  cached = { body, hood, hoodPivot, quarter, greenhouse, glass, headlightL, headlightR, bodyLines, greenLines, ghostBody }
  return cached
}

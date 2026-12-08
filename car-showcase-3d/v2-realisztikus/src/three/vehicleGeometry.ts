import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { profile } from './carGeometry'
import { createRadialTexture } from './textures'

/**
 * Procedural traffic vehicles: each body is a lofted superellipse surface
 * driven by side-profile curves (roof line, floor line, half width, beltline).
 * Faces are classified into paint / glass / underbody groups so windows,
 * pillars and wheel arches read correctly without any textures.
 */

export type VehicleKind = 'sedan' | 'hatch' | 'wagon' | 'suv' | 'van' | 'truck'

type Keys = [number, number][]
interface BodySpec {
  L: number
  top: Keys
  bot: Keys
  half: Keys
  belt: Keys
  /** u stations: windshield base, roof front, roof rear, rear window base */
  glass: [number, number, number, number]
  /** side glass ends here (vans / truck cabs only have cab windows) */
  sideGlassEnd?: number
  pillars: number[]
  wheelU: number[]
  wheelR: number
  tumble: number
  n: number
  headY: number
  tailY: number
  /** height of the third brake light (0 = none) */
  chmslY: number
}

const SPECS: Record<Exclude<VehicleKind, 'truck'> | 'cab', BodySpec> = {
  sedan: {
    L: 4.78,
    top: [[0, 0.6], [0.025, 0.72], [0.08, 0.8], [0.27, 0.9], [0.32, 0.94], [0.47, 1.42], [0.66, 1.44], [0.8, 1.1], [0.86, 1.01], [0.97, 1.0], [1, 0.84]],
    bot: [[0, 0.36], [0.04, 0.24], [0.5, 0.2], [0.96, 0.26], [1, 0.42]],
    half: [[0, 0.74], [0.05, 0.88], [0.2, 0.92], [0.8, 0.92], [0.96, 0.88], [1, 0.78]],
    belt: [[0, 0.7], [0.3, 0.93], [0.8, 1.0], [1, 0.95]],
    glass: [0.31, 0.47, 0.66, 0.82],
    pillars: [0.565],
    wheelU: [0.19, 0.79],
    wheelR: 0.33,
    tumble: 0.68,
    n: 3.3,
    headY: 0.58,
    tailY: 0.86,
    chmslY: 1.12,
  },
  hatch: {
    L: 4.2,
    top: [[0, 0.62], [0.03, 0.74], [0.1, 0.82], [0.3, 0.96], [0.48, 1.46], [0.8, 1.48], [0.93, 1.32], [0.98, 1.06], [1, 0.88]],
    bot: [[0, 0.36], [0.05, 0.25], [0.5, 0.2], [0.95, 0.28], [1, 0.42]],
    half: [[0, 0.74], [0.06, 0.87], [0.25, 0.9], [0.85, 0.9], [1, 0.8]],
    belt: [[0, 0.72], [0.3, 0.96], [0.9, 1.02], [1, 0.98]],
    glass: [0.3, 0.48, 0.8, 0.97],
    pillars: [0.62],
    wheelU: [0.17, 0.83],
    wheelR: 0.31,
    tumble: 0.7,
    n: 3.4,
    headY: 0.6,
    tailY: 0.9,
    chmslY: 1.42,
  },
  wagon: {
    L: 4.85,
    top: [[0, 0.6], [0.025, 0.72], [0.08, 0.8], [0.27, 0.9], [0.32, 0.94], [0.47, 1.44], [0.9, 1.45], [0.97, 1.24], [1, 0.9]],
    bot: [[0, 0.36], [0.04, 0.24], [0.5, 0.2], [0.96, 0.27], [1, 0.42]],
    half: [[0, 0.74], [0.05, 0.88], [0.2, 0.92], [0.85, 0.92], [1, 0.82]],
    belt: [[0, 0.7], [0.3, 0.93], [0.9, 1.0], [1, 0.97]],
    glass: [0.31, 0.47, 0.9, 0.98],
    pillars: [0.565, 0.79],
    wheelU: [0.19, 0.8],
    wheelR: 0.33,
    tumble: 0.7,
    n: 3.3,
    headY: 0.58,
    tailY: 0.88,
    chmslY: 1.4,
  },
  suv: {
    L: 4.7,
    top: [[0, 0.78], [0.03, 0.92], [0.1, 1.0], [0.3, 1.1], [0.45, 1.66], [0.88, 1.68], [0.97, 1.45], [1, 1.05]],
    bot: [[0, 0.5], [0.05, 0.34], [0.5, 0.3], [0.95, 0.38], [1, 0.55]],
    half: [[0, 0.8], [0.06, 0.92], [0.25, 0.95], [0.85, 0.95], [1, 0.86]],
    belt: [[0, 0.95], [0.3, 1.13], [0.9, 1.18], [1, 1.15]],
    glass: [0.29, 0.45, 0.88, 0.98],
    pillars: [0.58, 0.78],
    wheelU: [0.18, 0.82],
    wheelR: 0.38,
    tumble: 0.74,
    n: 3.8,
    headY: 0.84,
    tailY: 1.08,
    chmslY: 1.62,
  },
  van: {
    L: 5.6,
    top: [[0, 0.85], [0.03, 1.05], [0.1, 1.15], [0.18, 1.32], [0.27, 2.36], [0.97, 2.42], [1, 2.3]],
    bot: [[0, 0.45], [0.05, 0.32], [0.5, 0.3], [1, 0.4]],
    half: [[0, 0.86], [0.05, 0.97], [0.2, 1.0], [1, 1.0]],
    belt: [[0, 1.0], [0.2, 1.26], [1, 1.3]],
    glass: [0.17, 0.27, 0.99, 1],
    sideGlassEnd: 0.33,
    pillars: [],
    wheelU: [0.17, 0.8],
    wheelR: 0.36,
    tumble: 0.9,
    n: 4.6,
    headY: 0.9,
    tailY: 1.0,
    chmslY: 2.32,
  },
  cab: {
    L: 2.4,
    top: [[0, 1.4], [0.06, 2.6], [0.12, 3.02], [1, 3.08]],
    bot: [[0, 0.55], [1, 0.55]],
    half: [[0, 1.1], [0.08, 1.22], [1, 1.22]],
    belt: [[0, 1.7], [1, 1.75]],
    glass: [0.02, 0.11, 1, 1],
    sideGlassEnd: 0.32,
    pillars: [],
    wheelU: [],
    wheelR: 0.5,
    tumble: 0.97,
    n: 7,
    headY: 0.85,
    tailY: 0,
    chmslY: 0,
  },
}

/** overall length per kind (m) — used by the traffic model */
export const VEHICLE_LENGTH: Record<VehicleKind, number> = {
  sedan: SPECS.sedan.L,
  hatch: SPECS.hatch.L,
  wagon: SPECS.wagon.L,
  suv: SPECS.suv.L,
  van: SPECS.van.L,
  truck: 16.4,
}

const N_U = 120
const HALF = 30 // samples per half section
const N_V = HALF * 2

/** zones of a section sample */
const Z_FLOOR = 0
const Z_SIDE = 1
const Z_DECK = 2
const Z_GLASS = 3
const Z_RAIL = 4
const Z_ROOF = 5

/**
 * Automotive cross-section (right half, bottom centre → roof centre):
 * flat floor, rounded sill, slightly bulged flank, crisp shoulder, a short
 * deck, an inward-leaning greenhouse, a roof rail radius and a crowned roof.
 * Resampled by arc length so neighbouring stations line up.
 */
function sectionHalf(w: number, yb: number, yBelt: number, yt: number, tumble: number) {
  const gh = Math.max(0, yt - yBelt)
  const rB = Math.min(0.1, (yBelt - yb) * 0.3)
  const rS = 0.06
  const pts: [number, number, number][] = []
  const wl = w * 0.9
  pts.push([0, yb, Z_FLOOR])
  pts.push([wl - rB, yb, Z_FLOOR])
  for (let i = 1; i <= 4; i++) {
    const a = -Math.PI / 2 + (i / 4) * (Math.PI / 2)
    pts.push([wl - rB + Math.cos(a) * rB, yb + rB + Math.sin(a) * rB, Z_SIDE])
  }
  const ySide0 = yb + rB
  const ySide1 = Math.max(ySide0 + 0.02, yBelt - rS)
  for (let i = 1; i <= 8; i++) {
    const t = i / 8
    pts.push([wl + (w - wl) * (1 - (1 - t) * (1 - t)), ySide0 + (ySide1 - ySide0) * t, Z_SIDE])
  }
  for (let i = 1; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2)
    pts.push([w - rS + Math.cos(a) * rS, ySide1 + Math.sin(a) * rS, Z_DECK])
  }
  const k = THREE.MathUtils.smoothstep(gh, 0.02, 0.25)
  const xg0 = w - rS - 0.07 * k
  const xg1 = Math.min(xg0 - 0.01, THREE.MathUtils.lerp(xg0, w * tumble, k))
  const rR = 0.09 * k
  pts.push([xg0, yBelt + 0.005, Z_DECK])
  if (gh > 0.02) {
    const yTopSide = yt - rR - 0.02
    for (let i = 1; i <= 5; i++) {
      const t = i / 5
      pts.push([xg0 + (xg1 - xg0) * t, yBelt + (yTopSide - yBelt) * t, Z_GLASS])
    }
    for (let i = 1; i <= 4; i++) {
      const a = (i / 4) * (Math.PI / 2)
      pts.push([xg1 - rR + Math.cos(a) * rR, yTopSide + Math.sin(a) * rR, Z_RAIL])
    }
  }
  const xr = pts[pts.length - 1][0]
  const yr = pts[pts.length - 1][1]
  const crown = 0.025 + 0.02 * k
  for (let i = 1; i <= 6; i++) {
    const t = i / 6
    const x = xr * (1 - t)
    pts.push([x, yr + crown * (1 - (x / Math.max(xr, 1e-3)) ** 2), Z_ROOF])
  }
  // arc-length resample
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const total = cum[cum.length - 1]
  const out: [number, number, number][] = []
  let j = 1
  for (let n = 0; n <= HALF; n++) {
    const d = (n / HALF) * total
    while (j < cum.length - 1 && cum[j] < d) j++
    const seg = cum[j] - cum[j - 1] || 1
    const t = THREE.MathUtils.clamp((d - cum[j - 1]) / seg, 0, 1)
    out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * t, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * t, t < 0.5 ? pts[j - 1][2] : pts[j][2]])
  }
  return out
}

/** Build the lofted body of one spec. Groups: 0 paint, 1 glass, 2 underbody/trim. */
function buildBody(s: BodySpec, wheelZs: number[], archR: number) {
  const top = profile(s.top)
  const botRaw = profile(s.bot)
  const half = profile(s.half)
  const belt = profile(s.belt)
  const L = s.L
  const zOf = (u: number) => -L / 2 + u * L
  /** wheel-arch height at u (−∞ away from the wheels) */
  const arch = (u: number) => {
    let y = -Infinity
    const z = zOf(u)
    for (const wz of wheelZs) {
      const dz = Math.abs(z - wz)
      if (dz < archR) y = Math.max(y, s.wheelR + Math.sqrt(archR * archR - dz * dz) * 0.95)
    }
    return y
  }
  const bot = botRaw

  const pos: number[] = []
  const meta: { zone: number; u: number; y: number; well: boolean }[] = []
  for (let i = 0; i <= N_U; i++) {
    const u = i / N_U
    const z = zOf(u)
    const yt = top(u)
    const yb = Math.min(bot(u), yt - 0.12)
    const yBelt = Math.min(belt(u), yt)
    const sec = sectionHalf(half(u), yb, yBelt, yt, s.tumble)
    const ay = arch(u)
    for (let j = 0; j <= N_V; j++) {
      const n = j <= HALF ? j : N_V - j
      const sign = j <= HALF ? 1 : -1
      const [x, y0, zone] = sec[n]
      const well = y0 < ay && zone <= Z_SIDE
      const y = well ? ay : y0
      pos.push(x * sign, y, z)
      meta.push({ zone, u, y, well })
    }
  }

  const groups: number[][] = [[], [], []]
  const idx = (i: number, j: number) => i * (N_V + 1) + j
  const [ga, gb, gc, gd] = s.glass
  const sideEnd = s.sideGlassEnd ?? gd - 0.02
  for (let i = 0; i < N_U; i++) {
    for (let j = 0; j < N_V; j++) {
      const a = idx(i, j)
      const b = idx(i + 1, j)
      const c = idx(i + 1, j + 1)
      const d = idx(i, j + 1)
      const q = [meta[a], meta[b], meta[c], meta[d]]
      const u = (q[0].u + q[1].u) / 2
      const all = (z: number) => q.every((m) => m.zone === z)
      let g = 0
      if (q.every((m) => m.zone === Z_FLOOR) || q.filter((m) => m.well).length >= 2) g = 2
      else if (all(Z_GLASS)) {
        const pillar = s.pillars.some((p) => Math.abs(u - p) < 0.014)
        if (!pillar && u > ga + 0.03 && u < sideEnd) g = 1
      } else if (all(Z_ROOF) && ((u > ga && u < gb - 0.004) || (u > gc + 0.004 && u < gd))) g = 1
      else if ((u < 0.035 || u > 0.965) && q.every((m) => m.y < bot(u) + 0.11)) g = 2 // bumper valance
      groups[g].push(a, d, b, b, d, c) // outward-facing winding
    }
  }

  // end caps (own vertices so their normals stay flat)
  const cap = (i: number, flip: boolean) => {
    const start = pos.length / 3
    let cys = 0
    for (let j = 0; j <= N_V; j++) {
      const k = idx(i, j) * 3
      pos.push(pos[k], pos[k + 1], pos[k + 2])
      cys += pos[k + 1]
    }
    const center = pos.length / 3
    pos.push(0, cys / (N_V + 1), pos[idx(i, 0) * 3 + 2])
    for (let j = 0; j < N_V; j++) {
      if (flip) groups[0].push(center, start + j + 1, start + j)
      else groups[0].push(center, start + j, start + j + 1)
    }
  }
  cap(0, true)
  cap(N_U, false)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const index: number[] = []
  groups.forEach((g, gi) => {
    geo.addGroup(index.length, g.length, gi)
    index.push(...g)
  })
  geo.setIndex(index)
  geo.computeVertexNormals()
  return { geo, top, half, bot, belt }
}

// ---------------------------------------------------------------------------
// shared resources
// ---------------------------------------------------------------------------

let shared: ReturnType<typeof buildShared> | null = null
function buildShared() {
  const bodies = {} as Record<string, ReturnType<typeof buildBody> & { wheelZs: number[] }>
  for (const k of ['sedan', 'hatch', 'wagon', 'suv', 'van', 'cab'] as const) {
    const s = SPECS[k]
    const wheelZs = s.wheelU.map((u) => -s.L / 2 + u * s.L)
    bodies[k] = { ...buildBody(s, wheelZs, s.wheelR + 0.07), wheelZs }
  }
  // tyre: lathe profile with rounded shoulders and a bulging sidewall (axis = X)
  const prof = [
    [0.64, -0.1],
    [0.86, -0.112],
    [0.96, -0.1],
    [1.0, -0.065],
    [1.0, 0.065],
    [0.96, 0.1],
    [0.86, 0.112],
    [0.64, 0.1],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const tyre = new THREE.LatheGeometry(prof, 28)
  tyre.rotateZ(Math.PI / 2)
  // rim: barrel + five spokes + hub, merged (outer face toward +X)
  const barrel = new THREE.CylinderGeometry(0.66, 0.66, 0.19, 24, 1, true)
  barrel.rotateZ(Math.PI / 2)
  const hub = new THREE.CylinderGeometry(0.17, 0.2, 0.06, 16)
  hub.rotateZ(Math.PI / 2)
  hub.translate(0.085, 0, 0)
  const lip = new THREE.TorusGeometry(0.64, 0.025, 6, 28)
  lip.rotateY(Math.PI / 2)
  lip.translate(0.095, 0, 0)
  const spokes: THREE.BufferGeometry[] = []
  for (let k = 0; k < 5; k++) {
    const sp = new THREE.BoxGeometry(0.04, 0.5, 0.1)
    sp.translate(0.08, 0.36, 0)
    sp.rotateX((k / 5) * Math.PI * 2)
    spokes.push(sp)
  }
  const rim = mergeGeometries([barrel, hub, lip, ...spokes].map((g) => g.toNonIndexed()))!
  const rimInner = new THREE.CircleGeometry(0.64, 24)
  rimInner.rotateY(Math.PI / 2)
  rimInner.translate(-0.02, 0, 0)
  const box = new THREE.BoxGeometry(1, 1, 1)
  const plane = new THREE.PlaneGeometry(1, 1)
  plane.rotateX(-Math.PI / 2)
  const trailer = new RoundedBoxGeometry(2.5, 2.75, 13.2, 3, 0.08)
  const chassis = new THREE.BoxGeometry(1.1, 0.35, 1)

  const mats = {
    glass: new THREE.MeshPhysicalMaterial({ color: '#06080b', roughness: 0.04, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4 }),
    under: new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.85 }),
    trim: new THREE.MeshStandardMaterial({ color: '#121316', roughness: 0.45, metalness: 0.3 }),
    tyre: new THREE.MeshStandardMaterial({ color: '#111113', roughness: 0.88 }),
    rim: new THREE.MeshStandardMaterial({ color: '#9a9ea6', metalness: 0.92, roughness: 0.28 }),
    rimDark: new THREE.MeshStandardMaterial({ color: '#08080a', roughness: 0.7 }),
    head: new THREE.MeshBasicMaterial({ color: new THREE.Color('#eef3ff').multiplyScalar(2.2), toneMapped: false }),
    lens: new THREE.MeshPhysicalMaterial({ color: '#0d0f14', roughness: 0.05, metalness: 0.6, clearcoat: 1 }),
    marker: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8a1a').multiplyScalar(1.2), toneMapped: false }),
    plate: new THREE.MeshStandardMaterial({ color: '#d9dbe0', roughness: 0.5, emissive: '#c8ccd6', emissiveIntensity: 0.18 }),
    shadow: new THREE.MeshBasicMaterial({ map: createRadialTexture('rgba(0,0,0,0.9)'), transparent: true, depthWrite: false, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -2 }),
    trailerSide: new THREE.MeshStandardMaterial({ color: '#c9ccd1', roughness: 0.55, metalness: 0.25 }),
  }
  const tex = {
    tail: createRadialTexture('rgba(255,30,30,0.9)'),
    head: createRadialTexture('rgba(235,242,255,1)'),
    amber: createRadialTexture('rgba(255,150,30,1)'),
  }
  return { bodies, tyre, rim, rimInner, box, plane, trailer, chassis, mats, tex }
}

export const TAIL_BASE = new THREE.Color('#ff0606')
export const AMBER = new THREE.Color('#ff8a12')

export interface VehicleVisual {
  group: THREE.Group
  paint: THREE.MeshPhysicalMaterial
  tail: THREE.MeshBasicMaterial
  tailGlow: THREE.SpriteMaterial
  chmsl: THREE.MeshBasicMaterial | null
  ind: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial]
  indGlow: [THREE.SpriteMaterial, THREE.SpriteMaterial]
  wheels: THREE.Object3D[]
  wheelR: number
  length: number
  width: number
}

function sprite(map: THREE.Texture, opacity: number) {
  return new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity, toneMapped: false })
}

/** [sx, sy, sz, x, y, z, rotY?] */
type BoxDef = [number, number, number, number, number, number, number?]

/**
 * Build one vehicle. Local frame: front toward −Z, origin at the centre of the
 * footprint on the road surface. Small parts sharing a material are merged
 * into one mesh to keep draw calls low.
 */
export function makeVehicleVisual(kind: VehicleKind, color: string): VehicleVisual {
  const S = (shared ??= buildShared())
  const g = new THREE.Group()
  const paint = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.6,
    roughness: 0.32,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
  })
  const tail = new THREE.MeshBasicMaterial({ color: TAIL_BASE.clone().multiplyScalar(0.6), toneMapped: false })
  const tailGlow = sprite(S.tex.tail, 0.45)
  const ind: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial] = [
    new THREE.MeshBasicMaterial({ color: AMBER.clone().multiplyScalar(0.08), toneMapped: false }),
    new THREE.MeshBasicMaterial({ color: AMBER.clone().multiplyScalar(0.08), toneMapped: false }),
  ]
  const indGlow: [THREE.SpriteMaterial, THREE.SpriteMaterial] = [sprite(S.tex.amber, 0), sprite(S.tex.amber, 0)]
  let chmsl: THREE.MeshBasicMaterial | null = null
  const wheels: THREE.Object3D[] = []

  const merged = (mat: THREE.Material, defs: BoxDef[], geo: THREE.BufferGeometry = S.box) => {
    if (!defs.length) return
    const parts = defs.map(([sx, sy, sz, x, y, z, ry]) => {
      const b = geo.clone()
      b.scale(sx, sy, sz)
      if (ry) b.rotateY(ry)
      b.translate(x, y, z)
      return b.index ? b.toNonIndexed() : b
    })
    const m = new THREE.Mesh(mergeGeometries(parts)!, mat)
    g.add(m)
    return m
  }
  const addWheel = (x: number, z: number, r: number) => {
    const w = new THREE.Group()
    const t = new THREE.Mesh(S.tyre, S.mats.tyre)
    t.castShadow = true
    const rm = new THREE.Mesh(S.rim, S.mats.rim)
    const inner = new THREE.Mesh(S.rimInner, S.mats.rimDark)
    w.add(t, rm, inner)
    // outer face toward the outside of the car
    w.scale.set(x < 0 ? -1 : 1, r, r)
    w.position.set(x, r, z)
    g.add(w)
    wheels.push(w)
  }
  const glow = (mat: THREE.SpriteMaterial, x: number, y: number, z: number, sc: number) => {
    const sp = new THREE.Sprite(mat)
    sp.position.set(x, y, z)
    sp.scale.setScalar(sc)
    g.add(sp)
  }

  let length: number
  let width: number
  let wheelR: number
  if (kind !== 'truck') {
    const s = SPECS[kind]
    const body = S.bodies[kind]
    const mesh = new THREE.Mesh(body.geo, [paint, S.mats.glass, S.mats.under])
    mesh.castShadow = true
    g.add(mesh)
    length = s.L
    wheelR = s.wheelR
    const wHalf = body.half(0.5)
    width = wHalf * 2
    for (const z of body.wheelZs) for (const sx of [-1, 1]) addWheel(sx * (wHalf - 0.17), z, s.wheelR)

    const zF = -s.L / 2
    const zR = s.L / 2
    const hx = body.half(0.03) - 0.24
    const tx = body.half(0.985) - 0.2
    const tSide = body.half(0.965)
    // head lamps: dark lens housing + bright LED strip
    merged(S.mats.lens, [-1, 1].map((sx) => [0.46, 0.13, 0.16, sx * hx, s.headY + 0.02, zF + 0.08] as BoxDef))
    merged(S.mats.head, [-1, 1].map((sx) => [0.38, 0.035, 0.17, sx * hx, s.headY + 0.05, zF + 0.075] as BoxDef))
    for (const sx of [-1, 1]) glow(sprite(S.tex.head, 0.7), sx * hx, s.headY + 0.04, zF - 0.12, 1.2)
    // wrap-around tail lamps (rear face + a return onto the quarter panel)
    merged(
      tail,
      [-1, 1].flatMap((sx) => [
        [0.42, 0.09, 0.08, sx * tx, s.tailY, zR - 0.02] as BoxDef,
        [0.03, 0.07, 0.2, sx * (tSide * 0.9), s.tailY, zR - 0.16] as BoxDef,
      ]),
    )
    for (const sx of [-1, 1]) glow(tailGlow, sx * tx, s.tailY, zR + 0.1, 0.85)
    // indicators: rear (inner end of the tail lamp), front corner, mirror repeater
    const mirU = s.glass[0] + 0.035
    const mirZ = -s.L / 2 + mirU * s.L
    const mirY = Math.min(body.belt(mirU), body.top(mirU)) + 0.07
    const mirX = body.half(mirU) * 0.93 + 0.07
    for (const [i, sx] of [-1, 1].entries()) {
      merged(ind[i], [
        [0.14, 0.05, 0.08, sx * (tx - 0.25), s.tailY - 0.01, zR - 0.025],
        [0.12, 0.05, 0.12, sx * (hx + 0.22), s.headY - 0.04, zF + 0.1],
        [0.03, 0.025, 0.1, sx * (mirX + 0.07), mirY, mirZ + 0.02],
      ])
      glow(indGlow[i], sx * (tx - 0.25), s.tailY - 0.01, zR + 0.12, 0.7)
    }
    // door mirrors (paint caps) + dark arms
    merged(paint, [-1, 1].map((sx) => [0.17, 0.1, 0.11, sx * mirX, mirY, mirZ] as BoxDef), new RoundedBoxGeometry(1, 1, 1, 2, 0.25))
    merged(S.mats.trim, [-1, 1].map((sx) => [0.1, 0.03, 0.05, sx * (mirX - 0.09), mirY - 0.03, mirZ + 0.02] as BoxDef))
    // number plates (lit at the rear) + grille + rear diffuser strip
    const plateY = Math.max(body.bot(0.99) + 0.12, s.tailY - 0.27)
    merged(S.mats.plate, [
      [0.52, 0.12, 0.02, 0, plateY, zR + 0.014],
      [0.52, 0.12, 0.02, 0, body.bot(0.02) + 0.14, zF - 0.014],
    ])
    merged(S.mats.trim, [
      [0.9, 0.16, 0.06, 0, s.headY - 0.12, zF + 0.04],
      [width * 0.42, 0.05, 0.05, 0, body.bot(0.99) + 0.06, zR - 0.08],
      [0.08, 0.06, 0.1, width * 0.22, body.bot(0.99) + 0.04, zR - 0.1],
    ])
    if (s.chmslY > 0) {
      chmsl = new THREE.MeshBasicMaterial({ color: TAIL_BASE.clone().multiplyScalar(0.0), toneMapped: false })
      const zc = -s.L / 2 + s.glass[3] * s.L + 0.02
      merged(chmsl, [[0.42, 0.035, 0.05, 0, s.chmslY - 0.01, Math.min(zc, s.L / 2 - 0.05)]])
    }
    // shark-fin antenna
    if (kind !== 'van') merged(paint, [[0.06, 0.06, 0.16, 0, body.top(s.glass[2] - 0.03) + 0.02, -s.L / 2 + (s.glass[2] - 0.03) * s.L]])
  } else {
    // ---- articulated truck: cab-over tractor + box trailer ----
    const cabS = SPECS.cab
    const cab = S.bodies.cab
    const cabZ = -16.4 / 2 + cabS.L / 2
    const cabMesh = new THREE.Mesh(cab.geo, [paint, S.mats.glass, S.mats.under])
    cabMesh.position.z = cabZ
    cabMesh.castShadow = true
    g.add(cabMesh)
    length = 16.4
    width = 2.5
    wheelR = 0.5
    const ch = new THREE.Mesh(S.chassis, S.mats.under)
    ch.scale.set(1, 1, 15.6)
    ch.position.set(0, 0.72, 0.2)
    g.add(ch)
    const tr = new THREE.Mesh(S.trailer, S.mats.trailerSide)
    tr.position.set(0, 1.18 + 2.75 / 2, 16.4 / 2 - 13.2 / 2)
    tr.castShadow = true
    g.add(tr)
    for (const z of [cabZ - 0.15, cabZ + 2.6]) for (const sx of [-1, 1]) addWheel(sx * 1.02, z, 0.5)
    for (const z of [4.6, 5.95, 7.3]) for (const sx of [-1, 1]) addWheel(sx * 1.02, z, 0.47)
    // side skirts, mud flaps, mirrors, sun visor
    merged(S.mats.trim, [
      [0.04, 0.55, 6.4, -1.2, 0.85, 0.6],
      [0.04, 0.55, 6.4, 1.2, 0.85, 0.6],
      [2.3, 0.12, 0.1, 0, 0.55, 16.4 / 2 - 0.05],
      [0.06, 0.45, 0.3, -1.34, 2.2, -16.4 / 2 + 0.5],
      [0.06, 0.45, 0.3, 1.34, 2.2, -16.4 / 2 + 0.5],
      [2.3, 0.08, 0.35, 0, 3.05, -16.4 / 2 + 0.1],
    ])
    merged(
      S.mats.marker,
      Array.from({ length: 6 }, (_, k) => [-1, 1].map((sx) => [0.04, 0.05, 0.12, sx * 1.26, 1.28, -4.2 + k * 2.4] as BoxDef)).flat(),
    )
    merged(S.mats.head, [-1, 1].map((sx) => [0.32, 0.12, 0.12, sx * 0.85, cabS.headY, -16.4 / 2 + 0.02] as BoxDef))
    for (const sx of [-1, 1]) glow(sprite(S.tex.head, 0.8), sx * 0.85, cabS.headY, -16.4 / 2 - 0.15, 1.6)
    merged(tail, [-1, 1].map((sx) => [0.38, 0.12, 0.1, sx * 0.95, 0.95, 16.4 / 2 + 0.02] as BoxDef))
    for (const sx of [-1, 1]) glow(tailGlow, sx * 0.95, 0.95, 16.4 / 2 + 0.14, 1.0)
    merged(S.mats.plate, [[0.52, 0.12, 0.02, 0, 0.75, 16.4 / 2 + 0.03]])
    for (const [i, sx] of [-1, 1].entries()) {
      merged(ind[i], [
        [0.16, 0.12, 0.1, sx * 0.62, 0.95, 16.4 / 2 + 0.02],
        [0.14, 0.08, 0.1, sx * 1.1, cabS.headY, -16.4 / 2 + 0.04],
      ])
      glow(indGlow[i], sx * 0.62, 0.95, 16.4 / 2 + 0.14, 0.8)
    }
  }

  // blob contact shadow
  const sh = new THREE.Mesh(S.plane, S.mats.shadow)
  sh.scale.set(width * 1.35, 1, length * 1.12)
  sh.position.y = 0.015
  sh.renderOrder = -1
  g.add(sh)

  return { group: g, paint, tail, tailGlow, chmsl, ind, indGlow, wheels, wheelR, length, width }
}

/** Update a vehicle's lamps: brake 0..1, indicator side -1/0/1, blink phase on/off. */
export function setVehicleLamps(v: VehicleVisual, brake: number, indicator: number, blinkOn: boolean) {
  v.tail.color.copy(TAIL_BASE).multiplyScalar(0.5 + brake * 0.95)
  v.tailGlow.opacity = 0.4 + brake * 0.55
  if (v.chmsl) v.chmsl.color.copy(TAIL_BASE).multiplyScalar(brake * 1.3)
  for (let i = 0; i < 2; i++) {
    const on = blinkOn && indicator === (i === 0 ? -1 : 1)
    v.ind[i].color.copy(AMBER).multiplyScalar(on ? 2.6 : 0.08)
    v.indGlow[i].opacity = on ? 0.95 : 0
  }
}

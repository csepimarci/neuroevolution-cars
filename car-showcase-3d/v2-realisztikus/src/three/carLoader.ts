import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

/**
 * One GLTF loader for every car model: Draco (decoder served locally from
 * /draco), meshopt and plain glTF/GLB all work. Results are cached per URL.
 */
let loader: GLTFLoader | null = null
function getLoader() {
  if (!loader) {
    const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`)
    loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder)
  }
  return loader
}

const cache = new Map<string, Promise<THREE.Group | null>>()

/** Load a car model. Resolves to null if the file is missing or unreadable. */
export function loadCarModel(path: string) {
  const url = `${import.meta.env.BASE_URL}${path}`
  let p = cache.get(url)
  if (!p) {
    p = getLoader()
      .loadAsync(url)
      .then((g) => g.scene as THREE.Group)
      .catch((e) => {
        console.warn(`[car model] ${path} not loaded`, e)
        return null
      })
    cache.set(url, p)
  }
  return p
}

/**
 * Orient (longest horizontal axis along Z, plus an optional extra yaw), scale
 * to the real length, centre on X/Z and put the tyres on the ground.
 * Returns a wrapper group whose origin is the middle of the car at road level.
 */
export function fitCar(root: THREE.Object3D, length: number, rotateYDeg = 0, centreZ = 0) {
  const wrap = new THREE.Group()
  wrap.add(root)
  root.updateMatrixWorld(true)
  let box = new THREE.Box3().setFromObject(root)
  const size = box.getSize(new THREE.Vector3())
  root.rotation.y += (size.x > size.z ? Math.PI / 2 : 0) + THREE.MathUtils.degToRad(rotateYDeg)
  root.updateMatrixWorld(true)
  box = new THREE.Box3().setFromObject(root)
  box.getSize(size)
  root.scale.multiplyScalar(length / Math.max(size.z, 1e-3))
  root.updateMatrixWorld(true)
  box = new THREE.Box3().setFromObject(root)
  const c = box.getCenter(new THREE.Vector3())
  root.position.x -= c.x
  root.position.z -= c.z + centreZ
  root.position.y -= box.min.y
  wrap.updateMatrixWorld(true)
  return wrap
}

const WHEEL_RE = /wheel|tire|tyre|rim(?!b)|felge/i
const NOT_WHEEL_RE = /steer|caliper|arch|well|liner|interior|cockpit|spare/i

/** names of the object and a few ancestors, for matching parts by name */
function chainName(o: THREE.Object3D, stop: THREE.Object3D) {
  let n = ''
  let p: THREE.Object3D | null = o
  for (let i = 0; i < 4 && p && p !== stop; i++, p = p.parent) n += ` ${p.name}`
  return n
}

/**
 * Re-parent the wheel meshes onto four spin pivots placed at the wheel centres
 * (clustered by corner). Meshes that span both sides or both axles (one mesh
 * for all four tyres) are left alone.
 */
export function rigWheels(wrap: THREE.Group, width: number, length: number) {
  wrap.updateMatrixWorld(true)
  const corners = new Map<string, { meshes: THREE.Mesh[]; box: THREE.Box3 }>()
  const meshes: THREE.Mesh[] = []
  wrap.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return
    const n = chainName(m, wrap)
    if (WHEEL_RE.test(n) && !NOT_WHEEL_RE.test(n)) meshes.push(m)
  })
  const b = new THREE.Box3()
  const c = new THREE.Vector3()
  const s = new THREE.Vector3()
  for (const m of meshes) {
    b.setFromObject(m)
    b.getCenter(c)
    b.getSize(s)
    if (s.x > width * 0.45 || s.z > length * 0.35 || c.y > 0.9) continue
    const key = `${c.x > 0 ? 'R' : 'L'}${c.z < 0 ? 'F' : 'B'}`
    const e = corners.get(key) ?? { meshes: [], box: new THREE.Box3() }
    e.meshes.push(m)
    e.box.union(b)
    corners.set(key, e)
  }
  const pivots: THREE.Object3D[] = []
  for (const [key, e] of corners) {
    const pivot = new THREE.Group()
    pivot.name = `wheel_pivot_${key}`
    const ctr = e.box.getCenter(new THREE.Vector3())
    const sz = e.box.getSize(new THREE.Vector3())
    // the hub sits at the centre of the round part: use the vertical extent
    ctr.y = e.box.min.y + sz.y / 2
    pivot.position.copy(wrap.worldToLocal(ctr.clone()))
    wrap.add(pivot)
    pivot.updateMatrixWorld(true)
    for (const m of e.meshes) pivot.attach(m)
    pivot.userData.front = key.endsWith('F')
    pivots.push(pivot)
  }
  return pivots
}

export interface LampSet {
  head: THREE.MeshStandardMaterial[]
  tail: THREE.MeshStandardMaterial[]
  indL: THREE.MeshStandardMaterial[]
  indR: THREE.MeshStandardMaterial[]
}

export interface LampRules {
  head: RegExp
  tail: RegExp
  ind: RegExp
}

export const DEFAULT_LAMPS: LampRules = {
  head: /head|day|drl|light_glass|lightglassnormal_clear|\bled\b/i,
  tail: /tail|brake|red_glass|lightglassnormal_red|rear_?light|stop/i,
  ind: /indicator|turn|orange|blinker/i,
}

/**
 * Find lamp materials by name and make them drivable: each lamp mesh gets its
 * own material copy (indicators split per side so they can blink separately).
 */
export function rigLamps(wrap: THREE.Group, rules: LampRules = DEFAULT_LAMPS): LampSet {
  const set: LampSet = { head: [], tail: [], indL: [], indR: [] }
  const cloned = new Map<string, THREE.MeshStandardMaterial>()
  const c = new THREE.Vector3()
  wrap.updateMatrixWorld(true)
  wrap.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    const out = mats.map((mat) => {
      const std = mat as THREE.MeshStandardMaterial
      if (!std.isMeshStandardMaterial) return mat
      const name = `${mat.name} ${m.name}`
      let role: keyof LampSet | null = null
      if (rules.ind.test(name)) {
        new THREE.Box3().setFromObject(m).getCenter(c)
        role = /left/i.test(name) ? 'indL' : /right/i.test(name) ? 'indR' : c.x < 0 ? 'indL' : 'indR'
      } else if (rules.tail.test(name)) role = 'tail'
      else if (rules.head.test(name)) role = 'head'
      if (!role) return mat
      const key = `${mat.uuid}:${role}`
      let copy = cloned.get(key)
      if (!copy) {
        copy = std.clone()
        copy.userData.role = role
        if (role === 'tail') copy.emissive = new THREE.Color('#ff1208')
        else if (role === 'head') copy.emissive = new THREE.Color('#e9f0ff')
        else copy.emissive = new THREE.Color('#ff7a0a')
        cloned.set(key, copy)
        set[role].push(copy)
      }
      return copy
    })
    m.material = Array.isArray(m.material) ? out : out[0]
  })
  return set
}

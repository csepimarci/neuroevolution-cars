import { useFrame } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { loadCarModel, rigLamps, type LampSet } from '../../three/carLoader'
import { HERO_MAP } from '../../data/cars'
import { CAR } from '../../three/carDims'
import { carFx, getCarMaterials, lampFx } from '../../three/materials'

/**
 * Optional photoreal body: drop a licensed GT-R model at
 *   public/models/gtr.glb          (uncompressed glTF binary)
 * and, if needed, public/models/gtr.json  { "rotateY": 90, "flip": false, "scale": 1, "y": 0 }
 *
 * The model is auto-aligned (longest horizontal axis → length, centred,
 * wheels on the ground) and scaled to the real 4.71 m length. The procedural
 * exterior is hidden; the procedural wheels, engine, cabin, chassis and fuel
 * cell keep working, so every inspection mode still functions. If no file is
 * present nothing is fetched beyond one small request and the procedural car stays.
 */
interface SlotConfig {
  rotateY?: number
  flip?: boolean
  scale?: number
  y?: number
}

const WHEEL_RE = /wheel|tire|tyre|rim|caliper|brake_disc|rotor|_disk_/i
const HOOD_RE = /hood|bonnet/i

function fitModel(root: THREE.Object3D, cfg: SlotConfig) {
  const wrap = new THREE.Group()
  wrap.add(root)
  root.updateMatrixWorld(true)
  let box = new THREE.Box3().setFromObject(root)
  const size = box.getSize(new THREE.Vector3())
  // auto-align the long axis, then the per-model yaw from the car registry (the GT-R file faces +Z)
  let rot =
    cfg.rotateY !== undefined
      ? THREE.MathUtils.degToRad(cfg.rotateY)
      : (size.x > size.z ? Math.PI / 2 : 0) + THREE.MathUtils.degToRad(HERO_MAP.gtr.rotateY)
  if (cfg.flip) rot += Math.PI
  root.rotation.y += rot
  root.updateMatrixWorld(true)
  box = new THREE.Box3().setFromObject(root)
  box.getSize(size)
  const s = (CAR.length / Math.max(size.z, 1e-3)) * (cfg.scale ?? 1)
  root.scale.multiplyScalar(s)
  root.updateMatrixWorld(true)
  box = new THREE.Box3().setFromObject(root)
  const c = box.getCenter(new THREE.Vector3())
  root.position.x -= c.x
  root.position.z -= c.z + (CAR.zFront + CAR.zRear) / 2 // align to the wheelbase centre
  root.position.y -= box.min.y - (cfg.y ?? 0)
  return wrap
}

export function GLBSlot() {
  const holder = useRef<THREE.Group>(null)
  const [model, setModel] = useState<THREE.Group | null>(null)
  const parts = useRef<{ hood: THREE.Object3D | null; mats: THREE.Material[]; lamps: LampSet | null }>({ hood: null, mats: [], lamps: null })

  useEffect(() => {
    let cancelled = false
    const base = import.meta.env.BASE_URL
    ;(async () => {
      try {
        const head = await fetch(`${base}models/gtr.glb`, { method: 'HEAD' })
        // dev servers answer unknown paths with index.html – only accept a real model file
        if (!head.ok || (head.headers.get('content-type') ?? '').includes('text/html')) return
        const cfg: SlotConfig = await fetch(`${base}models/gtr.json`)
          .then((r) => (r.ok ? r.json() : {}))
          .catch(() => ({}))
        const scene = await loadCarModel('models/gtr.glb')
        if (cancelled || !scene) return
        const gltf = { scene }
        const mats = new Set<THREE.Material>()
        let hood: THREE.Object3D | null = null
        gltf.scene.traverse((o) => {
          if (WHEEL_RE.test(o.name)) o.visible = false // the procedural wheels spin & steer
          if (!hood && HOOD_RE.test(o.name)) hood = o
          const mesh = o as THREE.Mesh
          if (mesh.isMesh) {
            mesh.castShadow = true
            ;(Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => mats.add(m))
          }
        })
        const fitted = fitModel(gltf.scene, typeof cfg === 'object' && cfg ? cfg : {})
        const lamps = rigLamps(fitted)
        mats.clear()
        fitted.traverse((o) => {
          const mm = o as THREE.Mesh
          if (mm.isMesh) (Array.isArray(mm.material) ? mm.material : [mm.material]).forEach((x) => mats.add(x))
        })
        parts.current = { hood, mats: [...mats], lamps }
        setModel(fitted)
      } catch {
        /* no model – keep the procedural body */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // hide the procedural exterior once a real body is present
  useEffect(() => {
    if (!model || !holder.current?.parent) return
    const m = getCarMaterials()
    const exterior = new Set<THREE.Material>([m.body, m.hood, m.quarter, m.frame, m.glass])
    const hidden: THREE.Object3D[] = []
    holder.current.parent.traverse((o) => {
      const mesh = o as THREE.Mesh
      const keep = mesh.isMesh && [m.indicatorL, m.indicatorR].includes(mesh.material as THREE.MeshBasicMaterial)
      if (o.name === 'aero_lights') {
        o.traverse((c) => {
          const cm = c as THREE.Mesh
          if (cm.isMesh && ![m.indicatorL, m.indicatorR].includes(cm.material as THREE.MeshBasicMaterial) && cm.visible) {
            hidden.push(cm)
            cm.visible = false
          }
        })
        return
      }
      if (!keep && mesh.isMesh && exterior.has(mesh.material as THREE.Material)) {
        if (o.visible) hidden.push(o)
        o.visible = false
      }
    })
    return () => hidden.forEach((o) => (o.visible = true))
  }, [model])

  useFrame(() => {
    if (!model) return
    const { hood, mats, lamps } = parts.current
    if (lamps) {
      for (const mat of lamps.head) mat.emissiveIntensity = 2.4 + carFx.lightsBoost * 2 + lampFx.highBeam * 7
      for (const mat of lamps.tail) mat.emissiveIntensity = 1 + carFx.lightsBoost * 0.8 + lampFx.brake * 4.5
    }
    if (hood) {
      hood.rotation.x = -carFx.hoodOpen * 0.9
    }
    const o = 1 - Math.max(carFx.xray * 0.92, carFx.glassClear * 0.6)
    for (const mat of mats) {
      mat.transparent = o < 0.999
      mat.opacity = o
      mat.depthWrite = o > 0.6
    }
  })

  return <group ref={holder}>{model && <primitive object={model} />}</group>
}

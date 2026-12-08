import type { ThreeEvent } from '@react-three/fiber'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { HeroCar, HeroId } from '../data/cars'
import { HERO_CARS } from '../data/cars'
import { heroKin, sim, useShowcase } from '../store'
import { fitCar, loadCarModel, rigLamps, rigWheels, type LampSet } from '../three/carLoader'
import { sceneRefs } from '../three/refs'

interface Rig {
  wheels: THREE.Object3D[]
  wheelR: number
  lamps: LampSet | null
}

function HeroCarBody({ car }: { car: HeroCar }) {
  const group = useRef<THREE.Group>(null)
  const sprung = useRef<THREE.Group>(null)
  const [model, setModel] = useState<THREE.Group | null>(null)
  const rig = useRef<Rig>({ wheels: [], wheelR: car.wheelR, lamps: null })
  const k = heroKin[car.id]
  const phase = useMemo(() => Math.random() * 10, [])

  useEffect(() => {
    if (group.current) sceneRefs.heroes[car.id] = group.current
    return () => {
      delete sceneRefs.heroes[car.id]
    }
  }, [car.id])

  useEffect(() => {
    let cancelled = false
    void loadCarModel(car.model).then((scene) => {
      if (cancelled) return
      if (!scene) return
      const wrap = fitCar(scene, car.length, car.rotateY)
      const size = new THREE.Box3().setFromObject(wrap).getSize(new THREE.Vector3())
      const wheels = rigWheels(wrap, size.x, size.z)
      const lamps = rigLamps(wrap)
      wrap.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) {
          m.castShadow = true
          m.frustumCulled = true
        }
      })
      rig.current = { wheels, wheelR: car.wheelR, lamps }
      setModel(wrap)
      if (import.meta.env.DEV) Object.assign(window, { [`__hero_${car.id}`]: { wrap, wheels, lamps } })
    })
    return () => {
      cancelled = true
    }
  }, [car])

  useFrame((_, rawDt) => {
    const g = group.current
    if (!g) return
    const dt = Math.min(rawDt, 0.05)
    const sdt = dt * sim.timeScale
    const t = sim.time + phase
    const weave = 0.07 * Math.sin(t * 0.25) + 0.025 * Math.sin(t * 0.67 + 1.1)
    g.position.set(k.x + weave, 0, k.z)
    g.rotation.y = -Math.atan2(k.vx, Math.max(k.v, 5)) * 1.6
    if (sprung.current) {
      sprung.current.position.y = 0.005 * Math.sin(t * 12.7) + 0.003 * Math.sin(t * 7.3 + 0.4)
      sprung.current.rotation.x = THREE.MathUtils.clamp(k.a * 0.005, -0.018, 0.012)
      sprung.current.rotation.z = THREE.MathUtils.clamp(k.ax * 0.014, -0.03, 0.03)
    }
    const r = rig.current
    const spin = (k.v * sdt) / r.wheelR
    for (const w of r.wheels) w.rotation.x -= spin
    if (r.lamps) {
      for (const m of r.lamps.head) m.emissiveIntensity = 2.2
      for (const m of r.lamps.tail) m.emissiveIntensity = 0.9 + k.brake * 4.5
      for (const m of r.lamps.indL) m.emissiveIntensity = k.ind === -1 ? 4 : 0
      for (const m of r.lamps.indR) m.emissiveIntensity = k.ind === 1 ? 4 : 0
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    useShowcase.getState().setActive(car.id)
  }

  return (
    <group ref={group} name={`hero_${car.id}`}>
      <group ref={sprung}>{model && <primitive object={model} onClick={onClick} />}</group>
    </group>
  )
}

/** Every hero except the GT-R (which has its own inspectable model). */
export function HeroCars() {
  const cars = useMemo(() => HERO_CARS.filter((c) => c.id !== ('gtr' as HeroId)), [])
  return (
    <>
      {cars.map((c) => (
        <HeroCarBody key={c.id} car={c} />
      ))}
    </>
  )
}

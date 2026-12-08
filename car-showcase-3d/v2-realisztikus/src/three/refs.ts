import type * as THREE from 'three'
import type { SubsystemId } from '../data/carSpecs'
import type { HeroId } from '../data/cars'

/** Imperative handles shared between scene modules (never trigger React renders). */
export const sceneRefs = {
  /** root group of the car the camera follows (kept in sync with the active hero) */
  car: null as THREE.Group | null,
  heroes: {} as Partial<Record<HeroId, THREE.Group>>,
  zones: {} as Partial<Record<SubsystemId, THREE.Object3D[]>>,
  pointer: { x: 0, y: 0 },
}

export function registerZone(id: SubsystemId, obj: THREE.Object3D | null) {
  if (!obj) return
  const list = (sceneRefs.zones[id] ??= [])
  if (!list.includes(obj)) list.push(obj)
}

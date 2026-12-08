import type * as THREE from 'three'
import type { SubsystemId } from '../data/carSpecs'

/** Imperative handles shared between scene modules (never trigger React renders). */
export const sceneRefs = {
  car: null as THREE.Group | null,
  zones: {} as Partial<Record<SubsystemId, THREE.Object3D[]>>,
  pointer: { x: 0, y: 0 },
}

export function registerZone(id: SubsystemId, obj: THREE.Object3D | null) {
  if (!obj) return
  const list = (sceneRefs.zones[id] ??= [])
  if (!list.includes(obj)) list.push(obj)
}

import type { ThreeElements } from '@react-three/fiber'
import type * as THREE from 'three'
import type { SubsystemId } from '../../data/carSpecs'
import { getCarMaterials } from '../../three/materials'

type GroupProps = ThreeElements['group']

interface Props extends Omit<GroupProps, 'children'> {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  zone?: SubsystemId
  renderOrder?: number
}

/** A mesh plus an additive fresnel overlay that lights up when its zone is hovered. */
export function GlowMesh({ geometry, material, zone, renderOrder, ...rest }: Props) {
  const m = getCarMaterials()
  return (
    <group {...rest}>
      <mesh geometry={geometry} material={material} renderOrder={renderOrder} />
      {zone && <mesh geometry={geometry} material={m.rims[zone]} renderOrder={20} raycast={() => null} />}
    </group>
  )
}

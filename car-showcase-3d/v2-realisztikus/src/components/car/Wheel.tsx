import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { heroKin, sim } from '../../store'
import { CAR } from '../../three/carDims'
import { getCarMaterials } from '../../three/materials'
import { GlowMesh } from './GlowMesh'

let geos: ReturnType<typeof buildWheelGeometries> | null = null

function buildWheelGeometries() {
  const R = CAR.wheelR
  const W = CAR.tyreW
  // tyre: lathe a rounded section around the axle
  const prof: THREE.Vector2[] = []
  const bead = 0.245
  const steps = 10
  prof.push(new THREE.Vector2(bead, -W / 2 + 0.01))
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (i / steps) * (Math.PI / 2)
    prof.push(new THREE.Vector2(R - 0.045 + 0.045 * -Math.cos(a - Math.PI), -W / 2 + 0.045 + 0.045 * Math.sin(a)))
  }
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2)
    prof.push(new THREE.Vector2(R - 0.045 + 0.045 * Math.cos(a), W / 2 - 0.045 + 0.045 * Math.sin(a)))
  }
  prof.push(new THREE.Vector2(bead, W / 2 - 0.01))
  const tyre = new THREE.LatheGeometry(prof, 64)
  tyre.rotateZ(Math.PI / 2)

  const barrel = new THREE.CylinderGeometry(0.238, 0.238, W - 0.03, 48, 1, true)
  barrel.rotateZ(Math.PI / 2)
  const lip = new THREE.TorusGeometry(0.236, 0.009, 8, 64)
  lip.rotateY(Math.PI / 2)
  const spoke = new THREE.BoxGeometry(0.03, 0.2, 0.026)
  const hub = new THREE.CylinderGeometry(0.065, 0.07, 0.05, 24)
  hub.rotateZ(Math.PI / 2)
  const cap = new THREE.CylinderGeometry(0.032, 0.032, 0.012, 20)
  cap.rotateZ(Math.PI / 2)
  const lug = new THREE.CylinderGeometry(0.011, 0.011, 0.03, 8)
  lug.rotateZ(Math.PI / 2)
  const rotor = new THREE.CylinderGeometry(0.195, 0.195, 0.032, 56)
  rotor.rotateZ(Math.PI / 2)
  const rotorHat = new THREE.CylinderGeometry(0.1, 0.1, 0.05, 32)
  rotorHat.rotateZ(Math.PI / 2)

  // monoblock caliper – annular sector extruded along the axle
  const s = new THREE.Shape()
  const r0 = 0.145
  const r1 = 0.222
  const a0 = THREE.MathUtils.degToRad(98)
  const a1 = THREE.MathUtils.degToRad(172)
  s.absarc(0, 0, r1, a0, a1, false)
  s.absarc(0, 0, r0, a1, a0, true)
  const caliper = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 24 })
  caliper.translate(0, 0, -0.045)
  caliper.rotateY(Math.PI / 2)

  const liner = new THREE.CylinderGeometry(CAR.archR + 0.01, CAR.archR + 0.01, 0.36, 32, 1, true, 0, Math.PI)
  liner.rotateZ(Math.PI / 2)
  return { tyre, barrel, lip, spoke, hub, cap, lug, rotor, rotorHat, caliper, liner }
}

export function wheelGeometries() {
  return (geos ??= buildWheelGeometries())
}

interface WheelProps {
  side: -1 | 1
  z: number
}

/** Forged multi-spoke wheel, carbon-ceramic rotor and fixed monoblock caliper. */
export function Wheel({ side, z }: WheelProps) {
  const g = wheelGeometries()
  const m = getCarMaterials()
  const spin = useRef<THREE.Group>(null)
  const angle = useRef(Math.random() * 6)

  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05)
    angle.current += ((heroKin.gtr.v * sim.timeScale) / CAR.wheelR) * d
    if (spin.current) spin.current.rotation.x = -angle.current
  })

  const spokes = []
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + (i % 2 === 0 ? 0.09 : -0.09)
    spokes.push(
      <mesh
        key={i}
        geometry={g.spoke}
        material={m.rim}
        position={[-0.105 + 0.012, Math.sin(a) * 0.14, Math.cos(a) * 0.14]}
        rotation={[-a + Math.PI / 2, 0, 0]}
      />,
    )
  }
  const lugs = []
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    lugs.push(<mesh key={i} geometry={g.lug} material={m.alloy} position={[-0.115, Math.sin(a) * 0.045, Math.cos(a) * 0.045]} />)
  }

  return (
    <group position={[side * CAR.trackX, CAR.wheelR, z]}>
      {/* wheel-arch liner (static) */}
      <mesh geometry={g.liner} material={m.bayLiner} position={[side * 0.02, 0, 0]} />
      <group scale={[side === 1 ? -1 : 1, 1, 1]}>
        <group ref={spin}>
          <GlowMesh geometry={g.tyre} material={m.rubber} zone="wheels" />
          <mesh geometry={g.barrel} material={m.rim} />
          <mesh geometry={g.lip} material={m.rimLip} position={[-0.118, 0, 0]} />
          {spokes}
          <mesh geometry={g.hub} material={m.rim} position={[-0.095, 0, 0]} />
          <mesh geometry={g.cap} material={m.rimLip} position={[-0.122, 0, 0]} />
          {lugs}
          <mesh geometry={g.rotor} material={[m.trim, m.rotor, m.rotor]} position={[0.01, 0, 0]} />
          <mesh geometry={g.rotorHat} material={m.engineMetal} position={[-0.02, 0, 0]} />
        </group>
        {/* caliper stays fixed at the trailing upper edge */}
        <GlowMesh geometry={g.caliper} material={m.caliper} zone="wheels" position={[0.01, 0, 0]} rotation={[0, 0, 0]} />
      </group>
    </group>
  )
}

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { sim } from '../../store'
import { CAR } from '../../three/carDims'
import { carFx, getCarMaterials } from '../../three/materials'
import { GlowMesh } from './GlowMesh'

function tube(points: [number, number, number][], radius: number, segments = 64) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  return new THREE.TubeGeometry(curve, segments, radius, 12, false)
}

function rod(a: [number, number, number], b: [number, number, number], r: number) {
  const va = new THREE.Vector3(...a)
  const vb = new THREE.Vector3(...b)
  const len = va.distanceTo(vb)
  const g = new THREE.CylinderGeometry(r, r, len, 12)
  const mid = va.clone().add(vb).multiplyScalar(0.5)
  const dir = vb.clone().sub(va).normalize()
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
  g.applyQuaternion(q)
  g.translate(mid.x, mid.y, mid.z)
  return g
}

/**
 * Structural frame + ATTESA E-TS driveline + fuel cell + titanium exhaust.
 * Mostly hidden under the body; revealed by the X-ray and rear-quarter modes.
 */
export function Drivetrain() {
  const m = getCarMaterials()
  const slosh = useRef<THREE.Mesh>(null)
  const g = useMemo(() => {
    const zF = CAR.zFront
    const zR = CAR.zRear
    const frame = [
      rod([-0.58, 0.24, -2.05], [-0.58, 0.24, 2.1], 0.035),
      rod([0.58, 0.24, -2.05], [0.58, 0.24, 2.1], 0.035),
      ...[-1.9, -0.95, -0.2, 0.55, 1.05, 1.95].map((z) => rod([-0.58, 0.24, z], [0.58, 0.24, z], 0.025)),
      // A/B pillar safety cell hoops
      tube([[-0.74, 0.3, -0.62], [-0.66, 0.9, -0.55], [-0.46, 1.2, -0.02], [0.46, 1.2, -0.02], [0.66, 0.9, -0.55], [0.74, 0.3, -0.62]], 0.02),
      tube([[-0.76, 0.3, 0.62], [-0.66, 1.0, 0.64], [-0.44, 1.27, 0.62], [0.44, 1.27, 0.62], [0.66, 1.0, 0.64], [0.76, 0.3, 0.62]], 0.02),
      // front & rear subframes
      rod([-0.62, 0.32, zF - 0.25], [0.62, 0.32, zF - 0.25], 0.03),
      rod([-0.62, 0.32, zF + 0.25], [0.62, 0.32, zF + 0.25], 0.03),
      rod([-0.62, 0.32, zR - 0.25], [0.62, 0.32, zR - 0.25], 0.03),
      rod([-0.62, 0.32, zR + 0.25], [0.62, 0.32, zR + 0.25], 0.03),
    ]
    // suspension wishbones
    const arms: THREE.BufferGeometry[] = []
    for (const z of [zF, zR]) {
      for (const s of [-1, 1]) {
        arms.push(rod([s * 0.55, 0.22, z - 0.18], [s * 0.72, 0.22, z], 0.018))
        arms.push(rod([s * 0.55, 0.22, z + 0.18], [s * 0.72, 0.22, z], 0.018))
        arms.push(rod([s * 0.6, 0.58, z - 0.12], [s * 0.7, 0.55, z], 0.015))
        arms.push(rod([s * 0.6, 0.58, z + 0.12], [s * 0.7, 0.55, z], 0.015))
      }
    }
    const springs: THREE.BufferGeometry[] = []
    for (const z of [zF, zR]) {
      for (const s of [-1, 1]) {
        const pts: THREE.Vector3[] = []
        for (let i = 0; i <= 120; i++) {
          const t = i / 120
          const a = t * Math.PI * 2 * 6
          pts.push(new THREE.Vector3(s * 0.62 + Math.cos(a) * 0.05, 0.3 + t * 0.42, z + Math.sin(a) * 0.05))
        }
        springs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.008, 6, false))
      }
    }
    // ATTESA E-TS: engine → rear transaxle → forward prop shaft back to the front diff
    const mainShaft = rod([0, 0.34, -0.9], [0, 0.34, 1.25], 0.035)
    const frontShaft = rod([0.14, 0.27, 1.25], [0.14, 0.27, zF + 0.1], 0.026)
    const transaxle = new RoundedBoxGeometry(0.5, 0.32, 0.55, 3, 0.04)
    const frontDiff = new RoundedBoxGeometry(0.26, 0.2, 0.22, 3, 0.03)
    const halfShafts = [
      rod([0.12, 0.33, zF], [-0.76, CAR.wheelR, zF], 0.02),
      rod([0.12, 0.33, zF], [0.76, CAR.wheelR, zF], 0.02),
      rod([0, 0.36, zR], [-0.76, CAR.wheelR, zR], 0.022),
      rod([0, 0.36, zR], [0.76, CAR.wheelR, zR], 0.022),
    ]
    const undertray = new THREE.PlaneGeometry(1.5, 1.8)
    undertray.rotateX(Math.PI / 2)

    // fuel system
    const cell = new RoundedBoxGeometry(1.1, 0.32, 0.5, 4, 0.06)
    const fuel = new THREE.BoxGeometry(1.04, 0.2, 0.44)
    const baffle = new THREE.BoxGeometry(0.006, 0.28, 0.44)
    const pump = new THREE.CylinderGeometry(0.045, 0.045, 0.12, 20)
    const pumpCap = new THREE.CylinderGeometry(0.05, 0.05, 0.02, 20)
    const fuelLines = [
      tube([[-0.12, 0.6, 0.92], [-0.12, 0.66, 0.5], [-0.08, 0.4, 0.1], [-0.08, 0.36, -0.9], [-0.2, 0.62, -1.3]], 0.012),
      tube([[0.12, 0.6, 0.92], [0.12, 0.66, 0.52], [0.08, 0.41, 0.1], [0.08, 0.37, -0.9], [0.2, 0.62, -1.3]], 0.012),
    ]
    const filler = tube([[-0.5, 0.5, 1.05], [-0.7, 0.68, 1.15], [-0.88, 0.8, 1.25]], 0.03)

    // titanium exhaust: twin downpipes → mid pipes → muffler → quad tips
    const exhaust = [-1, 1].map((s) =>
      tube(
        [
          [s * 0.42, 0.42, -1.6],
          [s * 0.32, 0.22, -1.2],
          [s * 0.3, 0.2, -0.4],
          [s * 0.34, 0.2, 0.6],
          [s * 0.42, 0.22, 1.6],
          [s * 0.48, 0.28, 1.95],
        ],
        0.038,
        96,
      ),
    )
    const muffler = new RoundedBoxGeometry(1.2, 0.2, 0.32, 4, 0.08)
    const tip = new THREE.CylinderGeometry(0.048, 0.044, 0.22, 28, 1, true)
    tip.rotateX(Math.PI / 2)
    const tipInner = new THREE.CircleGeometry(0.044, 24)
    return { frame, arms, springs, mainShaft, frontShaft, transaxle, frontDiff, halfShafts, undertray, cell, fuel, baffle, pump, pumpCap, fuelLines, filler, exhaust, muffler, tip, tipInner }
  }, [])

  useFrame(() => {
    if (slosh.current) {
      const t = sim.time
      slosh.current.rotation.z = Math.sin(t * 1.7) * 0.05 + Math.sin(t * 3.1) * 0.02
      slosh.current.rotation.x = Math.sin(t * 1.1) * 0.03
    }
    const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 240)
    m.chassis.emissiveIntensity = carFx.xray * 0.9 * pulse
    m.pump.emissiveIntensity = carFx.quarterOpen * 1.4 * pulse
  })

  return (
    <group name="chassis">
      {/* carbon-composite undertray */}
      <mesh geometry={g.undertray} material={m.carbonMatte} position={[0, 0.15, 0]} />
      {g.frame.map((geo, i) => (
        <GlowMesh key={`f${i}`} geometry={geo} material={m.chassis} zone="chassis" />
      ))}
      {g.arms.map((geo, i) => (
        <mesh key={`a${i}`} geometry={geo} material={m.chassis} />
      ))}
      {g.springs.map((geo, i) => (
        <mesh key={`s${i}`} geometry={geo} material={m.caliper} />
      ))}
      <GlowMesh geometry={g.mainShaft} material={m.carbonMatte} zone="chassis" />
      <mesh geometry={g.frontShaft} material={m.carbonMatte} />
      <mesh geometry={g.transaxle} material={m.alloy} position={[0, 0.4, 1.5]} />
      <mesh geometry={g.frontDiff} material={m.alloy} position={[0.12, 0.33, CAR.zFront]} />
      {g.halfShafts.map((geo, i) => (
        <mesh key={`h${i}`} geometry={geo} material={m.engineMetal} />
      ))}

      {/* fuel cell (under the rear bench, ahead of the rear axle) */}
      <group name="fuel_tank" position={[0, 0.42, 0.98]}>
        <GlowMesh geometry={g.cell} material={m.fuelShell} zone="fuel_tank" renderOrder={5} />
        <mesh ref={slosh} geometry={g.fuel} material={m.fuel} position={[0, -0.05, 0]} renderOrder={4} />
        {[-0.3, 0, 0.3].map((x) => (
          <mesh key={x} geometry={g.baffle} material={m.engineMetal} position={[x, 0, 0]} />
        ))}
        {[-0.12, 0.12].map((x) => (
          <group key={x} position={[x, 0.2, -0.06]}>
            <mesh geometry={g.pump} material={m.pump} />
            <mesh geometry={g.pumpCap} material={m.engineRed} position={[0, 0.07, 0]} />
          </group>
        ))}
      </group>
      {g.fuelLines.map((geo, i) => (
        <mesh key={`fl${i}`} geometry={geo} material={m.titanium} />
      ))}
      <mesh geometry={g.filler} material={m.engineMetal} />

      {/* titanium exhaust */}
      {g.exhaust.map((geo, i) => (
        <GlowMesh key={`e${i}`} geometry={geo} material={m.titanium} zone="fuel_tank" />
      ))}
      <mesh geometry={g.muffler} material={m.titanium} position={[0, 0.3, 2.06]} />
      {[-0.58, -0.43, 0.43, 0.58].map((x) => (
        <group key={x} position={[x, 0.3, 2.3]}>
          <mesh geometry={g.tip} material={m.titanium} />
          <mesh geometry={g.tipInner} material={m.blackGloss} position={[0, 0, 0.05]} />
        </group>
      ))}
    </group>
  )
}

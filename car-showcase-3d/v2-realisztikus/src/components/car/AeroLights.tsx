import { useMemo } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { CAR } from '../../three/carDims'
import { buildCarGeometries } from '../../three/carGeometry'
import { getCarMaterials } from '../../three/materials'
import { GlowMesh } from './GlowMesh'

function airfoil(chord: number, thickness: number) {
  const s = new THREE.Shape()
  const N = 24
  const top: [number, number][] = []
  const bot: [number, number][] = []
  for (let i = 0; i <= N; i++) {
    const x = i / N
    // NACA-ish thickness distribution, slightly cambered (inverted for downforce)
    const t = 5 * thickness * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4)
    const camber = -0.06 * Math.sin(Math.PI * x)
    top.push([x * chord, (camber + t) * chord])
    bot.push([x * chord, (camber - t) * chord])
  }
  s.moveTo(top[0][0], top[0][1])
  top.forEach(([x, y]) => s.lineTo(x, y))
  for (let i = bot.length - 1; i >= 0; i--) s.lineTo(bot[i][0], bot[i][1])
  return s
}

/** Headlights, quad-ring taillights, splitter, wing, diffuser, mirrors. */
export function AeroLights() {
  const m = getCarMaterials()
  const car = buildCarGeometries()
  const g = useMemo(() => {
    const wing = new THREE.ExtrudeGeometry(airfoil(0.3, 0.12), { depth: 1.82, bevelEnabled: false, curveSegments: 4 })
    wing.translate(0, 0, -0.91)
    wing.rotateY(-Math.PI / 2) // span along X, chord along +Z (leading edge forward)
    const endplate = new RoundedBoxGeometry(0.012, 0.14, 0.36, 2, 0.005)
    const upright = new THREE.BoxGeometry(0.02, 0.24, 0.14)
    const splitter = new THREE.BoxGeometry(1.72, 0.018, 0.34)
    const ring = new THREE.TorusGeometry(0.062, 0.012, 12, 40)
    const ringCore = new THREE.CircleGeometry(0.035, 24)
    const housing = new THREE.CylinderGeometry(0.085, 0.085, 0.05, 32)
    housing.rotateX(Math.PI / 2)
    const tailPanel = new RoundedBoxGeometry(1.5, 0.2, 0.04, 3, 0.015)
    const diffuserFin = new THREE.BoxGeometry(0.012, 0.12, 0.42)
    const diffuser = new THREE.BoxGeometry(1.3, 0.015, 0.45)
    const mirrorHead = new RoundedBoxGeometry(0.2, 0.11, 0.09, 3, 0.03)
    const mirrorArm = new THREE.BoxGeometry(0.08, 0.02, 0.04)
    const skirt = new THREE.BoxGeometry(0.06, 0.06, 1.9)
    const duct = new RoundedBoxGeometry(0.22, 0.07, 0.06, 3, 0.02)
    // grille: V-motion trapezoid
    const gs = new THREE.Shape()
    gs.moveTo(-0.42, 0.13)
    gs.lineTo(0.42, 0.13)
    gs.lineTo(0.3, -0.13)
    gs.lineTo(0, -0.18)
    gs.lineTo(-0.3, -0.13)
    gs.lineTo(-0.42, 0.13)
    const grille = new THREE.ShapeGeometry(gs)
    const grilleFrame = new THREE.EdgesGeometry(grille)
    const mesh = new THREE.BoxGeometry(0.8, 0.008, 0.01)
    const indFront = new RoundedBoxGeometry(0.2, 0.03, 0.1, 2, 0.012)
    const indRear = new RoundedBoxGeometry(0.26, 0.032, 0.05, 2, 0.012)
    const repeater = new RoundedBoxGeometry(0.12, 0.018, 0.03, 2, 0.008)
    const chmsl = new THREE.BoxGeometry(0.46, 0.018, 0.02)
    return { indFront, indRear, repeater, chmsl, wing, endplate, upright, splitter, ring, ringCore, housing, tailPanel, diffuserFin, diffuser, mirrorHead, mirrorArm, skirt, duct, grille, grilleFrame, mesh }
  }, [])

  const zTail = CAR.half - 0.012
  const rings: [number, number][] = [
    [-0.64, 0.86],
    [-0.4, 0.86],
    [0.4, 0.86],
    [0.64, 0.86],
  ]

  return (
    <group name="aero_lights">
      {/* adaptive LED headlights – conform to the body surface */}
      <GlowMesh geometry={car.headlightL} material={m.headlight} zone="lights" />
      <GlowMesh geometry={car.headlightR} material={m.headlight} zone="lights" />

      {/* amber indicators: front corners, mirror repeaters, rear bumper bars */}
      {[-1, 1].map((s) => (
        <group key={`ind${s}`}>
          <mesh geometry={g.indFront} material={s < 0 ? m.indicatorL : m.indicatorR} position={[s * 0.66, 0.5, -CAR.half + 0.13]} />
          <mesh geometry={g.indRear} material={s < 0 ? m.indicatorL : m.indicatorR} position={[s * 0.52, 0.72, zTail + 0.012]} />
          <mesh geometry={g.repeater} material={s < 0 ? m.indicatorL : m.indicatorR} position={[s * 1.03, 1.0, -0.62]} />
        </group>
      ))}
      {/* high-mounted stop lamp on the wing's trailing edge */}
      <mesh geometry={g.chmsl} material={m.chmsl} position={[0, 1.335, 2.27]} />

      {/* V-motion grille */}
      <group position={[0, 0.39, -CAR.half + 0.018]} rotation={[0, Math.PI, 0]}>
        <mesh geometry={g.grille} material={m.blackGloss} />
        <lineSegments geometry={g.grilleFrame}>
          <lineBasicMaterial color="#9fa3ad" />
        </lineSegments>
        {[-0.08, -0.02, 0.04, 0.1].map((y) => (
          <mesh key={y} geometry={g.mesh} material={m.trim} position={[0, y, -0.004]} scale={[1 - Math.abs(y) * 1.2, 1, 1]} />
        ))}
      </group>
      {/* active brake cooling ducts */}
      {[-1, 1].map((s) => (
        <GlowMesh key={s} geometry={g.duct} material={m.blackGloss} zone="lights" position={[s * 0.62, 0.27, -CAR.half + 0.07]} />
      ))}
      {/* carbon front splitter */}
      <mesh geometry={g.splitter} material={m.carbon} position={[0, 0.16, -CAR.half + 0.12]} />

      {/* rear light panel + quad-ring afterburner taillights */}
      <mesh geometry={g.tailPanel} material={m.tailHousing} position={[0, 0.86, zTail - 0.01]} />
      {rings.map(([x, y]) => (
        <group key={x} position={[x, y, zTail + 0.012]}>
          <mesh geometry={g.housing} material={m.tailHousing} position={[0, 0, -0.02]} />
          <GlowMesh geometry={g.ring} material={m.tail} zone="lights" />
          <mesh geometry={g.ringCore} material={m.tail} position={[0, 0, 0.004]} scale={0.45} />
        </group>
      ))}
      {/* carbon diffuser */}
      <mesh geometry={g.diffuser} material={m.carbon} position={[0, 0.2, CAR.half - 0.2]} rotation={[-0.2, 0, 0]} />
      {[-0.45, -0.22, 0, 0.22, 0.45].map((x) => (
        <mesh key={x} geometry={g.diffuserFin} material={m.carbon} position={[x, 0.24, CAR.half - 0.2]} rotation={[-0.2, 0, 0]} />
      ))}

      {/* dry carbon rear wing */}
      <group position={[0, 1.31, 1.98]}>
        <GlowMesh geometry={g.wing} material={m.carbon} zone="lights" rotation={[0.1, 0, 0]} />
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={g.endplate} material={m.carbon} position={[s * 0.92, -0.02, 0.15]} />
        ))}
        {[-1, 1].map((s) => (
          <mesh key={`u${s}`} geometry={g.upright} material={m.carbon} position={[s * 0.55, -0.13, 0.17]} rotation={[0.25, 0, 0]} />
        ))}
      </group>

      {/* door mirrors */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.98, 1.02, -0.6]}>
          <mesh geometry={g.mirrorHead} material={m.body} />
          <mesh geometry={g.mirrorArm} material={m.trim} position={[-s * 0.1, -0.04, 0.02]} />
          <mesh position={[0, 0, 0.046]} rotation={[0, 0, 0]}>
            <planeGeometry args={[0.17, 0.08]} />
            <meshStandardMaterial color="#9aa5b8" metalness={1} roughness={0.05} />
          </mesh>
        </group>
      ))}
      {/* carbon side skirts */}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={g.skirt} material={m.carbon} position={[s * 0.9, 0.17, -0.02]} />
      ))}
    </group>
  )
}

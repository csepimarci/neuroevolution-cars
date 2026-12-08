import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { sim } from '../../store'
import { getCarMaterials } from '../../three/materials'
import { createClusterDisplay } from '../../three/textures'

function Seat({ x }: { x: number }) {
  const m = getCarMaterials()
  const g = useMemo(
    () => ({
      base: new RoundedBoxGeometry(0.5, 0.12, 0.5, 3, 0.04),
      back: new RoundedBoxGeometry(0.5, 0.68, 0.12, 3, 0.05),
      bolster: new RoundedBoxGeometry(0.08, 0.5, 0.16, 3, 0.03),
      stripe: new THREE.BoxGeometry(0.06, 0.6, 0.01),
    }),
    [],
  )
  return (
    <group position={[x, 0.3, 0.5]}>
      <mesh geometry={g.base} material={m.alcantara} position={[0, 0.06, -0.05]} />
      <group position={[0, 0.42, 0.24]} rotation={[-0.22, 0, 0]}>
        <mesh geometry={g.back} material={m.alcantara} />
        <mesh geometry={g.bolster} material={m.leather} position={[-0.23, -0.03, -0.04]} />
        <mesh geometry={g.bolster} material={m.leather} position={[0.23, -0.03, -0.04]} />
        <mesh geometry={g.stripe} material={m.engineRed} position={[0, 0, -0.065]} />
      </group>
    </group>
  )
}

/** Driver-centric cockpit (LHD layout – driver on the -X side). */
export function Interior() {
  const m = getCarMaterials()
  const cluster = useMemo(() => createClusterDisplay(), [])
  const last = useRef(0)
  const g = useMemo(() => {
    const rim = new THREE.TorusGeometry(0.175, 0.022, 14, 48)
    const spoke = new THREE.BoxGeometry(0.15, 0.03, 0.02)
    const hub = new THREE.CylinderGeometry(0.06, 0.07, 0.05, 24)
    hub.rotateX(Math.PI / 2)
    const paddle = new THREE.BoxGeometry(0.11, 0.05, 0.008)
    const dash = new RoundedBoxGeometry(1.7, 0.16, 0.5, 4, 0.05)
    const hood = new RoundedBoxGeometry(0.5, 0.06, 0.18, 3, 0.025)
    const console = new RoundedBoxGeometry(0.24, 0.3, 1.0, 3, 0.04)
    const door = new RoundedBoxGeometry(0.06, 0.42, 1.4, 3, 0.02)
    const marker = new THREE.BoxGeometry(0.02, 0.026, 0.05)
    return { rim, spoke, hub, paddle, dash, hood, console, door, marker }
  }, [])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (t - last.current > 0.1) {
      last.current = t
      cluster.draw(sim.speed * 3.6, sim.rpm, sim.timeScale)
    }
  })

  return (
    <group name="interior">
      {/* floor / tunnel */}
      <mesh position={[0, 0.2, 0.15]} material={m.alcantara}>
        <boxGeometry args={[1.66, 0.04, 2.1]} />
      </mesh>
      <Seat x={-0.36} />
      <Seat x={0.36} />
      <mesh geometry={g.console} material={m.leather} position={[0, 0.38, -0.05]} />
      {/* dashboard */}
      <mesh geometry={g.dash} material={m.alcantara} position={[0, 0.84, -0.6]} />
      <mesh position={[0, 0.928, -0.62]} material={m.carbonMatte}>
        <boxGeometry args={[1.5, 0.01, 0.3]} />
      </mesh>
      {/* cluster hood + live telemetry display */}
      <mesh geometry={g.hood} material={m.alcantara} position={[-0.36, 1.0, -0.42]} />
      <mesh position={[-0.36, 0.935, -0.36]} rotation={[-0.25, 0, 0]}>
        <planeGeometry args={[0.36, 0.135]} />
        <meshBasicMaterial map={cluster.texture} toneMapped={false} />
      </mesh>
      {/* centre multi-function display */}
      <mesh position={[0, 0.85, -0.33]} rotation={[-0.5, 0, 0]}>
        <planeGeometry args={[0.24, 0.13]} />
        <meshBasicMaterial map={cluster.texture} toneMapped={false} color="#9aa3b5" />
      </mesh>
      {/* steering wheel */}
      <group position={[-0.36, 0.8, -0.14]} rotation={[-0.32, 0, 0]}>
        <mesh geometry={g.rim} material={m.alcantara} />
        <mesh geometry={g.marker} material={m.engineRed} position={[0, 0.175, 0]} />
        <mesh geometry={g.spoke} material={m.engineMetal} position={[-0.09, 0, 0]} />
        <mesh geometry={g.spoke} material={m.engineMetal} position={[0.09, 0, 0]} />
        <mesh geometry={g.spoke} material={m.engineMetal} position={[0, -0.09, 0]} rotation={[0, 0, Math.PI / 2]} />
        <mesh geometry={g.hub} material={m.leather} />
        {/* magnesium shift paddles */}
        <mesh geometry={g.paddle} material={m.alloy} position={[-0.2, 0.05, -0.04]} rotation={[0, 0, 0.3]} />
        <mesh geometry={g.paddle} material={m.alloy} position={[0.2, 0.05, -0.04]} rotation={[0, 0, -0.3]} />
        {/* column */}
        <mesh position={[0, 0, -0.14]} rotation={[Math.PI / 2, 0, 0]} material={m.leather}>
          <cylinderGeometry args={[0.035, 0.05, 0.25, 16]} />
        </mesh>
      </group>
      {/* door cards */}
      <mesh geometry={g.door} material={m.alcantara} position={[-0.86, 0.62, 0.0]} />
      <mesh geometry={g.door} material={m.alcantara} position={[0.86, 0.62, 0.0]} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.82, 0.78, -0.05]} material={m.engineRed}>
          <boxGeometry args={[0.012, 0.012, 1.0]} />
        </mesh>
      ))}
      {/* headliner */}
      <mesh position={[0, 1.31, 0.35]} material={m.alcantara}>
        <boxGeometry args={[1.12, 0.02, 1.0]} />
      </mesh>
      {/* rear parcel shelf */}
      <mesh position={[0, 0.98, 1.3]} material={m.alcantara}>
        <boxGeometry args={[1.3, 0.03, 0.4]} />
      </mesh>
    </group>
  )
}

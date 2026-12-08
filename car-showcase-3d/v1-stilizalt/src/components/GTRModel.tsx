import type { ThreeEvent } from '@react-three/fiber'
import { useFrame } from '@react-three/fiber'
import { easing } from 'maath'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { SubsystemId } from '../data/carSpecs'
import { LIVERIES } from '../data/carSpecs'
import { useShowcase, sim } from '../store'
import { CAR } from '../three/carDims'
import { buildCarGeometries } from '../three/carGeometry'
import { applyLivery, carFx, getCarMaterials } from '../three/materials'
import { registerZone, sceneRefs } from '../three/refs'
import { AeroLights } from './car/AeroLights'
import { Drivetrain } from './car/Drivetrain'
import { Engine } from './car/Engine'
import { GlowMesh } from './car/GlowMesh'
import { Interior } from './car/Interior'
import { Wheel } from './car/Wheel'

/**
 * Procedural Nissan GT-R (Apex Edition).
 *
 * Named groups mirror what a production .glb would expose, so a scanned model
 * can be swapped in later by mapping its nodes onto the same names:
 *   body · hood · quarter_panel_l · greenhouse · glass · engine · interior ·
 *   chassis · fuel_tank · aero_lights · wheel_fl/fr/rl/rr
 */
export function GTRModel() {
  const geo = useMemo(() => buildCarGeometries(), [])
  const m = getCarMaterials()
  const root = useRef<THREE.Group>(null)
  const sprung = useRef<THREE.Group>(null)
  const hood = useRef<THREE.Group>(null)
  const quarter = useRef<THREE.Group>(null)
  const liveryId = useShowcase((s) => s.liveryId)

  useEffect(() => {
    const l = LIVERIES.find((x) => x.id === liveryId) ?? LIVERIES[0]
    if (l.id !== 'apex' || m.body.userData.livery) applyLivery(l.primary, l.secondary)
    m.body.userData.livery = l.id
  }, [liveryId, m])

  useEffect(() => {
    sceneRefs.car = root.current
    return () => {
      sceneRefs.car = null
    }
  }, [])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const { focus, hovered } = useShowcase.getState()
    const t = sim.time

    // ----- effect levels (frame-rate independent damping)
    easing.damp(carFx, 'hoodOpen', focus === 'engine' ? 1 : 0, 0.45, dt)
    easing.damp(carFx, 'glassClear', focus === 'cabin' ? 1 : 0, 0.35, dt)
    easing.damp(carFx, 'xray', focus === 'chassis' ? 1 : 0, 0.4, dt)
    easing.damp(carFx, 'quarterOpen', focus === 'fuel_tank' ? 1 : 0, 0.45, dt)
    easing.damp(carFx, 'lightsBoost', focus === 'lights' ? 1 : 0, 0.35, dt)
    easing.damp(carFx, 'brakesGlow', focus === 'wheels' ? 1 : 0, 0.35, dt)

    const bodyOpacity = 1 - carFx.xray * 0.95
    const setOpacity = (mat: THREE.Material, o: number) => {
      mat.opacity = o
      mat.depthWrite = o > 0.6
      mat.visible = o > 0.005
    }
    setOpacity(m.body, bodyOpacity)
    setOpacity(m.hood, Math.min(bodyOpacity, 1 - THREE.MathUtils.smoothstep(carFx.hoodOpen, 0.15, 0.95)))
    setOpacity(m.quarter, Math.min(bodyOpacity, 1 - THREE.MathUtils.smoothstep(carFx.quarterOpen, 0.1, 0.9)))
    m.frame.opacity = bodyOpacity
    m.frame.alphaTest = Math.max(0.02, 0.5 * bodyOpacity)
    m.frame.visible = bodyOpacity > 0.04
    for (const mat of [m.carbon, m.blackGloss, m.trim]) setOpacity(mat, Math.max(bodyOpacity, 0.12))
    m.glass.opacity = (0.62 - 0.585 * carFx.glassClear) * (1 - carFx.xray * 0.85)
    m.wireLines.opacity = carFx.xray * 0.3
    m.ghost.uniforms.uOpacity.value = carFx.xray
    m.ghost.visible = carFx.xray > 0.005
    m.wireLines.visible = carFx.xray > 0.005
    m.caliper.emissiveIntensity = 0.1 + carFx.brakesGlow * (1.6 + 0.4 * Math.sin(state.clock.elapsedTime * 4))
    m.rimLip.emissiveIntensity = 0.15 + carFx.brakesGlow * 0.8
    m.headlight.emissiveIntensity = 2.2 + carFx.lightsBoost * 2.5
    m.tail.emissiveIntensity = 3.2 + carFx.lightsBoost * 3
    m.engineRed.emissiveIntensity = 0.05 + carFx.hoodOpen * 0.3
    m.fuel.emissiveIntensity = 0.6 + carFx.quarterOpen * 1.2

    // hover rim glow per zone
    for (const id of Object.keys(m.rims) as SubsystemId[]) {
      const rim = m.rims[id]
      const target = hovered === id && focus !== id ? 1 : 0
      rim.uniforms.uIntensity.value = THREE.MathUtils.damp(rim.uniforms.uIntensity.value, target, 10, dt)
      rim.uniforms.uTime.value = state.clock.elapsedTime
      rim.visible = rim.uniforms.uIntensity.value > 0.003
    }

    // ----- hood hinge & quarter-panel slide
    if (hood.current) {
      hood.current.rotation.x = carFx.hoodOpen * 0.95
      hood.current.position.y = geo.hoodPivot.y + carFx.hoodOpen * 0.05
    }
    if (quarter.current) {
      quarter.current.position.x = -carFx.quarterOpen * 0.42
      quarter.current.position.y = carFx.quarterOpen * 0.06
    }

    // ----- motion: planned lane position (Traffic planner) + subtle in-lane weave,
    //        yaw follows lateral velocity, body roll follows lateral acceleration
    const weave = 0.08 * Math.sin(t * 0.23) + 0.03 * Math.sin(t * 0.61 + 1.3)
    const weaveV = 0.08 * 0.23 * Math.cos(t * 0.23) + 0.03 * 0.61 * Math.cos(t * 0.61 + 1.3)
    const weaveA = -0.08 * 0.23 * 0.23 * Math.sin(t * 0.23) - 0.03 * 0.61 * 0.61 * Math.sin(t * 0.61 + 1.3)
    if (root.current) {
      root.current.position.x = sim.carX + weave
      root.current.rotation.y = -Math.atan2(sim.carVX + weaveV, sim.speed) * 1.8
    }
    if (sprung.current) {
      const bounce = 0.006 * Math.sin(t * 13.1) + 0.004 * Math.sin(t * 7.7 + 0.6) + 0.003 * Math.sin(t * 21.3 + 2)
      sprung.current.position.y = bounce
      sprung.current.rotation.x = 0.0025 * Math.sin(t * 5.3) + (sim.speedTarget - sim.speed) * 0.0015
      sprung.current.rotation.z = THREE.MathUtils.clamp((sim.carAX + weaveA) * 0.012, -0.025, 0.025)
    }
  })

  // ----- interaction
  const { setHovered, setFocus } = useShowcase.getState()
  const handlers = (id: SubsystemId) => ({
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      setHovered(id, 'scene')
      document.body.style.cursor = 'pointer'
    },
    onPointerOut: () => {
      if (useShowcase.getState().hovered === id) setHovered(null)
      document.body.style.cursor = ''
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation()
      setFocus(id)
      document.body.style.cursor = ''
    },
  })

  const hitMat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }), [])

  return (
    <group ref={root} name="gtr">
      {/* unsprung: wheels stay planted */}
      <group name="wheels">
        <Wheel side={-1} z={CAR.zFront} />
        <Wheel side={1} z={CAR.zFront} />
        <Wheel side={-1} z={CAR.zRear} />
        <Wheel side={1} z={CAR.zRear} />
      </group>

      <group ref={sprung} name="sprung">
        <group name="body">
          {geo.body.map((g, i) => (
            <GlowMesh key={i} geometry={g} material={m.body} zone="chassis" />
          ))}
          <mesh geometry={geo.ghostBody} material={m.ghost} renderOrder={30} />
          <lineSegments geometry={geo.bodyLines} material={m.wireLines} renderOrder={31} />
          <lineSegments geometry={geo.greenLines} material={m.wireLines} renderOrder={31} />
        </group>

        <group ref={hood} name="hood" position={geo.hoodPivot.toArray()}>
          <GlowMesh geometry={geo.hood} material={m.hood} zone="engine" />
        </group>

        <group ref={quarter} name="quarter_panel_l">
          <GlowMesh geometry={geo.quarter} material={m.quarter} zone="fuel_tank" />
        </group>

        <group name="greenhouse">
          <GlowMesh geometry={geo.greenhouse} material={m.frame} zone="cabin" />
          <mesh geometry={geo.glass} material={m.glass} renderOrder={8} name="glass" />
        </group>

        <Engine />
        <Interior />
        <Drivetrain />
        <AeroLights />
      </group>

      {/* ---------- invisible raycast hit-zones ---------- */}
      <group name="hit_zones">
        <mesh ref={(o) => registerZone('engine', o)} material={hitMat} position={[0, 0.9, -1.42]} {...handlers('engine')}>
          <boxGeometry args={[1.75, 0.2, 1.3]} />
        </mesh>
        <mesh ref={(o) => registerZone('cabin', o)} material={hitMat} position={[0, 1.12, 0.38]} scale={[0.78, 0.3, 1.25]} {...handlers('cabin')}>
          <sphereGeometry args={[1, 24, 16]} />
        </mesh>
        {[
          [-1, CAR.zFront],
          [1, CAR.zFront],
          [-1, CAR.zRear],
          [1, CAR.zRear],
        ].map(([s, z]) => (
          <mesh
            key={`${s}${z}`}
            ref={(o) => registerZone('wheels', o)}
            material={hitMat}
            position={[s * 0.86, CAR.wheelR, z]}
            rotation={[0, 0, Math.PI / 2]}
            {...handlers('wheels')}
          >
            <cylinderGeometry args={[0.39, 0.39, 0.26, 24]} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={`c${s}`} ref={(o) => registerZone('chassis', o)} material={hitMat} position={[s * 0.88, 0.36, -0.15]} {...handlers('chassis')}>
            <boxGeometry args={[0.2, 0.42, 1.8]} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={`q${s}`} ref={(o) => registerZone('fuel_tank', o)} material={hitMat} position={[s * 0.9, 0.86, 1.25]} {...handlers('fuel_tank')}>
            <boxGeometry args={[0.18, 0.24, 1.4]} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={`l${s}`} ref={(o) => registerZone('lights', o)} material={hitMat} position={[s * 0.62, 0.62, -2.18]} {...handlers('lights')}>
            <boxGeometry args={[0.6, 0.42, 0.34]} />
          </mesh>
        ))}
        <mesh ref={(o) => registerZone('lights', o)} material={hitMat} position={[0, 0.85, 2.3]} {...handlers('lights')}>
          <boxGeometry args={[1.7, 0.4, 0.2]} />
        </mesh>
        <mesh ref={(o) => registerZone('lights', o)} material={hitMat} position={[0, 1.31, 2.1]} {...handlers('lights')}>
          <boxGeometry args={[1.9, 0.12, 0.42]} />
        </mesh>
      </group>
    </group>
  )
}

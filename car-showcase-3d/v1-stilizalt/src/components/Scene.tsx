import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { easing } from 'maath'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { CRUISE_CAMERA, CRUISE_SPEED_KMH, INSPECT_TIME_SCALE, SUBSYSTEM_MAP } from '../data/carSpecs'
import type { SubsystemId } from '../data/carSpecs'
import { sim, useShowcase } from '../store'
import { sceneRefs } from '../three/refs'
import { GTRModel } from './GTRModel'
import { HighwayEnvironment } from './HighwayEnvironment'
import { Traffic } from './Traffic'

const tmp = new THREE.Vector3()
const tmp2 = new THREE.Vector3()
const box = new THREE.Box3()
const box2 = new THREE.Box3()
const corners = Array.from({ length: 8 }, () => new THREE.Vector3())

/**
 * The Director owns the whole per-frame choreography in a single, ordered
 * useFrame: time dilation → camera flight → screen-space projection for the HUD.
 */
function Director() {
  const { camera, size } = useThree()
  const cam = camera as THREE.PerspectiveCamera
  const lookAt = useRef(new THREE.Vector3(0, 0.8, -1))
  const focusStart = useRef(0)
  const lastFocus = useRef<SubsystemId | null>(null)
  const realTime = useRef(0)

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    realTime.current += dt
    const { focus, hovered } = useShowcase.getState()
    if (focus !== lastFocus.current) {
      lastFocus.current = focus
      focusStart.current = realTime.current
    }

    // ---------------- time dilation
    easing.damp(sim, 'timeScale', focus ? INSPECT_TIME_SCALE : 1, focus ? 0.45 : 0.7, dt)
    const ts = sim.timeScale
    sim.time += dt * ts
    sim.travel += sim.speed * ts * dt
    sim.rpm = (sim.speed / (CRUISE_SPEED_KMH / 3.6)) * 3350 + Math.sin(sim.time * 9) * 25

    // ---------------- camera choreography
    const car = sceneRefs.car
    if (!car) return
    car.updateWorldMatrix(true, false)
    const preset = focus ? SUBSYSTEM_MAP[focus].camera : CRUISE_CAMERA
    const desired = tmp.set(...preset.position)
    const target = tmp2.set(...preset.target)
    const rt = realTime.current

    if (preset.sweep) {
      const sw = preset.sweep
      const k = 0.5 - 0.5 * Math.cos(((rt - focusStart.current) / sw.period) * Math.PI * 2)
      const a = sw.from + (sw.to - sw.from) * k
      desired.set(Math.cos(a) * sw.radius, sw.height + Math.sin(k * Math.PI) * 0.25, Math.sin(a) * sw.radius)
      target.set(...sw.target)
    } else if (!focus) {
      // cinematic drift + pointer parallax while cruising
      desired.x += Math.sin(rt * 0.09) * 1.1 + sceneRefs.pointer.x * 0.7
      desired.y += Math.sin(rt * 0.13) * 0.22 + sceneRefs.pointer.y * 0.25
      desired.z += Math.sin(rt * 0.07) * 0.6
    } else if (focus !== 'cabin') {
      desired.x += sceneRefs.pointer.x * 0.18
      desired.y += sceneRefs.pointer.y * 0.1
    } else {
      // driver head look-around
      target.x += sceneRefs.pointer.x * 2.6
      target.y += sceneRefs.pointer.y * 1.4
    }

    car.localToWorld(desired)
    // never let the camera slip behind the concrete barriers (the car changes lanes)
    if (focus !== 'cabin') desired.x = THREE.MathUtils.clamp(desired.x, -2.8, 10.9)
    car.localToWorld(target)
    const fly = focus === 'cabin' ? 0.38 : focus ? 0.55 : 0.85
    easing.damp3(cam.position, desired, fly, dt)
    easing.damp3(lookAt.current, target, fly * 0.8, dt)
    cam.lookAt(lookAt.current)
    // micro road shake (less inside the cabin feels wrong — keep it subtle everywhere)
    const shake = 0.0016 * ts
    cam.position.y += Math.sin(state.clock.elapsedTime * 31) * shake
    if (Math.abs(cam.fov - preset.fov) > 0.01) {
      easing.damp(cam, 'fov', preset.fov, 0.5, dt)
      cam.updateProjectionMatrix()
    }
    cam.updateMatrixWorld()

    // ---------------- project hotspot for the HUD leader lines
    if (focus) {
      const sub = SUBSYSTEM_MAP[focus]
      const a = tmp.set(...sub.anchor)
      car.localToWorld(a)
      if (sub.anchorAlt) {
        const b = tmp2.set(...sub.anchorAlt)
        car.localToWorld(b)
        if (b.distanceTo(cam.position) < a.distanceTo(cam.position)) a.copy(b)
      }
      a.project(cam)
      sim.anchor.x = (a.x * 0.5 + 0.5) * size.width
      sim.anchor.y = (-a.y * 0.5 + 0.5) * size.height
      sim.anchor.visible = a.z < 1 && Math.abs(a.x) < 1.1 && Math.abs(a.y) < 1.1
    } else {
      sim.anchor.visible = false
    }

    // ---------------- hover reticle box
    const zones = hovered ? sceneRefs.zones[hovered] : undefined
    if (hovered && zones && zones.length && hovered !== focus) {
      box.makeEmpty()
      for (const z of zones) box.union(box2.setFromObject(z))
      let x0 = Infinity
      let y0 = Infinity
      let x1 = -Infinity
      let y1 = -Infinity
      let k = 0
      let behind = false
      for (const sx of [box.min.x, box.max.x])
        for (const sy of [box.min.y, box.max.y])
          for (const sz of [box.min.z, box.max.z]) {
            const c = corners[k++].set(sx, sy, sz).project(cam)
            if (c.z > 1) behind = true
            const px = (c.x * 0.5 + 0.5) * size.width
            const py = (-c.y * 0.5 + 0.5) * size.height
            x0 = Math.min(x0, px)
            y0 = Math.min(y0, py)
            x1 = Math.max(x1, px)
            y1 = Math.max(y1, py)
          }
      Object.assign(sim.hoverBox, { x0, y0, x1, y1, visible: !behind })
    } else {
      sim.hoverBox.visible = false
    }
  })
  return null
}

function PointerTracker() {
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      sceneRefs.pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      sceneRefs.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1)
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [])
  return null
}

function StudioEnvironment() {
  return (
    <Environment resolution={256} frames={1}>
      <color attach="background" args={['#06070b']} />
      {/* sunset strip ahead */}
      <Lightformer form="rect" color="#ff8c4d" intensity={2.4} position={[0, 1.5, -25]} scale={[60, 3, 1]} />
      {/* cool sky softbox */}
      <Lightformer form="rect" color="#8ea6ff" intensity={0.9} position={[0, 18, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[40, 30, 1]} />
      {/* crisp highway light strips for clearcoat highlights */}
      {[-14, -4, 6, 16].map((z) => (
        <Lightformer key={z} form="rect" color="#ffffff" intensity={3.2} position={[0, 7, z]} rotation={[Math.PI / 2, 0, 0]} scale={[14, 0.35, 1]} />
      ))}
      <Lightformer form="rect" color="#ffd2a8" intensity={1.4} position={[-12, 3, 0]} rotation={[0, Math.PI / 2, 0]} scale={[30, 1.2, 1]} />
      <Lightformer form="rect" color="#cfe0ff" intensity={1.1} position={[12, 3, 0]} rotation={[0, -Math.PI / 2, 0]} scale={[30, 1.2, 1]} />
      <Lightformer form="ring" color="#E60012" intensity={1.2} position={[0, 4, 20]} scale={6} />
    </Environment>
  )
}

function CarHeadlightBeam() {
  const target = useMemo(() => new THREE.Object3D(), [])
  const light = useRef<THREE.SpotLight>(null)
  useFrame(() => {
    const car = sceneRefs.car
    if (!car || !light.current) return
    light.current.position.set(0, 0.7, -2.3)
    car.localToWorld(light.current.position)
    target.position.set(0, 0, -22)
    car.localToWorld(target.position)
    target.updateMatrixWorld()
  })
  return (
    <>
      <primitive object={target} />
      <spotLight ref={light} target={target} angle={0.42} penumbra={0.7} intensity={140} distance={60} decay={1.4} color="#eef4ff" />
    </>
  )
}

export function Scene() {
  // adaptive resolution: start crisp, step down if the GPU struggles
  const [dpr, setDpr] = useState(Math.min(1.5, window.devicePixelRatio || 1))
  return (
    <Canvas
      dpr={dpr}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: CRUISE_CAMERA.fov, near: 0.05, far: 2400, position: [-6, 3, 14] }}
      onPointerMissed={() => useShowcase.getState().setHovered(null)}
    >
      <PerformanceMonitor
        bounds={() => [45, 58]}
        onDecline={() => setDpr((d) => Math.max(0.75, d - 0.25))}
        onIncline={() => setDpr((d) => Math.min(Math.min(1.5, window.devicePixelRatio || 1), d + 0.25))}
      />
      <fog attach="fog" args={['#13141f', 38, 360]} />
      <Suspense fallback={null}>
        <StudioEnvironment />
        <HighwayEnvironment />
        <Traffic />
        <GTRModel />
        <CarHeadlightBeam />
        <Director />
        <EffectComposer multisampling={2}>
          <Bloom mipmapBlur luminanceThreshold={0.9} luminanceSmoothing={0.25} intensity={0.85} radius={0.72} />
          <Vignette offset={0.28} darkness={0.62} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </Suspense>
      <PointerTracker />
    </Canvas>
  )
}

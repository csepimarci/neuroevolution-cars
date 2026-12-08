import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, DepthOfField, EffectComposer, N8AO, Noise, ToneMapping, Vignette } from '@react-three/postprocessing'
import { easing } from 'maath'
import { BlendFunction, DepthOfFieldEffect, ToneMappingMode } from 'postprocessing'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { CRUISE_CAMERA, INSPECT_TIME_SCALE, SUBSYSTEM_MAP } from '../data/carSpecs'
import type { SubsystemId } from '../data/carSpecs'
import { HERO_MAP } from '../data/cars'
import { sim, useShowcase } from '../store'
import { lampFx } from '../three/materials'
import { createSkyMaterial } from '../three/sky'
import { sceneRefs } from '../three/refs'
import { GTRModel } from './GTRModel'
import { HighwayEnvironment } from './HighwayEnvironment'
import { HeroCars } from './HeroCars'
import { Traffic } from './Traffic'

const tmp = new THREE.Vector3()
const tmp2 = new THREE.Vector3()
const box = new THREE.Box3()
const box2 = new THREE.Box3()
const corners = Array.from({ length: 8 }, () => new THREE.Vector3())
/** handles to post effects the Director drives every frame */
const post = { dof: null as DepthOfFieldEffect | null, focus: new THREE.Vector3(), bokeh: 0 }
if (import.meta.env.DEV) (window as unknown as { __post: typeof post }).__post = post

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
    const { focus, hovered, active } = useShowcase.getState()
    const carSpec = HERO_MAP[active]
    if (focus !== lastFocus.current) {
      lastFocus.current = focus
      focusStart.current = realTime.current
    }

    // ---------------- time dilation
    easing.damp(sim, 'timeScale', focus ? INSPECT_TIME_SCALE : 1, focus ? 0.45 : 0.7, dt)
    const ts = sim.timeScale
    sim.time += dt * ts
    sim.travel += sim.speed * ts * dt
    // gearbox of the active car: rpm from road speed through its ratios; the
    // shift strategy picks a sporty band under load and short-shifts when cruising
    {
      const { gears, finalDrive, redline, wheelR } = carSpec
      const top = gears.length
      const wheelRpm = (sim.speed / (2 * Math.PI * wheelR)) * 60
      const rpmIn = (g: number) => wheelRpm * gears[g - 1] * finalDrive
      const load = sim.accel > 0.8
      const upAt = load ? redline - 500 : 3000
      const downAt = load ? redline * 0.55 : 1500
      let g = Math.min(sim.gear, top)
      if (rpmIn(g) > upAt && g < top) g++
      else if (g > 1 && rpmIn(g) < downAt) g--
      // kick-down: under hard throttle drop gears while that stays below the limiter
      while (load && g > 1 && rpmIn(g - 1) < redline - 1500 && rpmIn(g) < redline * 0.6) g--
      sim.gear = g
      sim.rpm = Math.max(900, rpmIn(g)) + Math.sin(sim.time * 9) * 20
    }

    // ---------------- camera choreography
    const car = sceneRefs.heroes[active] ?? sceneRefs.car
    if (!car) return
    sceneRefs.car = car
    car.updateWorldMatrix(true, false)
    // the world was re-based onto another car: shift the camera with it so the
    // hand-over reads as one continuous glide along the road
    if (sim.rebaseZ !== 0) {
      cam.position.z += sim.rebaseZ
      lookAt.current.z += sim.rebaseZ
      sim.rebaseZ = 0
    }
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
      // chase-cam inertia: the car pulls away under throttle, closes in under braking
      desired.z += THREE.MathUtils.clamp(sim.accel, -4, 3) * 0.32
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

    // dev-only photo mode: window.__cam = { p: [x,y,z], t: [x,y,z] } in car-local space
    const devCam = import.meta.env.DEV ? (window as unknown as { __cam?: { p: [number, number, number]; t: [number, number, number] } }).__cam : undefined
    if (devCam) {
      desired.set(...devCam.p)
      target.set(...devCam.t)
    }
    car.localToWorld(desired)
    // never let the camera slip behind the concrete barriers (the car changes lanes)
    if (focus !== 'cabin' && !devCam) desired.x = THREE.MathUtils.clamp(desired.x, -2.8, 10.9)
    car.localToWorld(target)
    // just after a car switch the chase cam flies slower, like a camera car moving over
    const handover = THREE.MathUtils.smoothstep(sim.switchAge, 0, 4.5)
    const fly = focus === 'cabin' ? 0.38 : focus ? 0.55 : 0.85 + (1 - handover) * 0.9
    easing.damp3(cam.position, desired, fly, dt)
    easing.damp3(lookAt.current, target, fly * (0.8 - (1 - handover) * 0.25), dt)
    cam.lookAt(lookAt.current)
    // micro road shake (less inside the cabin feels wrong — keep it subtle everywhere)
    const shake = 0.0016 * ts
    cam.position.y += Math.sin(state.clock.elapsedTime * 31) * shake
    // speed sensation: a touch wider at speed and under acceleration
    const fovTarget = preset.fov + (focus ? 0 : (sim.speed * 3.6 - 120) * 0.04 + Math.max(0, sim.accel) * 0.5)
    if (Math.abs(cam.fov - fovTarget) > 0.01) {
      easing.damp(cam, 'fov', fovTarget, 0.5, dt)
      cam.updateProjectionMatrix()
    }

    // ---------------- depth of field: focus on the car, or on the inspected part
    if (post.dof) {
      if (focus) post.focus.set(...SUBSYSTEM_MAP[focus].anchor)
      else post.focus.set(0, 0.7, 0)
      car.localToWorld(post.focus)
      if (post.dof.target !== post.focus) post.dof.target = post.focus
      // shallow depth of field only for the inspection close-ups (it costs ~10 fps)
      const bokehTarget = focus && focus !== 'cabin' ? 2.2 : 0
      post.bokeh = THREE.MathUtils.damp(post.bokeh, bokehTarget, 3, dt)
      post.dof.bokehScale = post.bokeh
      post.dof.blendMode.blendFunction = post.bokeh > 0.04 ? BlendFunction.NORMAL : BlendFunction.SKIP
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
  const sky = useMemo(() => createSkyMaterial(), [])
  return (
    <Environment resolution={256} frames={1} environmentIntensity={0.6}>
      {/* the same twilight dome the viewer sees, so reflections match the sky */}
      <mesh material={sky} scale={80}>
        <sphereGeometry args={[1, 48, 32]} />
      </mesh>
      {/* sunset strip ahead */}
      <Lightformer form="rect" color="#b8604a" intensity={0.3} position={[0, 1.5, -25]} scale={[60, 3, 1]} />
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

/**
 * Soft key light that follows the car and casts the only real-time shadow
 * (cheap: one 1024² map tightly fitted around the GT-R and its neighbours).
 */
function ShadowLight() {
  const light = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  useFrame(() => {
    const l = light.current
    if (!l) return
    target.position.set(sim.carX, 0, 0)
    target.updateMatrixWorld()
    l.position.set(sim.carX - 5, 16, -7)
  })
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={light}
        target={target}
        intensity={0.9}
        color="#dfe6ff"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={5}
        shadow-camera-near={2}
        shadow-camera-far={40}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
      />
    </>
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
    // flash-to-pass: high beam aims further and much brighter
    target.position.set(0, 0.2 * lampFx.highBeam, -22 - 30 * lampFx.highBeam)
    car.localToWorld(target.position)
    target.updateMatrixWorld()
    light.current.intensity = 140 + 520 * lampFx.highBeam
    light.current.distance = 60 + 90 * lampFx.highBeam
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
  const quality = useShowcase((s) => s.quality)
  const focus = useShowcase((s) => s.focus)
  return (
    <Canvas
      dpr={dpr}
      shadows="soft"
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: CRUISE_CAMERA.fov, near: 0.05, far: 2400, position: [-6, 3, 14] }}
      onPointerMissed={() => useShowcase.getState().setHovered(null)}
    >
      <PerformanceMonitor
        bounds={() => [45, 58]}
        onDecline={() => {
          // first drop resolution; once at ~1x, shed the expensive passes instead
          if (dpr <= 1) useShowcase.getState().setQuality('medium')
          setDpr((d) => Math.max(0.75, d - 0.25))
        }}
        onIncline={() => setDpr((d) => Math.min(Math.min(1.5, window.devicePixelRatio || 1), d + 0.25))}
      />
      <fog attach="fog" args={['#232842', 45, 520]} />
      <Suspense fallback={null}>
        <StudioEnvironment />
        <HighwayEnvironment />
        <Traffic />
        <GTRModel />
        <HeroCars />
        <CarHeadlightBeam />
        <ShadowLight />
        <Director />
        <EffectComposer multisampling={2} enableNormalPass={false}>
          {/* AO only while inspecting up close (engine bay, cockpit, wheel arches) where it reads the most */}
          {quality === 'high' && focus ? (
            <N8AO halfRes quality="performance" aoRadius={0.9} distanceFalloff={0.5} intensity={2.2} color="#06070b" />
          ) : (
            <></>
          )}
          <DepthOfField
            ref={(e: DepthOfFieldEffect | null) => {
              post.dof = e
            }}
            worldFocusRange={14}
            bokehScale={0}
            resolutionScale={0.5}
          />
          <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={0.6} radius={0.7} />
          <Vignette offset={0.28} darkness={0.62} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.08} />
        </EffectComposer>
      </Suspense>
      <PointerTracker />
    </Canvas>
  )
}

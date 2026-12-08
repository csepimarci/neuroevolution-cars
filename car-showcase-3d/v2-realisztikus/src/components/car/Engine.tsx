import { useMemo } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { getCarMaterials } from '../../three/materials'

function tube(points: [number, number, number][], radius: number, segments = 48) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  return new THREE.TubeGeometry(curve, segments, radius, 14, false)
}

function plaqueTexture() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 512, 128)
  g.addColorStop(0, '#d8dbe2')
  g.addColorStop(1, '#8d9099')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 128)
  ctx.fillStyle = '#0B0B0E'
  ctx.font = '700 40px "Space Grotesk", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('VR38DETT', 256, 56)
  ctx.font = '500 22px "JetBrains Mono", monospace'
  ctx.fillStyle = '#E60012'
  ctx.fillText('HAND ASSEMBLED // TAKUMI', 256, 96)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Twin-turbo V6 + engine bay internals (front-midship, behind the front axle). */
export function Engine() {
  const m = getCarMaterials()
  const parts = useMemo(() => {
    const block = new RoundedBoxGeometry(0.46, 0.34, 0.62, 3, 0.03)
    const bank = new RoundedBoxGeometry(0.2, 0.2, 0.6, 3, 0.03)
    const camCover = new RoundedBoxGeometry(0.17, 0.05, 0.58, 3, 0.02)
    const plenum = new RoundedBoxGeometry(0.26, 0.1, 0.5, 4, 0.04)
    const runner = new THREE.CylinderGeometry(0.024, 0.024, 0.16, 12)
    const turboScroll = new THREE.TorusGeometry(0.07, 0.04, 14, 32)
    const turboComp = new THREE.CylinderGeometry(0.062, 0.05, 0.09, 24)
    const intercooler = new THREE.BoxGeometry(1.2, 0.2, 0.06)
    const radiator = new THREE.BoxGeometry(1.25, 0.34, 0.05)
    const strutTower = new THREE.CylinderGeometry(0.075, 0.09, 0.12, 20)
    const brace = new THREE.CylinderGeometry(0.022, 0.022, 1.36, 16)
    brace.rotateZ(Math.PI / 2)
    const throttle = new THREE.CylinderGeometry(0.05, 0.05, 0.07, 20)
    throttle.rotateX(Math.PI / 2)
    const pipes = [
      // turbo → intercooler (both banks)
      tube([[-0.42, 0.5, -1.62], [-0.55, 0.42, -1.85], [-0.45, 0.4, -2.04]], 0.032),
      tube([[0.42, 0.5, -1.62], [0.55, 0.42, -1.85], [0.45, 0.4, -2.04]], 0.032),
      // intercooler → throttle body
      tube([[0.2, 0.42, -2.05], [0.25, 0.62, -1.9], [0.1, 0.76, -1.66], [0, 0.78, -1.58]], 0.036),
      tube([[-0.2, 0.42, -2.05], [-0.28, 0.66, -1.88], [-0.12, 0.79, -1.7], [-0.04, 0.78, -1.6]], 0.03),
      // coolant hoses
      tube([[0.3, 0.58, -1.92], [0.32, 0.62, -1.6], [0.18, 0.64, -1.5]], 0.018),
    ]
    const fan = new THREE.CylinderGeometry(0.15, 0.15, 0.03, 24)
    fan.rotateX(Math.PI / 2)
    const plaque = new THREE.PlaneGeometry(0.2, 0.05)
    return { block, bank, camCover, plenum, runner, turboScroll, turboComp, intercooler, radiator, strutTower, brace, throttle, pipes, fan, plaque, plaqueTex: plaqueTexture() }
  }, [])

  const runners = []
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      runners.push(
        <mesh
          key={`${s}-${i}`}
          geometry={parts.runner}
          material={m.engineRed}
          position={[s * 0.12, 0.74, -1.42 + i * 0.16]}
          rotation={[0, 0, s * 0.9]}
        />,
      )
    }
  }

  return (
    <group name="engine">
      {/* engine bay tub */}
      <mesh position={[0, 0.54, -1.42]} material={m.bayLiner}>
        <boxGeometry args={[1.62, 0.66, 1.3]} />
      </mesh>
      {/* block + heads */}
      <mesh geometry={parts.block} material={m.engineMetal} position={[0, 0.46, -1.26]} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.17, 0.64, -1.26]} rotation={[0, 0, -s * 0.52]}>
          <mesh geometry={parts.bank} material={m.engineMetal} />
          <mesh geometry={parts.camCover} material={m.engineRed} position={[0, 0.115, 0]} />
        </group>
      ))}
      {/* intake plenum + runners */}
      <mesh geometry={parts.plenum} material={m.engineRed} position={[0, 0.8, -1.26]} />
      {runners}
      <mesh geometry={parts.throttle} material={m.alloy} position={[0, 0.79, -1.55]} />
      <mesh geometry={parts.plaque} position={[0, 0.852, -1.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <meshStandardMaterial map={parts.plaqueTex} metalness={0.8} roughness={0.3} />
      </mesh>
      {/* twin IHI turbochargers */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.42, 0.5, -1.58]}>
          <mesh geometry={parts.turboScroll} material={m.titanium} rotation={[0, Math.PI / 2, 0]} />
          <mesh geometry={parts.turboComp} material={m.alloy} position={[s * 0.06, 0, 0]} rotation={[0, 0, Math.PI / 2]} />
        </group>
      ))}
      {parts.pipes.map((p, i) => (
        <mesh key={i} geometry={p} material={i === 4 ? m.rubber : m.alloy} />
      ))}
      {/* front-mount intercooler + radiator + fan */}
      <mesh geometry={parts.intercooler} material={m.alloy} position={[0, 0.4, -2.08]} />
      <mesh geometry={parts.radiator} material={m.engineMetal} position={[0, 0.55, -1.98]} rotation={[0.25, 0, 0]} />
      <mesh geometry={parts.fan} material={m.trim} position={[-0.25, 0.55, -1.93]} rotation={[0.25, 0, 0]} />
      <mesh geometry={parts.fan} material={m.trim} position={[0.25, 0.55, -1.93]} rotation={[0.25, 0, 0]} />
      {/* strut towers + carbon strut brace */}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={parts.strutTower} material={m.engineMetal} position={[s * 0.68, 0.78, -1.4]} />
      ))}
      <mesh geometry={parts.brace} material={m.carbonMatte} position={[0, 0.86, -1.4]} />
      {[-1, 1].map((s) => (
        <mesh key={`p${s}`} position={[s * 0.68, 0.85, -1.4]} material={m.alloy}>
          <cylinderGeometry args={[0.06, 0.06, 0.02, 20]} />
        </mesh>
      ))}
    </group>
  )
}

import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { MeshReflectorMaterial } from '@react-three/drei'
import { sim, useShowcase } from '../store'
import { createSkyMaterial, createWetRoughness } from '../three/sky'
import {
  createAsphaltTexture,
  createConcreteTexture,
  createRadialTexture,
  createWindowsTexture,
  mulberry32,
  ROAD,
} from '../three/textures'

const ROAD_LEN = 640
const ROAD_Z = -250 // centre of the road strip
const MEDIAN_X = -3.45
const OPP_X0 = -3.7
const OPP_X1 = OPP_X0 - (ROAD.x1 - ROAD.x0)

/** Extrude a 2D profile along -Z with UVs: u = metres / tile, v = profile parameter. */
function extrudeProfile(profile: [number, number][], length: number, tile: number) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const cum = [0]
  for (let i = 1; i < profile.length; i++) cum.push(cum[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]))
  const total = cum[cum.length - 1]
  const segs = 2
  for (let s = 0; s <= segs; s++) {
    const z = -(s / segs) * length
    profile.forEach(([x, y], i) => {
      pos.push(x, y, z)
      uv.push(-z / tile, cum[i] / total)
    })
  }
  const n = profile.length
  for (let s = 0; s < segs; s++) {
    for (let i = 0; i < n - 1; i++) {
      const a = s * n + i
      const b = (s + 1) * n + i
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function signTexture(lines: [string, string]) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 192
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#0b4a2e'
  ctx.fillRect(0, 0, 512, 192)
  ctx.strokeStyle = '#e8efe9'
  ctx.lineWidth = 6
  ctx.strokeRect(8, 8, 496, 176)
  ctx.fillStyle = '#f1f5f2'
  ctx.font = '700 46px "Inter", Arial, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(lines[0], 32, 82)
  ctx.font = '500 34px "Inter", Arial, sans-serif'
  ctx.fillStyle = '#cfe0d6'
  ctx.fillText(lines[1], 32, 142)
  ctx.font = '700 64px "Inter", Arial, sans-serif'
  ctx.fillStyle = '#f1f5f2'
  ctx.textAlign = 'right'
  ctx.fillText('↑', 480, 120)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

type V3 = [number, number, number]

/** One draw call for many identical static props (positions/rotations local to the parent). */
function StaticInstances({ items, children }: { items: { p: V3; r?: V3 }[]; children: React.ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const o = new THREE.Object3D()
    items.forEach((it, i) => {
      o.position.set(...it.p)
      o.rotation.set(...(it.r ?? [0, 0, 0]))
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [items])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} frustumCulled={false}>
      {children}
    </instancedMesh>
  )
}

function Sky() {
  const mat = useMemo(() => createSkyMaterial(), [])
  useFrame(() => {
    mat.uniforms.uTime.value = sim.time
  })
  return (
    <mesh material={mat} renderOrder={-10}>
      <sphereGeometry args={[950, 48, 32]} />
    </mesh>
  )
}

function Skyline() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const PERIOD = 240
  const COPIES = 4
  const PER_SIDE = 18
  const count = PER_SIDE * 2 * COPIES
  const tex = useMemo(() => {
    const t = createWindowsTexture()
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(2, 5)
    return t
  }, [])
  const group = useRef<THREE.Group>(null)
  const beacons = useRef<THREE.InstancedMesh>(null)
  const beaconMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2a1a').multiplyScalar(3), toneMapped: false, fog: false }),
    [],
  )
  const [beaconCount, setBeaconCount] = useState(0)
  const beaconTops = useRef<THREE.Vector3[]>([])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const rand = mulberry32(99)
    const m4 = new THREE.Matrix4()
    const c = new THREE.Color()
    let k = 0
    const blocks: [number, number, number, number, number, number][] = []
    for (const side of [-1, 1]) {
      for (let i = 0; i < PER_SIDE; i++) {
        const x = side * (150 + rand() * 230)
        const z = -(i / PER_SIDE) * PERIOD - rand() * 10
        const w = 14 + rand() * 30
        const d = 14 + rand() * 30
        const h = 25 + rand() * rand() * 170
        blocks.push([x, z, w, d, h, 0.6 + rand() * 0.6])
      }
    }
    for (let copy = 0; copy < COPIES; copy++) {
      for (const [x, z, w, d, h, l] of blocks) {
        m4.compose(new THREE.Vector3(x, h / 2 - 2, z - copy * PERIOD + PERIOD), new THREE.Quaternion(), new THREE.Vector3(w, h, d))
        mesh.setMatrixAt(k, m4)
        mesh.setColorAt(k, c.setRGB(l, l * 0.96, l * 0.92))
        k++
      }
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    // red aviation-warning lamps on the rooftops of the towers
    const tops: THREE.Vector3[] = []
    for (let copy = 0; copy < COPIES; copy++)
      for (const [x, z, , , h] of blocks) if (h > 80) tops.push(new THREE.Vector3(x, h - 1.4, z - copy * PERIOD + PERIOD))
    beaconTops.current = tops
    setBeaconCount(tops.length)
  }, [])

  useLayoutEffect(() => {
    const b = beacons.current
    if (!b) return
    const m4 = new THREE.Matrix4()
    beaconTops.current.forEach((p, i) => {
      m4.compose(p, new THREE.Quaternion(), new THREE.Vector3(1.3, 1.3, 1.3))
      b.setMatrixAt(i, m4)
    })
    b.instanceMatrix.needsUpdate = true
  }, [beaconCount])

  useFrame(() => {
    if (group.current) group.current.position.z = (sim.travel * 0.98) % PERIOD
    // slow, soft blink like real obstruction lights
    const p = (sim.time * 0.75) % 1
    beaconMat.color.setRGB(1, 0.16, 0.1).multiplyScalar(0.25 + 3.2 * Math.max(0, Math.sin(p * Math.PI * 2)) ** 3)
  })

  return (
    <group ref={group}>
      <instancedMesh ref={ref} args={[undefined, undefined, count]}>
        <boxGeometry />
        <meshStandardMaterial color="#07080d" emissive="#ffd9a8" emissiveMap={tex} emissiveIntensity={0.55} roughness={0.85} metalness={0.15} />
      </instancedMesh>
      {beaconCount > 0 && (
        <instancedMesh ref={beacons} args={[undefined, undefined, beaconCount]} material={beaconMat} frustumCulled={false}>
          <sphereGeometry args={[1, 8, 6]} />
        </instancedMesh>
      )}
    </group>
  )
}

function SpeedLines() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const N = 170
  const data = useMemo(() => {
    const rand = mulberry32(5)
    return Array.from({ length: N }, () => ({
      x: -6 + rand() * 22,
      y: 0.15 + rand() * 5,
      z: -90 + rand() * 110,
      k: 0.8 + rand() * 0.8,
    }))
  }, [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const mesh = ref.current
    if (!mesh) return
    const ts = sim.timeScale
    data.forEach((p, i) => {
      // keep a clear tube around the car so lines never cross the hero
      p.z += sim.speed * 1.25 * p.k * ts * dt
      if (p.z > 20) p.z -= 110
      const nearCar = Math.abs(p.x - sim.carX) < 1.6 && p.y < 1.8
      dummy.position.set(nearCar ? p.x + Math.sign(p.x - sim.carX || 1) * 2 : p.x, p.y, p.z)
      dummy.scale.set(1, 1, 0.4 + 2.6 * ts * p.k)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    ;(mesh.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.2 * ts
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <boxGeometry args={[0.012, 0.012, 1.4]} />
      <meshBasicMaterial color="#dfe8ff" transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  )
}

/** Twilight multi-lane highway: asphalt, barriers, gantries with moving light pools, skyline, speed lines. */
export function HighwayEnvironment() {
  const asphalt = useMemo(() => {
    const t = createAsphaltTexture()
    t.repeat.set(1, ROAD_LEN / ROAD.tile)
    return t
  }, [])
  const asphaltOpp = useMemo(() => {
    const t = asphalt.clone()
    t.needsUpdate = true
    return t
  }, [asphalt])
  const concrete = useMemo(() => {
    const t = createConcreteTexture()
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  }, [])
  const wetRough = useMemo(() => {
    const t = createWetRoughness(ROAD.x0, ROAD.x1, ROAD.tile, ROAD.lanes)
    t.repeat.set(1, ROAD_LEN / ROAD.tile)
    return t
  }, [])
  const quality = useShowcase((s) => s.quality)
  const poolCool = useMemo(() => createRadialTexture('rgba(190,215,255,0.55)'), [])
  const poolWarm = useMemo(() => createRadialTexture('rgba(255,205,150,0.5)'), [])
  const flare = useMemo(() => createRadialTexture('rgba(255,240,220,1)'), [])

  const geo = useMemo(() => {
    const jersey: [number, number][] = [
      [-0.32, 0],
      [-0.28, 0.08],
      [-0.12, 0.3],
      [-0.09, 0.86],
      [0.09, 0.86],
      [0.12, 0.3],
      [0.28, 0.08],
      [0.32, 0],
    ]
    const barrier = extrudeProfile(jersey, ROAD_LEN, 8)
    barrier.translate(0, 0, -ROAD_Z * 0 + 90)
    return { barrier }
  }, [])

  const roadGroup = useRef<THREE.Group>(null)
  const gantries = useRef<THREE.Group>(null)
  const posts = useRef<THREE.Group>(null)
  const studs = useRef<THREE.Group>(null)
  const lights = useRef<(THREE.PointLight | null)[]>([])

  const GANTRY_GAP = 85
  const gantryCount = 6
  const studItems = useMemo(() => {
    const zs = Array.from({ length: 34 }, (_, i) => -i * 12 + 40)
    return {
      white: zs.flatMap((z) => [1.8, 5.4].map((x) => ({ p: [x, 0.02, z] as V3 }))),
      red: zs.flatMap((z) => [-1.85, 9.05].map((x) => ({ p: [x, 0.02, z] as V3 }))),
      amber: zs.flatMap((z) => [MEDIAN_X, ROAD.x1 + 0.4].map((x) => ({ p: [x, 0.88, z] as V3 }))),
    }
  }, [])
  const diagItems = useMemo(
    () =>
      Array.from({ length: gantryCount }, (_, i) => -i * GANTRY_GAP + 30).flatMap((z) =>
        Array.from({ length: 12 }, (_, k) => ({ p: [MEDIAN_X + 0.6 + k * 1.25, 7.02, z] as V3, r: [0, 0, k % 2 ? 0.7 : -0.7] as V3 })),
      ),
    [],
  )
  const POST_GAP = 42
  const STUD_GAP = 12

  useFrame(() => {
    const d = sim.travel
    asphalt.offset.y = (d / ROAD.tile) % 1
    asphaltOpp.offset.y = (d / ROAD.tile) % 1
    wetRough.offset.y = (d / ROAD.tile) % 1
    concrete.offset.x = (d / 8) % 1
    if (gantries.current) gantries.current.position.z = d % (GANTRY_GAP * 2)
    if (posts.current) posts.current.position.z = d % POST_GAP
    if (studs.current) studs.current.position.z = d % STUD_GAP
    // pooled lights snap to the two gantries closest to the car and swell as they pass overhead
    const g = d % (GANTRY_GAP * 2)
    const zs = Array.from({ length: gantryCount }, (_, i) => g - i * GANTRY_GAP + 30).sort((a, b) => Math.abs(a + 10) - Math.abs(b + 10))
    lights.current.forEach((l, k) => {
      if (!l) return
      const z = zs[k]
      l.position.set(sim.carX, 6.0, z)
      l.intensity = 70 * THREE.MathUtils.clamp(1 - Math.abs(z) / 60, 0.1, 1)
    })
  })

  const signs = useMemo(
    () => [signTexture(['BAYSHORE RT', 'Daikoku JCT  4 km']), signTexture(['C1 LOOP', 'Shibaura  7 km'])],
    [],
  )

  const roadW = ROAD.x1 - ROAD.x0
  const roadCX = (ROAD.x0 + ROAD.x1) / 2
  const oppCX = (OPP_X0 + OPP_X1) / 2

  return (
    <group>
      <Sky />
      <Skyline />
      <hemisphereLight args={['#2c3a66', '#0d0a0c', 0.32]} />
      <directionalLight position={[-30, 12, -80]} intensity={0.5} color="#ff9a68" />
      <directionalLight position={[20, 40, 30]} intensity={0.4} color="#8fa8ff" />

      {/* ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, -200]}>
        <planeGeometry args={[1400, 1400]} />
        <meshStandardMaterial color="#07080b" roughness={1} />
      </mesh>

      <group ref={roadGroup}>
        {/* main carriageway */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[roadCX, 0, ROAD_Z]} receiveShadow>
          <planeGeometry args={[roadW, ROAD_LEN]} />
          {quality === 'high' ? (
            // wet asphalt after rain: real (blurred, roughness-modulated) reflections
            <MeshReflectorMaterial
              map={asphalt}
              roughnessMap={wetRough}
              roughness={0.9}
              metalness={0.1}
              color="#6c6e77"
              envMapIntensity={0.22}
              resolution={256}
              blur={[160, 600]}
              mixBlur={1.6}
              mixStrength={0.5}
              mixContrast={1.0}
              mirror={0}
              depthScale={1.1}
              minDepthThreshold={0.5}
              maxDepthThreshold={1.6}
            />
          ) : (
            <meshStandardMaterial map={asphalt} roughnessMap={wetRough} roughness={0.8} metalness={0.05} envMapIntensity={0.35} color="#74767e" />
          )}
        </mesh>
        {/* opposite carriageway (mirrored) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[oppCX, 0, ROAD_Z]} scale={[-1, 1, 1]}>
          <planeGeometry args={[roadW, ROAD_LEN]} />
          <meshStandardMaterial map={asphaltOpp} roughnessMap={wetRough} roughness={0.82} metalness={0.05} envMapIntensity={0.35} color="#6c6e76" />
        </mesh>
        {/* barriers */}
        {[MEDIAN_X, ROAD.x1 + 0.4, OPP_X1 - 0.4].map((x) => (
          <mesh key={x} geometry={geo.barrier} position={[x, 0, 0]}>
            <meshStandardMaterial map={concrete} roughness={0.9} color="#7c7d84" envMapIntensity={0.5} />
          </mesh>
        ))}
      </group>

      {/* reflective studs on lane lines + barrier reflectors (instanced) */}
      <group ref={studs}>
        <StaticInstances items={studItems.white}>
          <boxGeometry args={[0.1, 0.03, 0.14]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </StaticInstances>
        <StaticInstances items={studItems.red}>
          <boxGeometry args={[0.1, 0.03, 0.14]} />
          <meshBasicMaterial color="#ff2a2a" toneMapped={false} />
        </StaticInstances>
        <StaticInstances items={studItems.amber}>
          <boxGeometry args={[0.08, 0.05, 0.08]} />
          <meshBasicMaterial color="#ffb347" toneMapped={false} />
        </StaticInstances>
      </group>

      {/* median lamp posts with warm light pools */}
      <group ref={posts}>
        {Array.from({ length: 9 }, (_, i) => -i * POST_GAP + 30).map((z) => (
          <group key={z} position={[MEDIAN_X, 0, z]}>
            <mesh position={[0, 5.5, 0]}>
              <cylinderGeometry args={[0.08, 0.12, 11, 10]} />
              <meshStandardMaterial color="#3b3d44" metalness={0.8} roughness={0.4} />
            </mesh>
            {[-1, 1].map((s) => (
              <group key={s}>
                <mesh position={[s * 1.4, 10.9, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.05, 0.05, 2.8, 8]} />
                  <meshStandardMaterial color="#3b3d44" metalness={0.8} roughness={0.4} />
                </mesh>
                <mesh position={[s * 2.7, 10.8, 0]}>
                  <boxGeometry args={[0.7, 0.12, 0.3]} />
                  <meshBasicMaterial color="#ffd7a0" toneMapped={false} />
                </mesh>
                <mesh position={[s * 3.6, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[11, 15]} />
                  <meshBasicMaterial map={poolWarm} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.16} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>

      {/* overhead gantries with moving pools of light */}
      <group ref={gantries}>
        <StaticInstances items={diagItems}>
          <boxGeometry args={[0.05, 0.9, 0.05]} />
          <meshStandardMaterial color="#3a3d45" metalness={0.8} roughness={0.35} />
        </StaticInstances>
        {Array.from({ length: gantryCount }, (_, i) => -i * GANTRY_GAP + 30).map((z, i) => (
          <group key={z} position={[0, 0, z]}>
            {[MEDIAN_X, ROAD.x1 + 0.4].map((x) => (
              <mesh key={x} position={[x, 3.7, 0]}>
                <boxGeometry args={[0.35, 7.4, 0.35]} />
                <meshStandardMaterial color="#2c2e35" metalness={0.7} roughness={0.45} />
              </mesh>
            ))}
            {[6.7, 7.35].map((y) => (
              <mesh key={y} position={[(MEDIAN_X + ROAD.x1 + 0.4) / 2, y, 0]}>
                <boxGeometry args={[ROAD.x1 + 0.4 - MEDIAN_X, 0.14, 0.14]} />
                <meshStandardMaterial color="#3a3d45" metalness={0.8} roughness={0.35} />
              </mesh>
            ))}
            {ROAD.lanes.map((x) => (
              <group key={x}>
                <mesh position={[x, 6.55, 0]}>
                  <boxGeometry args={[1.1, 0.1, 0.4]} />
                  <meshBasicMaterial color="#e8f0ff" toneMapped={false} />
                </mesh>
                <mesh position={[x, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[7, 13]} />
                  <meshBasicMaterial map={poolCool} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.32} />
                </mesh>
              </group>
            ))}
            {/* parity-stable signage (gantry group wraps every 2 gantries) */}
            <mesh position={[i % 2 === 0 ? 5.4 : 1.2, 8.4, 0.12]}>
              <planeGeometry args={[4.2, 1.6]} />
              <meshStandardMaterial map={signs[i % 2]} emissive="#ffffff" emissiveMap={signs[i % 2]} emissiveIntensity={0.35} roughness={0.6} side={THREE.DoubleSide} />
            </mesh>
            {/* lamps flares */}
            {ROAD.lanes.map((x) => (
              <sprite key={`f${x}`} position={[x, 6.45, 0.1]} scale={[2.2, 1.2, 1]}>
                <spriteMaterial map={flare} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.5} toneMapped={false} />
              </sprite>
            ))}
          </group>
        ))}
      </group>

      {/* two pooled lights follow the gantries nearest the car */}
      {[0, 1].map((k) => (
        <pointLight
          key={k}
          ref={(l) => {
            lights.current[k] = l
          }}
          intensity={60}
          distance={34}
          decay={1.6}
          color="#dbe6ff"
        />
      ))}
      <SpeedLines />
    </group>
  )
}

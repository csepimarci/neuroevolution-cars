import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { CRUISE_SPEED_KMH } from '../data/carSpecs'
import { sim, useShowcase } from '../store'
import { createRadialTexture, mulberry32 } from '../three/textures'

type Kind = 'sedan' | 'coupe' | 'suv'

const SPECS: Record<Kind, { L: number; W: number; y0: number; h: number; cabL: number; cabH: number; cabZ: number; cabW: number; r: number }> = {
  sedan: { L: 4.7, W: 1.82, y0: 0.24, h: 0.62, cabL: 2.5, cabH: 0.5, cabZ: 0.15, cabW: 1.56, r: 0.33 },
  coupe: { L: 4.45, W: 1.84, y0: 0.22, h: 0.56, cabL: 2.0, cabH: 0.44, cabZ: 0.3, cabW: 1.5, r: 0.33 },
  suv: { L: 4.8, W: 1.92, y0: 0.32, h: 0.84, cabL: 2.9, cabH: 0.66, cabZ: 0.2, cabW: 1.7, r: 0.37 },
}
const COLORS = ['#5b6470', '#7d7f86', '#2d3a4a', '#4a2f33', '#3c4a3e', '#8c8577', '#24262b', '#a9adb5', '#40454f', '#6b5a4a']
const KINDS: Kind[] = ['sedan', 'coupe', 'suv', 'sedan', 'suv', 'coupe', 'sedan', 'sedan', 'suv', 'coupe']

/** Lane centres (world x). The GT-R cruises in the middle lane and passes on the left. */
export const LANE = { fast: 0, home: 3.6, slow: 7.2 }
const GTR_LEN = 4.71
const CRUISE = CRUISE_SPEED_KMH / 3.6

interface Vehicle {
  group: THREE.Group
  paint: THREE.MeshPhysicalMaterial
  lane: number
  /** preferred speed (m/s) */
  cruise: number
  /** current speed after car-following (m/s) */
  speed: number
  z: number
  len: number
  wheels: THREE.Object3D[]
  r: number
}

let shared: ReturnType<typeof buildShared> | null = null
function buildShared() {
  const geos = {} as Record<Kind, { body: THREE.BufferGeometry; cabin: THREE.BufferGeometry; roof: THREE.BufferGeometry }>
  for (const k of Object.keys(SPECS) as Kind[]) {
    const s = SPECS[k]
    geos[k] = {
      body: new RoundedBoxGeometry(s.W, s.h, s.L, 4, 0.16),
      cabin: new RoundedBoxGeometry(s.cabW, s.cabH, s.cabL, 4, 0.14),
      roof: new RoundedBoxGeometry(s.cabW - 0.1, 0.04, s.cabL - 0.55, 2, 0.02),
    }
  }
  const wheel = new THREE.CylinderGeometry(1, 1, 0.24, 20)
  wheel.rotateZ(Math.PI / 2)
  const lamp = new RoundedBoxGeometry(0.42, 0.09, 0.05, 2, 0.02)
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0a0d12', roughness: 0.05, metalness: 0.5, clearcoat: 1 })
  const tyre = new THREE.MeshStandardMaterial({ color: '#111113', roughness: 0.9 })
  const head = new THREE.MeshBasicMaterial({ color: '#f4f6ff', toneMapped: false })
  const tail = new THREE.MeshBasicMaterial({ color: '#ff1a1a', toneMapped: false })
  const glowTail = createRadialTexture('rgba(255,40,40,0.9)')
  const glowHead = createRadialTexture('rgba(240,245,255,1)')
  return { geos, wheel, lamp, glass, tyre, head, tail, glowTail, glowHead }
}

function makeVehicle(kind: Kind, color: string) {
  const S = (shared ??= buildShared())
  const s = SPECS[kind]
  const g = new THREE.Group()
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.75, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 })
  const body = new THREE.Mesh(S.geos[kind].body, paint)
  body.position.y = s.y0 + s.h / 2
  g.add(body)
  const cabin = new THREE.Mesh(S.geos[kind].cabin, S.glass)
  cabin.position.set(0, s.y0 + s.h + s.cabH / 2 - 0.08, s.cabZ)
  g.add(cabin)
  const roof = new THREE.Mesh(S.geos[kind].roof, paint)
  roof.position.set(0, s.y0 + s.h + s.cabH - 0.07, s.cabZ)
  g.add(roof)
  const wheels: THREE.Object3D[] = []
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const w = new THREE.Mesh(S.wheel, S.tyre)
      w.scale.set(1, s.r, s.r)
      w.position.set(x * (s.W / 2 - 0.1), s.r, z * (s.L / 2 - 0.85))
      g.add(w)
      wheels.push(w)
    }
  }
  // lamps: front faces -Z, rear faces +Z
  const ly = s.y0 + s.h * 0.72
  for (const x of [-1, 1]) {
    const hl = new THREE.Mesh(S.lamp, S.head)
    hl.position.set(x * (s.W / 2 - 0.3), ly, -s.L / 2 + 0.02)
    g.add(hl)
    const tl = new THREE.Mesh(S.lamp, S.tail)
    tl.position.set(x * (s.W / 2 - 0.28), ly + 0.04, s.L / 2 - 0.02)
    g.add(tl)
    const tg = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.glowTail, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }))
    tg.position.set(x * (s.W / 2 - 0.28), ly + 0.04, s.L / 2 + 0.08)
    tg.scale.setScalar(0.9)
    g.add(tg)
    const hg = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.glowHead, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9 }))
    hg.position.set(x * (s.W / 2 - 0.3), ly, -s.L / 2 - 0.1)
    hg.scale.setScalar(1.4)
    g.add(hg)
  }
  return { group: g, paint, wheels, r: s.r, len: s.L }
}

/** Bumper-to-bumper gap between a car behind (larger z) and one ahead (smaller z). */
const gapBetween = (zBehind: number, lenBehind: number, zAhead: number, lenAhead: number) =>
  zBehind - zAhead - (lenBehind + lenAhead) / 2

/** Smooth lane-change profile: cosine ease, so lateral velocity and acceleration start and end at zero. */
const LANE_CHANGE_TIME = 3.2 // scaled seconds

/**
 * Traffic + GT-R driving model.
 *
 * World frame: the GT-R stays at z = 0 and the world scrolls toward +Z, so a
 * car's z changes by (gtrSpeed − carSpeed). Each lane runs a simple
 * car-following rule (approach the leader's speed as the gap closes, never
 * closer than a hard minimum), which removes the cars-driving-through-each-other
 * bug. The GT-R itself is part of that model: it is a leader for traffic behind
 * it, and it follows whatever is ahead of it.
 *
 * Overtaking: the GT-R cruises in the middle lane. When a slower car gets close
 * ahead and the fast lane is clear, it eases into the fast lane, passes, and
 * eases back once the middle lane is clear behind and ahead.
 */
export function Traffic() {
  const rand = useMemo(() => mulberry32(1234), [])
  const OPP_LANES = [-6.9, -10.5, -14.1]

  const state = useMemo(
    () => ({ from: LANE.home, to: LANE.home, t: 1, passTimer: 0, cooldown: 2 }),
    [],
  )

  const { same, opp } = useMemo(() => {
    const same: Vehicle[] = []
    const lanes = [LANE.home, LANE.slow, LANE.home, LANE.slow, LANE.fast]
    for (let i = 0; i < 10; i++) {
      const base = makeVehicle(KINDS[i % KINDS.length], COLORS[i % COLORS.length])
      const z = -230 + i * 26 + rand() * 6
      let lane = lanes[i % lanes.length]
      // keep the GT-R's own surroundings clear at start-up
      if (z > -25 && z < 20 && lane !== LANE.slow) lane = LANE.slow
      const cruise = (lane === LANE.fast ? 112 : 92) / 3.6 + rand() * (22 / 3.6)
      same.push({ ...base, lane, cruise, speed: cruise, z })
    }
    const opp: Vehicle[] = []
    for (let i = 0; i < 7; i++) {
      const base = makeVehicle(KINDS[(i + 3) % KINDS.length], COLORS[(i + 5) % COLORS.length])
      base.group.rotation.y = Math.PI
      const sp = (100 + rand() * 30) / 3.6
      opp.push({ ...base, lane: OPP_LANES[i % 3], cruise: sp, speed: sp, z: -420 + i * 70 })
    }
    if (import.meta.env.DEV) (window as unknown as { __traffic: Vehicle[] }).__traffic = same
    return { same, opp }
  }, [rand])

  const laneOccupiedByGtr = (lane: number) => Math.abs(sim.carX - lane) < 2.7

  /** Is a lane free of traffic in the window [zAhead, zBehind] (relative to the GT-R at z = 0)? */
  const laneClear = (lane: number, zAhead: number, zBehind: number) =>
    !same.some((v) => v.lane === lane && v.z + v.len / 2 > zAhead && v.z - v.len / 2 < zBehind)

  /** nearest traffic car ahead of the GT-R in a lane */
  const leaderIn = (lane: number) => {
    let best: Vehicle | null = null
    for (const v of same) if (v.lane === lane && v.z < 0 && (!best || v.z > best.z)) best = v
    return best
  }

  const respawn = (v: Vehicle) => {
    const r = rand()
    const lane = r < 0.08 ? LANE.fast : r < 0.56 ? LANE.home : LANE.slow
    // spawn behind the rear-most car of that lane (far ahead of the GT-R) with a safe gap
    let minZ = -160
    for (const o of same) if (o !== v && o.lane === lane) minZ = Math.min(minZ, o.z)
    v.lane = lane
    v.z = Math.min(-175 - rand() * 40, minZ - 28 - rand() * 30)
    v.cruise = (lane === LANE.fast ? 112 : 90) / 3.6 + rand() * (24 / 3.6)
    v.speed = v.cruise
    v.paint.color.set(COLORS[Math.floor(rand() * COLORS.length)])
  }

  useFrame((clock, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const ts = sim.timeScale
    const sdt = dt * ts // scaled (in-world) seconds
    const focused = useShowcase.getState().focus !== null

    // ------------------------------------------------------------------
    // 1. GT-R lane planner
    // ------------------------------------------------------------------
    const changing = state.t < 1
    const inFast = !changing && state.to === LANE.fast
    state.cooldown = Math.max(0, state.cooldown - sdt)
    if (!changing && state.cooldown === 0) {
      if (!inFast) {
        const lead = leaderIn(LANE.home)
        const gap = lead ? gapBetween(0, GTR_LEN, lead.z, lead.len) : Infinity
        const closing = lead ? lead.speed < CRUISE - 1 : false
        // start the pass early enough to be smooth; don't start new manoeuvres while inspecting
        if (!focused && lead && closing && gap < 48 && laneClear(LANE.fast, -38, 16)) {
          state.from = LANE.home
          state.to = LANE.fast
          state.t = 0
          state.passTimer = 0
        }
      } else {
        state.passTimer += sdt
        // return once the middle lane is clear well ahead and behind
        if (state.passTimer > 1.2 && laneClear(LANE.home, -34, 12)) {
          state.from = LANE.fast
          state.to = LANE.home
          state.t = 0
          state.cooldown = LANE_CHANGE_TIME + 2.8 // settle in the middle lane before the next pass
        }
      }
    }
    if (state.t < 1) {
      state.t = Math.min(1, state.t + sdt / LANE_CHANGE_TIME)
    }
    {
      const k = state.t
      const span = state.to - state.from
      sim.carX = state.from + span * (0.5 - 0.5 * Math.cos(Math.PI * k))
      // derivatives w.r.t. scaled time (used for yaw / body roll)
      sim.carVX = state.t < 1 ? span * 0.5 * Math.PI * Math.sin(Math.PI * k) / LANE_CHANGE_TIME : 0
      sim.carAX = state.t < 1 ? (span * 0.5 * Math.PI * Math.PI * Math.cos(Math.PI * k)) / (LANE_CHANGE_TIME * LANE_CHANGE_TIME) : 0
      sim.laneState = state.t < 1 ? 'changing' : state.to === LANE.fast ? 'passing' : 'home'
    }

    // ------------------------------------------------------------------
    // 2. GT-R longitudinal: follow anything ahead in the lane(s) it occupies
    // ------------------------------------------------------------------
    let target = CRUISE + Math.sin(sim.time * 0.4) * 0.35
    for (const lane of [LANE.fast, LANE.home, LANE.slow]) {
      if (!laneOccupiedByGtr(lane)) continue
      const lead = leaderIn(lane)
      if (!lead) continue
      const gap = gapBetween(0, GTR_LEN, lead.z, lead.len)
      if (gap < 34) target = Math.min(target, lead.speed + Math.max(0, gap - 12) * 0.45)
    }
    sim.speedTarget = target
    sim.speed = THREE.MathUtils.damp(sim.speed, target, target < sim.speed ? 1.6 : 0.6, sdt)

    // ------------------------------------------------------------------
    // 3. Traffic car-following, lane by lane (ahead = smaller z)
    // ------------------------------------------------------------------
    for (const lane of [LANE.fast, LANE.home, LANE.slow]) {
      const inLane = same.filter((v) => v.lane === lane).sort((a, b) => a.z - b.z)
      // the GT-R is an obstacle in every lane it currently overlaps
      const gtrHere = laneOccupiedByGtr(lane)
      for (let i = 0; i < inLane.length; i++) {
        const v = inLane[i]
        let leadZ = -Infinity
        let leadLen = 0
        let leadSpeed = Infinity
        if (i > 0) {
          leadZ = inLane[i - 1].z
          leadLen = inLane[i - 1].len
          leadSpeed = inLane[i - 1].speed
        }
        if (gtrHere && v.z > 0 && 0 > leadZ) {
          leadZ = 0
          leadLen = GTR_LEN
          leadSpeed = sim.speed
        }
        let want = v.cruise
        if (leadZ > -Infinity) {
          const gap = gapBetween(v.z, v.len, leadZ, leadLen)
          if (gap < 30) want = Math.min(want, leadSpeed + Math.max(0, gap - 9) * 0.35)
        }
        v.speed = THREE.MathUtils.damp(v.speed, want, want < v.speed ? 2.2 : 0.5, sdt)
        v.z += (sim.speed - v.speed) * sdt
        // hard constraint – never interpenetrate, whatever the frame time
        if (leadZ > -Infinity) {
          const minZ = leadZ + (leadLen + v.len) / 2 + 4
          if (v.z < minZ) v.z = minZ
        }
      }
      // cars ahead of the GT-R in its lane must never be driven into
      if (gtrHere) {
        const lead = inLane.filter((v) => v.z < 0).pop()
        if (lead) {
          const maxZ = -((GTR_LEN + lead.len) / 2 + 3)
          if (lead.z > maxZ) lead.z = maxZ
        }
      }
    }

    // recycle cars that dropped far behind
    for (const v of same) if (v.z > 52) respawn(v)

    const t = clock.clock.elapsedTime
    for (const v of same) {
      v.group.position.set(v.lane + Math.sin(t * 0.3 + v.cruise) * 0.1, 0, v.z)
      for (const w of v.wheels) w.rotation.x -= (v.speed * sdt) / v.r
    }

    // oncoming carriageway
    for (const v of opp) {
      v.z += (sim.speed + v.speed) * sdt
      if (v.z > 70) {
        v.z = -460 - rand() * 160
        v.lane = OPP_LANES[Math.floor(rand() * OPP_LANES.length)]
        v.paint.color.set(COLORS[Math.floor(rand() * COLORS.length)])
      }
      v.group.position.set(v.lane, 0, v.z)
    }
  })

  return (
    <group>
      {same.map((v, i) => (
        <primitive key={`s${i}`} object={v.group} />
      ))}
      {opp.map((v, i) => (
        <primitive key={`o${i}`} object={v.group} />
      ))}
    </group>
  )
}

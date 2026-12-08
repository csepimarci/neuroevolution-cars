import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import type { HeroId } from '../data/cars'
import { HERO_CARS, HERO_MAP } from '../data/cars'
import { heroKin, sim, useShowcase } from '../store'
import { mulberry32 } from '../three/textures'
import { makeVehicleVisual, setVehicleLamps, VEHICLE_LENGTH, type VehicleKind, type VehicleVisual } from '../three/vehicleGeometry'

/**
 * Microscopic traffic model.
 *
 *  • Longitudinal: Intelligent Driver Model (Treiber et al.) for every vehicle,
 *    the GT-R included, with a perception horizon so drivers don't react to
 *    cars far beyond what they would actually notice at night.
 *  • Lateral: MOBIL lane-change model (incentive + safety criterion) with a
 *    European keep-right bias and politeness. Drivers signal first, re-check
 *    safety, then perform a minimum-jerk (quintic) lane change.
 *  • Brake lights follow the actual deceleration; indicators blink at ~1.5 Hz
 *    in simulated time.
 *
 * Hero cars (GT-R, MX-5, C8, Mustang) are ordinary agents in the same
 * model. World frame: the ACTIVE hero stays at z = 0 and the world scrolls
 * toward +Z, so a vehicle's z changes by (v_active − v) · dt. Ahead = smaller z.
 * Switching car re-bases every z by the new hero's offset (and tells the
 * camera), so nothing jumps: the camera simply glides along the road to it,
 * and the new car sprints past the one we were following.
 */

export const LANE_X = [0, 3.6, 7.2] as const
const EGO_HOME = 1
const CRUISE = HERO_MAP.gtr.cruiseKmh / 3.6
/** where idle heroes like to sit relative to the active one (ahead < 0 < behind) */
const IDLE_SLOTS = [-46, 38, -96, 70]
const KMH = 1 / 3.6

const COLORS = ['#5b6470', '#7d7f86', '#2d3a4a', '#4a2f33', '#3c4a3e', '#8c8577', '#24262b', '#a9adb5', '#40454f', '#6b5a4a', '#1f2c45', '#e6e6e3', '#5c1f22']
const FLEET: VehicleKind[] = ['sedan', 'suv', 'hatch', 'truck', 'wagon', 'sedan', 'suv', 'van', 'sedan', 'hatch', 'truck', 'wagon']
const ONCOMING: VehicleKind[] = ['sedan', 'suv', 'truck', 'hatch', 'wagon', 'sedan', 'van', 'suv']
const OPP_LANES = [-6.9, -10.5, -14.1]

export interface Agent {
  /** true for the hero the camera follows (z = 0 reference) */
  ego: boolean
  hero: HeroId | null
  cruise: number
  slot: number
  /** sprint state when the camera hands over: rival to pass and time left */
  sprintT: number
  rival: Agent | null
  /** being overtaken by the sprinting hero: pulls over assertively */
  yielding: boolean
  baseAMax: number
  kind: VehicleKind
  vis: VehicleVisual | null
  len: number
  active: boolean
  z: number
  v: number
  a: number
  v0: number
  aMax: number
  b: number
  T: number
  s0: number
  /** MOBIL politeness, threshold, keep-right bias */
  p: number
  th: number
  bias: number
  lane: number
  from: number
  lcT: number
  lcDur: number
  sigDir: -1 | 0 | 1
  sigT: number
  sigNeed: number
  cool: number
  evalT: number
  x: number
  vx: number
  ax: number
  brake: number
  brakeHold: number
  blink: number
  wob: number
  allowed: number[]
  respawnT: number
}

/** read-only handle for other modules (audio pass-bys, dev tests) */
export const trafficState = { agents: [] as Agent[], corrections: 0, laneChanges: 0 }
if (import.meta.env.DEV) (window as unknown as { __traffic: typeof trafficState }).__traffic = trafficState

const smooth = (e0: number, e1: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}
/** minimum-jerk lateral profile and its derivatives (per unit t) */
const q = (t: number) => t * t * t * (10 - 15 * t + 6 * t * t)
const dq = (t: number) => 30 * t * t * (1 - t) * (1 - t)
const ddq = (t: number) => 60 * t - 180 * t * t + 120 * t * t * t

const B_SAFE = 3.2

function idm(a: Agent, gap: number, vLead: number, v = a.v, v0 = a.v0) {
  const free = v <= v0 ? a.aMax * (1 - Math.pow(v / v0, 4)) : -Math.min(a.b, 0.5 * (v - v0))
  if (!Number.isFinite(gap)) return free
  // perception horizon: interaction fades in between 170 m and 110 m
  const w = 1 - smooth(110, 170, gap)
  const sStar = a.s0 + Math.max(0, v * a.T + (v * (v - vLead)) / (2 * Math.sqrt(a.aMax * a.b)))
  const g = Math.max(gap, 0.25)
  return Math.max(-9, free - a.aMax * (sStar / g) * (sStar / g) * w)
}

export function Traffic() {
  const rand = useMemo(() => mulberry32(4242), [])

  const world = useMemo(() => {
    const mk = (kind: VehicleKind, hero: HeroId | null): Agent => {
      const ego = hero !== null
      const car = hero ? HERO_MAP[hero] : null
      return {
      ego: hero === 'gtr',
      hero,
      cruise: car ? car.cruiseKmh * KMH : CRUISE,
      slot: 0,
      sprintT: 0,
      rival: null,
      yielding: false,
      baseAMax: 2.4,
      kind,
      vis: ego ? null : makeVehicleVisual(kind, COLORS[Math.floor(rand() * COLORS.length)]),
      len: car ? car.length : VEHICLE_LENGTH[kind],
      active: ego,
      z: 0,
      v: CRUISE,
      a: 0,
      v0: CRUISE,
      aMax: ego ? 2.4 : kind === 'truck' ? 0.75 : 1.4 + rand() * 0.6,
      b: ego ? 2.8 : kind === 'truck' ? 1.6 : 2.2,
      T: ego ? 1.1 : kind === 'truck' ? 1.8 : 1.2 + rand() * 0.4,
      s0: ego ? 2.5 : kind === 'truck' ? 3 : 2.2,
      p: ego ? 0.25 : 0.4,
      th: ego ? 0.1 : 0.2,
      bias: ego ? 0.45 : 0.25,
      lane: EGO_HOME,
      from: EGO_HOME,
      lcT: 1,
      lcDur: 4,
      sigDir: 0,
      sigT: 0,
      sigNeed: 1.4,
      cool: 2,
      evalT: rand(),
      x: LANE_X[EGO_HOME],
      vx: 0,
      ax: 0,
      brake: 0,
      brakeHold: 0,
      blink: rand(),
      wob: rand() * 10,
      allowed: ego ? [0, 1] : kind === 'truck' ? [1, 2] : [0, 1, 2],
      respawnT: 0,
    }
    }
    const heroes = HERO_CARS.map((c) => mk('sedan', c.id))
    const heroOf = Object.fromEntries(heroes.map((h) => [h.hero, h])) as Record<HeroId, Agent>
    const ego = heroOf.gtr
    const others = FLEET.map((k) => mk(k, null))
    const agents = [...heroes, ...others]

    const opp = ONCOMING.map((k, i) => {
      const vis = makeVehicleVisual(k, COLORS[(i * 5) % COLORS.length])
      vis.group.rotation.y = Math.PI
      setVehicleLamps(vis, 0, 0, false)
      return { vis, lane: OPP_LANES[i % 3], v: (k === 'truck' ? 84 : 100 + rand() * 35) * KMH, z: -480 + i * 62 }
    })
    trafficState.agents = agents
    return { ego, heroes, heroOf, others, agents, opp, activeId: 'gtr' as HeroId }
  }, [rand])

  const sim2 = useMemo(() => {
    const { heroes, heroOf, agents, others } = world
    let ego = world.ego
    /** everything that is not the reference car moves relative to it */
    const movers = () => agents.filter((a) => a !== ego)

    const occupies = (a: Agent, L: number) => a.active && (a.lane === L || (a.lcT < 0.55 && a.from === L))
    const leaderAt = (z: number, L: number, ex: Agent) => {
      let best: Agent | null = null
      for (const b of agents) if (b !== ex && occupies(b, L) && b.z < z && (!best || b.z > best.z)) best = b
      return best
    }
    const followerAt = (z: number, L: number, ex: Agent) => {
      let best: Agent | null = null
      for (const b of agents) if (b !== ex && occupies(b, L) && b.z >= z && (!best || b.z < best.z)) best = b
      return best
    }
    const gapOf = (fol: Agent, folZ: number, lead: Agent | null) =>
      lead ? folZ - lead.z - (fol.len + lead.len) / 2 : Infinity

    /** no undertaking: don't drive much faster than a slower car just ahead in the lane to the left */
    const v0Eff = (a: Agent) => {
      // the sprinting hero may pass a yielding car on either side
      if (a.lane === 0 || a.sprintT > 0) return a.v0
      const l = leaderAt(a.z, a.lane - 1, a)
      if (!l || a.v < 16) return a.v0
      const g = gapOf(a, a.z, l)
      return g > 0 && g < 45 ? Math.min(a.v0, Math.max(l.v + 3, 12)) : a.v0
    }

    const accelOf = (a: Agent) => {
      const v0 = v0Eff(a)
      const lead = leaderAt(a.z, a.lane, a)
      let acc = idm(a, gapOf(a, a.z, lead), lead?.v ?? a.v, a.v, v0)
      if (a.lcT < 0.55 && a.from !== a.lane) {
        const ol = leaderAt(a.z, a.from, a)
        const g = gapOf(a, a.z, ol)
        // once committed to the manoeuvre, only an imminent conflict in the old lane matters
        if (ol && (a.lcT < 0.15 || g < 12)) acc = Math.min(acc, idm(a, g, ol.v, a.v, v0))
      }
      return acc
    }

    /** MOBIL: returns incentive minus threshold (> 0 → change), -Infinity if unsafe */
    const mobil = (a: Agent, dir: -1 | 1, safetyOnly = false) => {
      const L = a.lane + dir
      if (!a.allowed.includes(L)) return -Infinity
      const nl = leaderAt(a.z, L, a)
      const nf = followerAt(a.z, L, a)
      const gF = gapOf(a, a.z, nl)
      const gR = nf ? nf.z - a.z - (a.len + nf.len) / 2 : Infinity
      // the sprinting hero drives assertively: shorter (still safe) gaps
      const k = a.sprintT > 0 || a.yielding ? 0.6 : 1
      if (gF < (4 + a.v * 0.35) * k) return -Infinity
      if (nf && gR < (4 + nf.v * 0.6 + Math.max(0, nf.v - a.v) * 1.5) * k) return -Infinity
      // courtesy: slower drivers don't pull out in front of a clearly faster car closing in
      if (!a.ego && a.sprintT <= 0 && dir < 0 && nf && nf.v > a.v + 3 && gR < 25 + (nf.v - a.v) * 9) return -Infinity
      const accNew = idm(a, gF, nl?.v ?? a.v, a.v, a.v0)
      if (accNew < -B_SAFE) return -Infinity
      let dNew = 0
      if (nf) {
        const after = idm(nf, gR, a.v)
        if (after < -(a.sprintT > 0 || a.yielding ? B_SAFE * 1.3 : B_SAFE)) return -Infinity
        dNew = after - idm(nf, gapOf(nf, nf.z, nl), nl?.v ?? nf.v)
      }
      if (safetyOnly) return 0
      const of = followerAt(a.z, a.lane, a)
      const ol = leaderAt(a.z, a.lane, a)
      let dOld = 0
      if (of) dOld = idm(of, gapOf(of, of.z, ol), ol?.v ?? of.v) - idm(of, of.z - a.z - (a.len + of.len) / 2, a.v)
      const incentive = accNew - a.a + a.p * (dNew + dOld)
      // cars slower than the cruise speed of the fast lane keep right much more strictly
      const bias = a.bias + (!a.hero && a.v0 < CRUISE + 2 ? 0.35 : 0)
      return incentive - (dir < 0 ? a.th + bias : a.th - bias)
    }

    const pickLane = (kind: VehicleKind) => {
      const r = rand()
      if (kind === 'truck') return 2
      return r < 0.16 ? 0 : r < 0.55 ? 1 : 2
    }
    const v0For = (kind: VehicleKind, lane: number) => {
      if (kind === 'truck') return (80 + rand() * 8) * KMH
      if (lane === 0) return (150 + rand() * 22) * KMH
      if (lane === 1) return (112 + rand() * 30) * KMH
      return (86 + rand() * 20) * KMH
    }

    const spaceFree = (L: number, z: number, len: number, margin: number) =>
      !agents.some((b) => b.active && (b.lane === L || b.from === L) && Math.abs(b.z - z) < (b.len + len) / 2 + margin)

    const place = (a: Agent, L: number, z: number, v0: number) => {
      a.active = true
      a.lane = a.from = L
      a.z = z
      a.x = LANE_X[L]
      a.vx = a.ax = 0
      a.lcT = 1
      a.sigDir = 0
      a.cool = 3 + rand() * 3
      a.v0 = v0
      // only genuinely fast drivers use the fast lane, so it never turns into a rolling queue
      if (!a.hero) a.allowed = a.kind === 'truck' ? [2] : v0 >= 135 * KMH ? [0, 1, 2] : [1, 2]
      const l = leaderAt(z, L, a)
      a.v = l && gapOf(a, z, l) < 120 ? Math.min(v0, l.v) : v0
      a.brake = a.brakeHold = 0
      a.lcDur = a.kind === 'truck' ? 6.5 : 3.6 + rand() * 1.6
      if (a.vis) a.vis.paint.color.set(COLORS[Math.floor(rand() * COLORS.length)])
    }

    /** idle heroes: hold their slot loosely, active hero: cruise; sprinting hero: chase the rival down */
    const heroDrive = (a: Agent) => {
      const car = HERO_MAP[a.hero!]
      if (a.sprintT > 0) {
        const r = a.rival
        const ref = r ? r.v : a.v
        a.v0 = Math.max(ref, a.cruise) + 13
        a.aMax = car.aMax
        a.bias = -0.15
        a.th = 0
        // pass on the left; never dive into the truck lane (only climb out of it)
        a.allowed = a.lane === 2 ? [1, 2] : [0, 1]
        return
      }
      a.aMax = a.baseAMax
      a.th = 0.1
      // the car being overtaken yields: eases off and keeps right
      const chaser = heroes.find((h) => h.sprintT > 0 && h.rival === a)
      // any hero dawdling just ahead of the sprinter in its lane also clears the way
      const blocking = heroes.find((h) => h.sprintT > 0 && h !== a && h.lane === a.lane && h.z > a.z && h.z - a.z < 90)
      a.yielding = !!(chaser || blocking)
      if (chaser || blocking) {
        const c = (chaser ?? blocking)!
        const inTheWay = c.lane === a.lane && c.z > a.z
        // blocking the chaser's lane: drop back until a gap opens on the right, then move over
        // the car being passed lifts off; off the fast lane it can lift a lot without holding anyone up
        a.v0 = chaser ? Math.min(a.cruise, c.cruise) - (a.lane > 0 ? 7 : 4) : a.cruise
        // the chaser is coming by in another lane: ease off below its pace and let it through
        // once it has drawn nearly level, or when it is boxed in behind slower traffic in its own
        // lane (easing off any earlier would only block its pull-out into ours)
        if (chaser && !inTheWay && c.z > a.z - 6) {
          const cl = leaderAt(c.z, c.lane, c)
          const boxed = !!cl && c.z - cl.z < 60 && cl.v < c.v0 - 3 && cl !== a
          if (boxed || c.z < a.z + a.len + 8) a.v0 = Math.max(25, Math.min(a.v0, (boxed ? cl.v : c.v) - 8))
        }
        // a slower car alongside on the right: drop back behind it so we can slot in
        if (inTheWay && a.lane < 2) {
          const side = followerAt(a.z - 40, a.lane + 1, a)
          if (side && side.z < a.z + 12 && side.v < a.v0) a.v0 = Math.max(12, side.v - 4)
        }
        a.bias = inTheWay ? 1.6 : 0.9
        a.allowed = [0, 1, 2]
        return
      }
      if (a.ego) {
        a.v0 = a.cruise + Math.sin(sim.time * 0.4) * 0.35
        a.bias = 0.45
        a.allowed = [0, 1]
      } else {
        const err = a.z - a.slot // > 0: further back than it wants to be
        a.v0 = a.cruise + THREE.MathUtils.clamp(err * 0.06, -7, 7)
        // far behind its slot: use the fast lane to catch up
        // far behind its slot: use the fast lane to catch up; dawdling: keep right
        a.bias = err > 60 ? 0.05 : a.v0 < 37 ? 0.65 : 0.3
        // idle heroes hold their slot from the middle lane (never crawling in the fast lane);
        // only one that has fallen far behind uses the fast lane to catch up
        a.allowed = err > 50 ? [0, 1] : [1, 2]
        if (err <= 50) a.bias = Math.max(a.bias, 0.5)
        // never a rolling roadblock in the fast lane
        if (a.lane === 0) a.v0 = Math.max(a.v0, 148 * KMH)
      }
    }

    const assignSlots = () => {
      let i = 0
      for (const h of heroes) if (h !== ego) h.slot = IDLE_SLOTS[i++ % IDLE_SLOTS.length]
    }

    /** hand the reference frame over to another hero: re-base every z, then sprint past the old one */
    const switchTo = (id: HeroId) => {
      const next = heroOf[id]
      if (next === ego) return
      const prev = ego
      // off-screen (far ahead, or anywhere behind the chase camera)? then bring it up
      // unseen into a free spot just behind the camera, so it can sweep past
      if (next.z < -110 || next.z > 8) {
        // arrive beside-and-behind the car we follow, in whichever neighbouring lane is
        // clearest up to well past it (US-style road: passing on either side is fine), so
        // the sweep past needs no further lane change
        let spot: [number, number] | null = null
        let best = -Infinity
        for (const L of [0, 1, 2])
          for (const z of [20, 26, 32, 40, 48, 56]) {
            if (!spaceFree(L, z, next.len, 10)) continue
            let cost = 0
            for (const b of agents) {
              if (b === next || !b.active || (b.lane !== L && b.from !== L) || b.z > z || b.z < prev.z - 90) continue
              // a car in the way costs more the slower it is compared to the pass speed
              cost += 40 + Math.max(0, prev.v + 10 - b.v) * 6
            }
            const score = -cost - (L === prev.lane ? 70 : 0) - (Math.abs(L - prev.lane) > 1 ? 30 : 0) - (L === 2 ? 15 : 0) - Math.abs(z - 26) * 0.4
            if (score > best) {
              best = score
              spot = [L, z]
            }
          }
        if (spot) {
          next.lane = next.from = spot[0]
          next.z = spot[1]
          next.x = LANE_X[spot[0]]
          next.vx = next.ax = 0
          next.lcT = 1
          next.sigDir = 0
          next.v = ego.v + 5
        }
      }
      const D = -next.z
      for (const a of agents) a.z += D
      for (const o of world.opp) o.z += D
      sim.travel += D
      sim.rebaseZ += D
      sim.switchAge = 0
      prev.ego = false
      next.ego = true
      ego = next
      for (const h of heroes) h.sprintT = 0
      // sprint: from behind, chase the car we were following; from ahead, pass whoever leads us
      const rival = prev.z < next.z - 6 ? prev : leaderAt(next.z, next.lane, next)
      next.rival = rival && next.z - rival.z < 160 ? rival : null
      next.sprintT = next.rival ? 22 : 4
      next.cool = 0
      next.evalT = 0
      assignSlots()
      prev.slot = Math.max(prev.z + 25, 30)
    }

    const spawn = (a: Agent, mode: 'init' | 'ahead' | 'behind') => {
      if (mode === 'behind') {
        // a quicker car closing in from behind in the fast lane
        if (a.kind === 'truck' || ego.lane === 0 || ego.sigDir === -1) return false
        const z = 105 + rand() * 25
        if (!spaceFree(0, z, a.len, 60)) return false
        const l = leaderAt(z, 0, a)
        if (l && gapOf(a, z, l) < 160) return false
        place(a, 0, z, (158 + rand() * 26) * KMH)
        return true
      }
      for (let tries = 0; tries < 3; tries++) {
        const L = pickLane(a.kind)
        const z = mode === 'init' ? -330 + rand() * 390 : -270 - rand() * 80
        if (mode === 'init' && z > -30 && z < 25 && L !== 2) continue
        if (!spaceFree(L, z, a.len, 45)) continue
        place(a, L, z, v0For(a.kind, L))
        return true
      }
      return false
    }

    const step = (sdt: number, allowEgoDecisions: boolean) => {
      // ---- 1. accelerations (all at once, from the same state) ----
      for (const h of heroes) {
        if (h.sprintT > 0) {
          h.sprintT -= sdt
          // done once the rival is well behind
          if (h.rival && h.z < h.rival.z - h.len - 24) h.sprintT = 0
          if (h.sprintT <= 0) h.rival = null
        }
        heroDrive(h)
      }
      for (const a of agents) if (a.active) a.a = accelOf(a)

      // ---- 2. integrate ----
      ego.v = Math.max(0, ego.v + ego.a * sdt)
      for (const a of movers()) {
        if (!a.active) continue
        a.v = Math.max(0, a.v + a.a * sdt)
        a.z += (ego.v - a.v) * sdt
      }

      // ---- 3. lane-change state machines ----
      for (const a of agents) {
        if (!a.active) continue
        a.cool = Math.max(0, a.cool - sdt)
        if (a.sigDir !== 0 && a.lcT >= 1) {
          a.sigT += sdt
          if (a.sigT >= a.sigNeed) {
            if (mobil(a, a.sigDir, true) > -Infinity) {
              a.from = a.lane
              a.lane += a.sigDir
              a.lcT = 0
              trafficState.laneChanges++
            } else if (a.sigT > a.sigNeed + 3) {
              a.sigDir = 0
              a.cool = 2
            }
          }
        }
        if (a.lcT < 1) {
          a.lcT = Math.min(1, a.lcT + sdt / a.lcDur)
          const span = LANE_X[a.lane] - LANE_X[a.from]
          a.x = LANE_X[a.from] + span * q(a.lcT)
          a.vx = a.lcT < 1 ? (span * dq(a.lcT)) / a.lcDur : 0
          a.ax = a.lcT < 1 ? (span * ddq(a.lcT)) / (a.lcDur * a.lcDur) : 0
          if (a.lcT > 0.85) a.sigDir = 0
          if (a.lcT >= 1) {
            a.from = a.lane
            a.cool = a.hero ? (a.sprintT > 0 ? 0.6 : 3) : 4 + rand() * 5
          }
        }
      }

      // ---- 4. hard non-overlap guard (should practically never trigger) ----
      for (let L = 0; L < 3; L++) {
        const inLane = agents.filter((a) => occupies(a, L)).sort((p, r) => p.z - r.z)
        for (let i = 1; i < inLane.length; i++) {
          const lead = inLane[i - 1]
          const fol = inLane[i]
          const minZ = lead.z + (lead.len + fol.len) / 2 + 0.8
          if (fol.z < minZ) {
            trafficState.corrections++
            if (import.meta.env.DEV) (trafficState as unknown as { lastFix?: string }).lastFix = `${lead.hero ?? lead.kind}@${lead.z.toFixed(1)} ${fol.hero ?? fol.kind}@${fol.z.toFixed(1)} L${L}`
            if (fol.ego) lead.z = fol.z - (lead.len + fol.len) / 2 - 0.8
            else {
              fol.z = minZ
              fol.v = Math.min(fol.v, lead.v)
            }
          }
        }
      }

      // ---- 5. MOBIL decisions ----
      for (const a of agents) {
        if (!a.active || a.sigDir !== 0 || a.lcT < 1 || a.cool > 0) continue
        a.evalT -= sdt
        if (a.evalT > 0) continue
        // a sprinting hero closing in from behind in this lane: keep right and let it by
        const sprinter =
          a.hero || a.lane === 2 ? undefined : heroes.find((h) => h.sprintT > 0 && h.lane === a.lane && h.z > a.z && h.z - a.z < 70)
        a.evalT = a.hero || sprinter ? 0.3 : 0.6 + rand() * 0.5
        if (a.ego && !allowEgoDecisions) continue
        if (sprinter && a.allowed.includes(a.lane + 1) && mobil(a, 1, true) > -Infinity) {
          a.sigDir = 1
          a.sigT = 0
          a.sigNeed = 1.1
          continue
        }
        // choreography for the hand-over: the car being passed moves over as soon as it
        // safely can; the sprinting car pulls out whenever something slower holds it up
        if (a.yielding) {
          const c = heroes.find((h) => h.sprintT > 0)
          const inTheWay = c && c.lane === a.lane && c.z > a.z
          // move away from the chaser's lane, to whichever side is safe
          const dir: -1 | 1 = a.lane === 0 ? 1 : a.lane === 2 ? -1 : mobil(a, 1, true) > -Infinity ? 1 : -1
          if (inTheWay && mobil(a, dir, true) > -Infinity) {
            a.sigDir = dir
            a.sigT = 0
            a.sigNeed = 0.7
            continue
          }
        }
        if (a.sprintT > 0) {
          const lead = leaderAt(a.z, a.lane, a)
          if (lead && a.z - lead.z < 80 && lead.v < a.v0 - 3) {
            let moved = false
            for (const d of [-1, 1] as const) {
              const L = a.lane + d
              if (L < 0 || L > 2) continue
              // only into a lane that is actually quicker over the next stretch
              const l2 = leaderAt(a.z, L, a)
              if (l2 && a.z - l2.z < 70 && l2.v < lead.v + 4) continue
              if (mobil(a, d, true) > -Infinity) {
                a.sigDir = d
                a.sigT = 0
                a.sigNeed = 0.7
                moved = true
                break
              }
            }
            if (moved) continue
          }
        }
        const left = mobil(a, -1)
        const right = mobil(a, 1)
        const best = Math.max(left, right)
        if (best > 0) {
          a.sigDir = left >= right ? -1 : 1
          a.sigT = 0
          a.sigNeed = a.hero ? (a.sprintT > 0 ? 0.9 : 1.4) : 1.0 + rand() * 1.2
        }
      }

      // ---- 6. lamps state ----
      for (const a of agents) {
        if (!a.active) continue
        if (a.a < -0.6) a.brakeHold = 0.45
        else a.brakeHold = Math.max(0, a.brakeHold - sdt)
        a.brake = THREE.MathUtils.damp(a.brake, a.brakeHold > 0 ? 1 : 0, 16, sdt)
        a.blink = (a.blink + sdt * 1.5) % 1
      }

      // ---- 7. recycle ----
      for (const a of others) {
        if (a.active && (a.z > 125 || a.z < -390)) a.active = false
        if (!a.active) {
          a.respawnT -= sdt
          if (a.respawnT <= 0) {
            a.respawnT = 0.4 + rand() * 0.8
            spawn(a, rand() < 0.2 ? 'behind' : 'ahead')
          }
        }
      }
    }

    // initial population + warm-up so the first frame already looks lived-in
    // heroes: the active one at the origin, the others in their slots, spread over the lanes
    assignSlots()
    heroes.forEach((h, i) => {
      const car = HERO_MAP[h.hero!]
      h.baseAMax = 2.4
      h.T = 1.1
      h.s0 = 2.5
      h.p = 0.25
      h.lcDur = 3.8
      if (h === ego) return
      const L = [1, 1, 2, 1][(i - 1) % 4]
      place(h, L, h.slot, car.cruiseKmh * KMH)
    })
    for (const a of others) spawn(a, 'init')
    for (let i = 0; i < 500; i++) step(0.05, true)
    ego.cool = 1.5

    return { step, switchTo, ego: () => ego, mobil }
  }, [world, rand])

  // dev-only: drive the model without rendering (logic tests run at any frame rate)
  if (import.meta.env.DEV)
    Object.assign(trafficState, {
      agents: world.agents,
      step: (sdt: number) => sim2.step(sdt, true),
      mobil: sim2.mobil,
      switchTo: (id: HeroId) => {
        world.activeId = id
        useShowcase.getState().setActive(id)
        sim2.switchTo(id)
      },
    })

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const sdt = dt * sim.timeScale
    const { focus, active } = useShowcase.getState()
    const focused = focus !== null
    if (active !== world.activeId) {
      world.activeId = active
      sim2.switchTo(active)
    }
    sim.switchAge += dt
    const ego = sim2.ego()
    const { others, opp, heroes } = world
    trafficState.agents = world.agents // (StrictMode may build the memo twice – always publish the live one)

    // sub-step for stability when frames are long
    const n = sdt > 0.025 ? 2 : 1
    for (let i = 0; i < n; i++) sim2.step(sdt / n, !focused)

    // ---- publish the GT-R state ----
    sim.speed = ego.v
    sim.speedTarget = ego.v0
    sim.accel = THREE.MathUtils.damp(sim.accel, ego.a, 6, sdt)
    sim.carX = ego.x
    sim.carVX = ego.vx
    sim.carAX = ego.ax
    sim.laneState = ego.lcT < 1 || ego.sigDir !== 0 ? 'changing' : ego.lane === EGO_HOME ? 'home' : 'passing'
    sim.braking = ego.brake > 0.5
    sim.indicator = ego.sigDir !== 0 && ego.blink < 0.5 ? ego.sigDir : 0
    for (const h of heroes) {
      const k = heroKin[h.hero!]
      k.x = h.x
      k.z = h.z
      k.vx = h.vx
      k.ax = h.ax
      k.v = h.v
      k.a = h === ego ? sim.accel : THREE.MathUtils.damp(k.a, h.a, 6, sdt)
      k.brake = h.brake
      k.ind = h.sigDir !== 0 && h.blink < 0.5 ? h.sigDir : 0
      k.sprint = h.sprintT > 0 ? 1 : 0
    }

    // ---- visuals ----
    for (const a of others) {
      const vis = a.vis!
      vis.group.visible = a.active
      if (!a.active) continue
      const weave = Math.sin(sim.time * 0.27 + a.wob) * 0.07
      vis.group.position.set(a.x + weave, 0, a.z)
      vis.group.rotation.y = -Math.atan2(a.vx, Math.max(a.v, 5))
      for (const w of vis.wheels) w.rotation.x -= (a.v * sdt) / vis.wheelR
      setVehicleLamps(vis, a.brake, a.sigDir, a.blink < 0.5)
    }

    for (const o of opp) {
      o.z += (ego.v + o.v) * sdt
      if (o.z > 80) {
        o.z = -500 - rand() * 160
        o.lane = OPP_LANES[Math.floor(rand() * OPP_LANES.length)]
        o.vis.paint.color.set(COLORS[Math.floor(rand() * COLORS.length)])
      }
      o.vis.group.position.set(o.lane, 0, o.z)
      for (const w of o.vis.wheels) w.rotation.x -= (o.v * sdt) / o.vis.wheelR
    }
  })

  return (
    <group>
      {world.others.map((a, i) => (
        <primitive key={`s${i}`} object={a.vis!.group} />
      ))}
      {world.opp.map((o, i) => (
        <primitive key={`o${i}`} object={o.vis.group} />
      ))}
    </group>
  )
}

import { create } from 'zustand'
import type { SubsystemId } from './data/carSpecs'
import { LIVERIES } from './data/carSpecs'
import type { HeroId } from './data/cars'
import { HERO_CARS } from './data/cars'

interface ShowcaseState {
  /** the hero car the camera follows */
  active: HeroId
  setActive: (id: HeroId) => void
  creditsOpen: boolean
  setCredits: (open: boolean) => void
  focus: SubsystemId | null
  hovered: SubsystemId | null
  /** where the hover came from: 3d pointer or dock */
  hoverSource: 'scene' | 'dock' | null
  audioOn: boolean
  drawerOpen: boolean
  liveryId: string
  packages: string[]
  /** render quality: 'medium' drops the wet-road reflection pass and AO */
  quality: 'high' | 'medium'
  setQuality: (q: 'high' | 'medium') => void
  setFocus: (id: SubsystemId | null) => void
  setHovered: (id: SubsystemId | null, source?: 'scene' | 'dock') => void
  toggleAudio: () => void
  setDrawer: (open: boolean) => void
  setLivery: (id: string) => void
  togglePackage: (id: string) => void
}

export const useShowcase = create<ShowcaseState>((set) => ({
  active: 'gtr',
  setActive: (id) => set((s) => (s.active === id ? {} : { active: id, focus: null, hovered: null, hoverSource: null })),
  creditsOpen: false,
  setCredits: (creditsOpen) => set({ creditsOpen }),
  focus: null,
  hovered: null,
  hoverSource: null,
  audioOn: false,
  drawerOpen: false,
  liveryId: LIVERIES[0].id,
  packages: ['carbon'],
  quality: 'high',
  setQuality: (quality) => set({ quality }),
  setFocus: (id) => set({ focus: id, hovered: null, hoverSource: null }),
  setHovered: (id, source = 'scene') => set({ hovered: id, hoverSource: id ? source : null }),
  toggleAudio: () => set((s) => ({ audioOn: !s.audioOn })),
  setDrawer: (open) => set({ drawerOpen: open }),
  setLivery: (id) => set({ liveryId: id }),
  togglePackage: (id) =>
    set((s) => ({ packages: s.packages.includes(id) ? s.packages.filter((p) => p !== id) : [...s.packages, id] })),
}))

/**
 * Per-frame mutable simulation values. Written inside useFrame, read by the
 * DOM HUD via its own rAF loop. Never put this into React state.
 */
export const sim = {
  /** 1 = real time, 0.12 = inspection slow motion */
  timeScale: 1,
  /** GT-R speed in m/s (before time scaling) – owned by the traffic planner */
  speed: 142 / 3.6,
  /** speed the planner is easing toward (m/s) */
  speedTarget: 142 / 3.6,
  /** GT-R lateral position (world x), velocity and acceleration from the lane planner */
  carX: 3.6,
  carVX: 0,
  carAX: 0,
  /** 'home' = cruising in the middle lane, 'passing' = in the fast lane */
  laneState: 'home' as 'home' | 'changing' | 'passing',
  /** distance travelled in scaled metres */
  travel: 0,
  /** scaled elapsed seconds */
  time: 0,
  /** projected hotspot in CSS pixels */
  anchor: { x: 0, y: 0, visible: false },
  /** projected position of the hovered zone in CSS pixels */
  hoverBox: { x0: 0, y0: 0, x1: 0, y1: 0, visible: false },
  /** engine rpm for the HUD & synth (from the 7-speed DCT model) */
  rpm: 2600,
  /** current gear 1..7 */
  gear: 7,
  /** GT-R longitudinal acceleration (m/s², in-world) – drives pitch, brake lights, audio load */
  accel: 0,
  /** turn signal: -1 left, 0 off, 1 right */
  indicator: 0 as -1 | 0 | 1,
  /** true while the GT-R brakes noticeably */
  braking: false,
  /** z shift applied to the world when the camera hands over to another car (consumed by the Director) */
  rebaseZ: 0,
  /** real seconds since the last car switch */
  switchAge: 99,
}

export interface HeroKinematics {
  x: number
  z: number
  vx: number
  ax: number
  v: number
  a: number
  brake: number
  /** blinking indicator state right now: -1 left, 0 off, 1 right */
  ind: -1 | 0 | 1
  /** 1 while sprinting past the previous car */
  sprint: number
}

/** per-hero motion published by the traffic model every frame */
export const heroKin = Object.fromEntries(
  HERO_CARS.map((c) => [c.id, { x: 3.6, z: 0, vx: 0, ax: 0, v: c.cruiseKmh / 3.6, a: 0, brake: 0, ind: 0, sprint: 0 } as HeroKinematics]),
) as Record<HeroId, HeroKinematics>

// dev-only handle for in-browser inspection/testing
if (import.meta.env.DEV) Object.assign(window, { __sim: sim, __heroKin: heroKin, __showcase: useShowcase })

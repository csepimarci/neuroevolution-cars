import { create } from 'zustand'
import type { SubsystemId } from './data/carSpecs'
import { LIVERIES } from './data/carSpecs'

interface ShowcaseState {
  focus: SubsystemId | null
  hovered: SubsystemId | null
  /** where the hover came from: 3d pointer or dock */
  hoverSource: 'scene' | 'dock' | null
  audioOn: boolean
  drawerOpen: boolean
  liveryId: string
  packages: string[]
  setFocus: (id: SubsystemId | null) => void
  setHovered: (id: SubsystemId | null, source?: 'scene' | 'dock') => void
  toggleAudio: () => void
  setDrawer: (open: boolean) => void
  setLivery: (id: string) => void
  togglePackage: (id: string) => void
}

export const useShowcase = create<ShowcaseState>((set) => ({
  focus: null,
  hovered: null,
  hoverSource: null,
  audioOn: false,
  drawerOpen: false,
  liveryId: LIVERIES[0].id,
  packages: ['carbon'],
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
  /** engine rpm for the HUD & synth */
  rpm: 3400,
}

// dev-only handle for in-browser inspection/testing
if (import.meta.env.DEV) (window as unknown as { __sim: typeof sim }).__sim = sim

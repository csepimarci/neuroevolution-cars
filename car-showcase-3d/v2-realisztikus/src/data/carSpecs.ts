/**
 * Single source of truth for the six inspectable subsystems.
 * All 3D coordinates are in CAR-LOCAL space:
 *   +X = car's right, +Y = up, -Z = forward (nose points to -Z).
 *   Ground is y = 0, car origin is the centre of the wheelbase.
 */

export type SubsystemId = 'engine' | 'cabin' | 'wheels' | 'chassis' | 'fuel_tank' | 'lights'

export type Vec3 = [number, number, number]

export interface SpecLine {
  label: string
  value: string
}

export interface CalloutCard {
  /** Short eyebrow label on the card */
  tag: string
  /** Large mono metric */
  metric: string
  unit?: string
  /** Concise engineering takeaway */
  body: string
}

export interface CameraPreset {
  position: Vec3
  target: Vec3
  fov: number
  /** Optional slow cinematic orbit (lights sweep) */
  sweep?: { radius: number; height: number; from: number; to: number; period: number; target: Vec3 }
}

export interface Subsystem {
  id: SubsystemId
  index: string
  dockLabel: string
  hoverLabel: string
  title: string
  kicker: string
  summary: string
  specs: SpecLine[]
  cards: CalloutCard[]
  /** 3D hotspot the leader lines originate from */
  anchor: Vec3
  /** Optional secondary hotspot – whichever is closer to the camera wins */
  anchorAlt?: Vec3
  camera: CameraPreset
  /** Which side of the screen the callout cards live on */
  cardSide: 'left' | 'right'
}

export const SUBSYSTEMS: Subsystem[] = [
  {
    id: 'engine',
    index: '01',
    dockLabel: 'ENGINE',
    hoverLabel: 'Inspect Twin-Turbo V6',
    title: 'VR38DETT Twin-Turbo V6',
    kicker: 'POWERTRAIN // ENGINE BAY',
    summary:
      'A 3.8-litre twin-turbo V6 hand-assembled in a clean room by a single Takumi craftsman, whose nameplate is riveted to the block.',
    specs: [
      { label: 'Displacement', value: '3.8L Twin-Turbo V6 (VR38DETT)' },
      { label: 'Max Power', value: '600 HP @ 6,800 RPM' },
      { label: 'Peak Torque', value: '652 Nm' },
      { label: '0–100 km/h', value: '2.7 s' },
    ],
    cards: [
      { tag: 'OUTPUT', metric: '600', unit: 'HP', body: 'Peak at 6,800 rpm with GT3-spec IHI turbochargers and high-flow injectors.' },
      { tag: 'TORQUE', metric: '652', unit: 'Nm', body: 'Flat plateau from 3,600–5,600 rpm, so it pulls hard on corner exit at any gear.' },
      { tag: 'TAKUMI BUILD', metric: '1', unit: 'ARTISAN', body: 'Titanium internals, plasma-sprayed bores, assembled by hand by one Takumi technician.' },
    ],
    anchor: [0, 0.86, -1.2],
    camera: { position: [-1.9, 2.35, -3.75], target: [0.05, 0.62, -1.05], fov: 42 },
    cardSide: 'right',
  },
  {
    id: 'cabin',
    index: '02',
    dockLabel: 'COCKPIT POV',
    hoverLabel: 'Enter Driver POV',
    title: 'Driver-Centric Cockpit',
    kicker: 'INTERIOR // DRIVER SEAT POV',
    summary:
      'Sit in the driver’s seat. Alcantara wheel, magnesium paddles and a multi-function telemetry display, with the highway rushing past the screen.',
    specs: [
      { label: 'Layout', value: 'Driver-Centric Cockpit' },
      { label: 'Drag', value: '0.26 Cd Aerodynamic Visibility' },
      { label: 'Acoustics', value: 'Bose Active Noise Cancellation' },
      { label: 'Display', value: '11-Channel Multi-Function Telemetry Display' },
    ],
    cards: [
      { tag: 'TELEMETRY', metric: '11', unit: 'CH', body: 'Boost, oil temp, g-force, torque split and lap data on one screen.' },
      { tag: 'AERO', metric: '0.26', unit: 'Cd', body: 'Thin A-pillars and a low cowl keep the view clear and the drag low.' },
      { tag: 'ACOUSTICS', metric: 'ANC', body: 'Bose active noise cancellation removes road drone and keeps the turbo whistle.' },
    ],
    anchor: [-0.36, 0.94, -0.37],
    camera: { position: [-0.36, 1.1, 0.3], target: [-0.36, 1.0, -6], fov: 72 },
    cardSide: 'right',
  },
  {
    id: 'wheels',
    index: '03',
    dockLabel: 'WHEELS & BRAKES',
    hoverLabel: 'Inspect Wheels & Brakes',
    title: 'Forged Wheels & Carbon-Ceramic Brakes',
    kicker: 'UNSPRUNG MASS // FRONT-LEFT CORNER',
    summary:
      'Forged RAYS wheels around Brembo monoblock calipers and cross-drilled carbon-ceramic rotors. Unsprung mass is kept as low as the brakes allow.',
    specs: [
      { label: 'Wheels', value: '20" RAYS Forged Alloy Wheels' },
      { label: 'Rotors', value: 'Brembo 390mm Carbon-Ceramic Rotors' },
      { label: 'Tyres', value: 'Dunlop SP Sport Maxx GT600' },
      { label: 'Damping', value: 'Bilstein DampTronic Adaptive Suspension' },
    ],
    cards: [
      { tag: 'ROTOR', metric: '390', unit: 'mm', body: 'Carbon-ceramic discs resist fade lap after lap and save about 16 kg of unsprung mass.' },
      { tag: 'WHEEL', metric: '20', unit: 'IN', body: 'Forged one-piece RAYS rims with a crimson lip, stiff enough to keep the alignment under 1.4 g.' },
      { tag: 'DAMPING', metric: '3', unit: 'MODES', body: 'Bilstein DampTronic adjusts damping in milliseconds: Comfort, Normal and R.' },
    ],
    anchor: [-0.9, 0.36, -1.4],
    camera: { position: [-2.35, 0.46, -0.35], target: [-0.7, 0.36, -1.48], fov: 40 },
    cardSide: 'left',
  },
  {
    id: 'chassis',
    index: '04',
    dockLabel: 'CHASSIS X-RAY',
    hoverLabel: 'X-Ray Chassis & Drivetrain',
    title: 'Premium Midship Chassis',
    kicker: 'STRUCTURE // X-RAY MODE',
    summary:
      'Front engine, rear transaxle. The gearbox, clutch and transfer case sit over the rear axle, giving the car its near-ideal balance.',
    specs: [
      { label: 'Drive', value: 'ATTESA E-TS All-Wheel Drive' },
      { label: 'Balance', value: '54:46 Weight Distribution' },
      { label: 'Floor', value: 'Carbon-Composite Undertray' },
      { label: 'Gearbox', value: 'Rear-Mounted 6-Speed Dual-Clutch Transaxle' },
    ],
    cards: [
      { tag: 'ATTESA E-TS', metric: '0–50', unit: '% FRONT', body: 'Torque moves to the front axle within milliseconds when the rears start to slip.' },
      { tag: 'BALANCE', metric: '54:46', body: 'The rear transaxle moves mass rearward for traction and turn-in.' },
      { tag: 'DRIVELINE', metric: '2', unit: 'SHAFTS', body: 'A carbon prop shaft goes back to the transaxle and a second one returns forward to the front differential.' },
    ],
    anchor: [0, 0.32, 0.1],
    camera: { position: [-4.6, 3.6, 2.6], target: [0, 0.35, 0.1], fov: 40 },
    cardSide: 'right',
  },
  {
    id: 'fuel_tank',
    index: '05',
    dockLabel: 'FUEL CELL',
    hoverLabel: 'Inspect Fuel System',
    title: 'Motorsport Fuel Cell',
    kicker: 'ENERGY // REAR QUARTER',
    summary:
      'A baffled fuel cell sits low and ahead of the rear axle, fed by twin pumps. Titanium exhaust runs past it to the quad tips.',
    specs: [
      { label: 'Capacity', value: '74L Baffled Racing Fuel Cell' },
      { label: 'Delivery', value: 'Dual High-Flow Fuel Pumps' },
      { label: 'Exhaust', value: 'Titanium Quad Exhaust w/ Valve Control' },
      { label: 'Range', value: '~620 km Highway Cruising Range' },
    ],
    cards: [
      { tag: 'CAPACITY', metric: '74', unit: 'L', body: 'Internal baffles stop fuel surge, so the pickup stays fed at high lateral g.' },
      { tag: 'DELIVERY', metric: '2×', unit: 'PUMPS', body: 'Twin high-flow pumps keep fuel pressure steady at full boost.' },
      { tag: 'RANGE', metric: '~620', unit: 'km', body: 'Highway cruising range. The titanium exhaust saves about 5 kg over steel.' },
    ],
    anchor: [-0.25, 0.45, 0.98],
    camera: { position: [-3.2, 2.1, 3.3], target: [-0.2, 0.45, 0.95], fov: 42 },
    cardSide: 'right',
  },
  {
    id: 'lights',
    index: '06',
    dockLabel: 'AERO & LIGHTS',
    hoverLabel: 'Inspect Lighting & Aero',
    title: 'Signature Lighting & Aero',
    kicker: 'IDENTITY // LIGHTING + DOWNFORCE',
    summary:
      'Lightning-bolt LED headlights at the front and the four-ring afterburner taillights at the rear, plus a dry-carbon wing and splitter that add downforce.',
    specs: [
      { label: 'Headlights', value: 'Adaptive Multi-LED Headlights' },
      { label: 'Taillights', value: 'Signature Quad-Ring Afterburner Taillights' },
      { label: 'Wing', value: 'Dry Carbon Rear Wing (+140 kg Downforce)' },
      { label: 'Cooling', value: 'Active Front Brake Cooling Ducts' },
    ],
    cards: [
      { tag: 'DOWNFORCE', metric: '+140', unit: 'kg', body: 'At 300 km/h the dry-carbon wing and splitter add downforce without a big drag penalty.' },
      { tag: 'TAILLIGHTS', metric: '4', unit: 'RINGS', body: 'The quad-ring afterburner signature, redone with LED light guides.' },
      { tag: 'HEADLIGHTS', metric: 'ADB', body: 'Adaptive LEDs with a lightning-bolt daytime signature that bend into corners.' },
    ],
    anchor: [-0.62, 0.8, -2.12],
    anchorAlt: [-0.52, 0.86, 2.34],
    camera: {
      position: [-3.6, 0.7, -3.6],
      target: [0, 0.65, 0],
      fov: 38,
      sweep: { radius: 5.2, height: 0.6, from: -2.2, to: -4.08, period: 18, target: [0, 0.6, 0] },
    },
    cardSide: 'right',
  },
]

export const SUBSYSTEM_MAP: Record<SubsystemId, Subsystem> = Object.fromEntries(
  SUBSYSTEMS.map((s) => [s.id, s]),
) as Record<SubsystemId, Subsystem>

/** Cruise chase-cam (car-local) */
export const CRUISE_CAMERA: CameraPreset = {
  position: [-3.2, 1.75, 6.6],
  target: [-1.35, 0.75, -0.6],
  fov: 40,
}

export const CRUISE_SPEED_KMH = 142
export const INSPECT_TIME_SCALE = 0.12

export interface LiveryOption {
  id: string
  name: string
  primary: string
  secondary: string
  price: number
}

export const LIVERIES: LiveryOption[] = [
  { id: 'apex', name: 'Apex Crimson', primary: '#E60012', secondary: '#0B0B0E', price: 0 },
  { id: 'stealth', name: 'Stealth Carbon', primary: '#17171C', secondary: '#5A5A66', price: 4800 },
  { id: 'heritage', name: 'Heritage Gold', primary: '#C9A44C', secondary: '#0B0B0E', price: 6200 },
]

export const BASE_PRICE = 221500
export const PACKAGES = [
  { id: 'carbon', name: 'Dry Carbon Aero Pack', price: 18900 },
  { id: 'track', name: 'Track Telemetry Suite', price: 4200 },
  { id: 'titan', name: 'Titanium Exhaust Valve Control', price: 7600 },
]

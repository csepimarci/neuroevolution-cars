/**
 * The four hero cars that share the highway. Exactly one is "active": the
 * camera follows it, the HUD shows its data and the synth plays its engine.
 */
export type HeroId = 'gtr' | 'mx5' | 'c8' | 'mustang'

export interface ModelCredit {
  title: string
  author: string
  authorUrl: string
  source: string
  license: string
  licenseUrl: string
  via: string
}

export interface HeroCar {
  id: HeroId
  make: string
  name: string
  edition: string
  /** short label for the car switcher */
  short: string
  tagline: string
  stats: [string, string][]
  /** glTF file under public/models */
  model: string
  /** extra yaw (degrees) so the nose points to -Z, applied before fitting */
  rotateY: number
  length: number
  wheelR: number
  cruiseKmh: number
  /** engine sound: cylinders, gearbox ratios, final drive, redline */
  cylinders: number
  gears: number[]
  finalDrive: number
  redline: number
  /** IDM parameters for the sprint (overtake) and normal driving */
  aMax: number
  paint: string
  credit: ModelCredit | null
}

const CC_BY = 'https://creativecommons.org/licenses/by/4.0/'

export const HERO_CARS: HeroCar[] = [
  {
    id: 'gtr',
    make: 'NISSAN',
    name: 'GT-R',
    edition: 'APEX EDITION',
    short: 'GT-R',
    tagline: 'A hand-built twin-turbo V6 and all-wheel drive. Select any system on the car to slow time and look inside.',
    stats: [
      ['600', 'HP'],
      ['652', 'NM'],
      ['2.7', 'S 0–100'],
      ['AWD', 'E-TS'],
    ],
    model: 'models/gtr.glb',
    // the file's nose points to +Z
    rotateY: 180,
    length: 4.71,
    wheelR: 0.35,
    cruiseKmh: 142,
    cylinders: 6,
    gears: [4.056, 2.301, 1.595, 1.248, 1.001, 0.796, 0.651],
    finalDrive: 3.7,
    redline: 7100,
    aMax: 4.2,
    paint: '#c9ccd2',
    credit: {
      title: '2013 Nissan GT-R Black Edition Coupe',
      author: 'Ddiaz Design',
      authorUrl: 'https://sketchfab.com/ddiaz-design',
      source: 'https://sketchfab.com/3d-models/2013-nissan-gt-r-black-edition-coupe-60666625029a461b93d202fe9512a389',
      license: 'CC BY-NC-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
      via: 'github.com/kunalshigam/nissan-gtr-story',
    },
  },
  {
    id: 'mx5',
    make: 'MAZDA',
    name: 'MX-5 MIATA',
    edition: 'ND · ROADSTER',
    short: 'MX-5',
    tagline: 'Just over a tonne, front-mid engine, rear-wheel drive. Jinba ittai: horse and rider as one.',
    stats: [
      ['184', 'PS'],
      ['205', 'NM'],
      ['6.5', 'S 0–100'],
      ['RWD', '50:50'],
    ],
    model: 'models/mx5/scene.gltf',
    rotateY: 0,
    length: 3.92,
    wheelR: 0.31,
    cruiseKmh: 128,
    cylinders: 4,
    gears: [5.087, 2.991, 2.035, 1.594, 1.286, 1.0],
    finalDrive: 2.866,
    redline: 7500,
    aMax: 2.6,
    paint: '#9e1b22',
    credit: {
      title: '2016 Mazda MX-5 Miata',
      author: 'Galaxy Car Showroom',
      authorUrl: 'https://sketchfab.com/adrianaflak09',
      source: 'https://sketchfab.com/3d-models/2016-mazda-mx-5-miata-922ff6fec90340ed8cf5aabe38dd1ad2',
      license: 'CC BY 4.0',
      licenseUrl: CC_BY,
      via: 'github.com/damon-croxton/car-configurator',
    },
  },
  {
    id: 'c8',
    make: 'CHEVROLET',
    name: 'CORVETTE',
    edition: 'C8 STINGRAY',
    short: 'C8',
    tagline: 'The first mid-engine Corvette: a 6.2 small-block V8 behind the driver and an eight-speed dual-clutch.',
    stats: [
      ['495', 'HP'],
      ['637', 'NM'],
      ['3.0', 'S 0–100'],
      ['RWD', 'MID'],
    ],
    model: 'models/c8.glb',
    rotateY: 0,
    length: 4.63,
    wheelR: 0.35,
    cruiseKmh: 146,
    cylinders: 8,
    gears: [2.91, 1.76, 1.22, 0.96, 0.75, 0.62, 0.53, 0.46],
    finalDrive: 5.17,
    redline: 6500,
    aMax: 4.0,
    paint: '#d02b1e',
    credit: {
      title: '2019 Chevrolet Corvette C8 Stingray',
      author: 'Hari',
      authorUrl: 'https://sketchfab.com/Hari31',
      source: 'https://sketchfab.com/3d-models/2019-chevrolet-corvette-c8-stingray-790c40ccff6843eab0b7b4bd18421ff8',
      license: 'CC BY 4.0',
      licenseUrl: CC_BY,
      via: 'github.com/zymantas-dev/corvette-c8-threejs-exp',
    },
  },
  {
    id: 'mustang',
    make: 'FORD',
    name: 'MUSTANG GT',
    edition: 'S550 · 5.0 V8',
    short: 'MUSTANG',
    tagline: 'A naturally aspirated 5.0 Coyote V8 up front, a solid rumble out back. The pony car, grown up.',
    stats: [
      ['450', 'HP'],
      ['529', 'NM'],
      ['4.3', 'S 0–100'],
      ['RWD', 'V8'],
    ],
    model: 'models/mustang.glb',
    rotateY: 0,
    length: 4.79,
    wheelR: 0.35,
    cruiseKmh: 138,
    cylinders: 8,
    gears: [4.696, 2.985, 2.146, 1.769, 1.52, 1.275, 1.0, 0.854, 0.689, 0.636],
    finalDrive: 3.15,
    redline: 7500,
    aMax: 3.4,
    paint: '#1d3f8f',
    credit: {
      title: 'Mustang_GT 2018',
      author: 'Demonic Arts',
      authorUrl: 'https://sketchfab.com/Jesterz86',
      source: 'https://sketchfab.com/3d-models/mustang-gt-2018-dd4365565b6b4e0ea6c06a1ca4113e3e',
      license: 'CC BY 4.0',
      licenseUrl: CC_BY,
      via: 'github.com/maxfcraft/maxs-mustang',
    },
  },
]

export const HERO_MAP = Object.fromEntries(HERO_CARS.map((c) => [c.id, c])) as Record<HeroId, HeroCar>

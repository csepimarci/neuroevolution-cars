import * as THREE from 'three'
import type { SubsystemId } from '../data/carSpecs'
import {
  createCarbonTexture,
  createFlakeNormalTexture,
  createGreenhouseTextures,
  createHeadlightTexture,
  createLiveryTexture,
  createRotorTexture,
  createTitaniumTexture,
} from './textures'

export const CRIMSON = new THREE.Color('#E60012')

/** Fresnel rim glow – used for hover feedback on every interactive zone. */
export function createRimMaterial(color = '#ff1a2e') {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vW;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        vW = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uTime;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vW;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float scan = 0.55 + 0.45 * sin(vW.y * 60.0 - uTime * 6.0);
        float a = (f * 1.6 + 0.10 * scan) * uIntensity;
        gl_FragColor = vec4(uColor * a * 2.2, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
}

/** X-ray ghost shell: cool fresnel edges, nearly invisible face-on. */
export function createGhostMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color('#cfe3ff') } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity; uniform vec3 uColor;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0);
        gl_FragColor = vec4(uColor * (0.25 + f * 1.4), (0.04 + f * 0.55) * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
}

export interface CarMaterials {
  body: THREE.MeshPhysicalMaterial
  hood: THREE.MeshPhysicalMaterial
  quarter: THREE.MeshPhysicalMaterial
  frame: THREE.MeshPhysicalMaterial
  glass: THREE.MeshPhysicalMaterial
  carbon: THREE.MeshPhysicalMaterial
  carbonMatte: THREE.MeshStandardMaterial
  blackGloss: THREE.MeshPhysicalMaterial
  trim: THREE.MeshStandardMaterial
  rubber: THREE.MeshStandardMaterial
  rim: THREE.MeshPhysicalMaterial
  rimLip: THREE.MeshStandardMaterial
  rotor: THREE.MeshStandardMaterial
  caliper: THREE.MeshPhysicalMaterial
  headlight: THREE.MeshPhysicalMaterial
  tail: THREE.MeshStandardMaterial
  tailHousing: THREE.MeshPhysicalMaterial
  indicatorL: THREE.MeshBasicMaterial
  indicatorR: THREE.MeshBasicMaterial
  chmsl: THREE.MeshBasicMaterial
  engineMetal: THREE.MeshStandardMaterial
  engineRed: THREE.MeshPhysicalMaterial
  alloy: THREE.MeshStandardMaterial
  titanium: THREE.MeshStandardMaterial
  chassis: THREE.MeshStandardMaterial
  alcantara: THREE.MeshStandardMaterial
  leather: THREE.MeshStandardMaterial
  fuelShell: THREE.MeshPhysicalMaterial
  fuel: THREE.MeshStandardMaterial
  pump: THREE.MeshStandardMaterial
  bayLiner: THREE.MeshStandardMaterial
  wireLines: THREE.LineBasicMaterial
  ghost: THREE.ShaderMaterial
  rims: Record<SubsystemId, THREE.ShaderMaterial>
}

let cached: CarMaterials | null = null

export function getCarMaterials(): CarMaterials {
  if (cached) return cached
  const livery = createLiveryTexture('#E60012', '#0B0B0E')
  const green = createGreenhouseTextures('#E60012', '#0B0B0E')
  const carbonTex = createCarbonTexture([8, 8])
  const flakes = createFlakeNormalTexture()
  const paint = (): THREE.MeshPhysicalMaterial =>
    new THREE.MeshPhysicalMaterial({
      map: livery,
      // metallic flake layer under a perfectly smooth clearcoat
      normalMap: flakes,
      normalScale: new THREE.Vector2(0.035, 0.035),
      color: '#ffffff',
      metalness: 0.05,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.15,
      side: THREE.DoubleSide,
      transparent: true,
    })

  const rimIds: SubsystemId[] = ['engine', 'cabin', 'wheels', 'chassis', 'fuel_tank', 'lights']

  cached = {
    body: paint(),
    hood: paint(),
    quarter: paint(),
    frame: new THREE.MeshPhysicalMaterial({
      map: green.map,
      alphaMap: green.alphaMap,
      alphaTest: 0.5,
      metalness: 0.05,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      side: THREE.DoubleSide,
      transparent: true,
      envMapIntensity: 1.15,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#0d1118',
      metalness: 0.2,
      roughness: 0.04,
      clearcoat: 1,
      transparent: true,
      opacity: 0.62,
      envMapIntensity: 1.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    carbon: new THREE.MeshPhysicalMaterial({
      map: carbonTex,
      color: '#ffffff',
      roughness: 0.32,
      metalness: 0.35,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      transparent: true,
    }),
    carbonMatte: new THREE.MeshStandardMaterial({ map: carbonTex, roughness: 0.6, metalness: 0.2 }),
    blackGloss: new THREE.MeshPhysicalMaterial({ color: '#08080a', roughness: 0.15, metalness: 0.4, clearcoat: 1, transparent: true }),
    trim: new THREE.MeshStandardMaterial({ color: '#121216', roughness: 0.55, metalness: 0.3, transparent: true }),
    rubber: new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.88, metalness: 0 }),
    rim: new THREE.MeshPhysicalMaterial({ color: '#1d1e24', roughness: 0.28, metalness: 0.85, clearcoat: 0.6 }),
    rimLip: new THREE.MeshStandardMaterial({ color: '#E60012', roughness: 0.3, metalness: 0.4, emissive: '#E60012', emissiveIntensity: 0.15 }),
    rotor: new THREE.MeshStandardMaterial({ map: createRotorTexture(), roughness: 0.55, metalness: 0.6 }),
    caliper: new THREE.MeshPhysicalMaterial({
      color: '#d0000f',
      roughness: 0.25,
      metalness: 0.2,
      clearcoat: 1,
      emissive: '#E60012',
      emissiveIntensity: 0.1,
    }),
    headlight: new THREE.MeshPhysicalMaterial({
      color: '#0b0c10',
      roughness: 0.08,
      metalness: 0.5,
      clearcoat: 1,
      emissive: '#ffffff',
      emissiveMap: createHeadlightTexture(),
      emissiveIntensity: 2.2,
      toneMapped: false,
    }),
    tail: new THREE.MeshStandardMaterial({ color: '#2a0004', emissive: '#ff1626', emissiveIntensity: 3.2, toneMapped: false }),
    tailHousing: new THREE.MeshPhysicalMaterial({ color: '#09090b', roughness: 0.1, metalness: 0.6, clearcoat: 1 }),
    indicatorL: new THREE.MeshBasicMaterial({ color: '#1a0d02', toneMapped: false }),
    indicatorR: new THREE.MeshBasicMaterial({ color: '#1a0d02', toneMapped: false }),
    chmsl: new THREE.MeshBasicMaterial({ color: '#1a0204', toneMapped: false }),
    engineMetal: new THREE.MeshStandardMaterial({ color: '#3a3c43', roughness: 0.45, metalness: 0.8 }),
    engineRed: new THREE.MeshPhysicalMaterial({ color: '#c4000f', roughness: 0.35, metalness: 0.3, clearcoat: 0.8, emissive: '#E60012', emissiveIntensity: 0.05 }),
    alloy: new THREE.MeshStandardMaterial({ color: '#b9bcc6', roughness: 0.22, metalness: 1 }),
    titanium: new THREE.MeshStandardMaterial({ map: createTitaniumTexture(), roughness: 0.25, metalness: 1 }),
    chassis: new THREE.MeshStandardMaterial({ color: '#2a2c33', roughness: 0.5, metalness: 0.7, emissive: '#E60012', emissiveIntensity: 0 }),
    alcantara: new THREE.MeshStandardMaterial({ color: '#18181c', roughness: 0.95, metalness: 0 }),
    leather: new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.6, metalness: 0.05 }),
    fuelShell: new THREE.MeshPhysicalMaterial({
      color: '#e8e8ee',
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      clearcoat: 1,
      side: THREE.DoubleSide,
    }),
    fuel: new THREE.MeshStandardMaterial({ color: '#ffb02e', emissive: '#ff8a00', emissiveIntensity: 0.6, transparent: true, opacity: 0.75, roughness: 0.2 }),
    pump: new THREE.MeshStandardMaterial({ color: '#2b2d33', roughness: 0.35, metalness: 0.9, emissive: '#E60012', emissiveIntensity: 0 }),
    bayLiner: new THREE.MeshStandardMaterial({ color: '#0e0e11', roughness: 0.8, metalness: 0.2, side: THREE.BackSide }),
    wireLines: new THREE.LineBasicMaterial({ color: '#dbe6ff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
    ghost: createGhostMaterial(),
    rims: Object.fromEntries(rimIds.map((id) => [id, createRimMaterial()])) as Record<SubsystemId, THREE.ShaderMaterial>,
  }
  return cached
}

/** Re-paint the livery (configurator). */
export function applyLivery(primary: string, secondary: string) {
  const m = getCarMaterials()
  const old = m.body.map
  const tex = createLiveryTexture(primary, secondary)
  m.body.map = tex
  m.hood.map = tex
  m.quarter.map = tex
  const green = createGreenhouseTextures(primary, secondary)
  const oldFrame = m.frame.map
  const oldAlpha = m.frame.alphaMap
  m.frame.map = green.map
  m.frame.alphaMap = green.alphaMap
  for (const mat of [m.body, m.hood, m.quarter, m.frame]) mat.needsUpdate = true
  old?.dispose()
  oldFrame?.dispose()
  oldAlpha?.dispose()
}

/** Mutable, damped per-frame effect levels for the car (0..1). */
export const carFx = {
  hoodOpen: 0,
  glassClear: 0,
  xray: 0,
  quarterOpen: 0,
  lightsBoost: 0,
  brakesGlow: 0,
  fuelGlow: 0,
  engineGlow: 0,
}

/**
 * Instantaneous lamp state of the GT-R (written by GTRModel each frame):
 * brake 0..1, indicators on/off, highBeam 0..1 (flash-to-pass).
 */
export const lampFx = { brake: 0, left: false, right: false, highBeam: 0 }
if (import.meta.env.DEV) (window as unknown as { __lamp: typeof lampFx }).__lamp = lampFx

import * as THREE from 'three'
import { PANELS, zToU } from './carDims'

/**
 * All textures are generated at runtime on <canvas> – no external assets.
 * UV convention for the car body lofts: u = along the car (0 = nose, 1 = tail),
 * v = around the cross-section (0 = bottom-left sill, 0.5 = roof centre, 1 = bottom-right sill).
 */

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  return { c, ctx }
}

function finish(c: HTMLCanvasElement, opts: { srgb?: boolean; repeat?: [number, number]; aniso?: number } = {}) {
  const t = new THREE.CanvasTexture(c)
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace
  if (opts.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(opts.repeat[0], opts.repeat[1])
  }
  t.anisotropy = opts.aniso ?? 8
  t.needsUpdate = true
  return t
}

/** deterministic PRNG so textures look identical on every load */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function drawPanelGaps(ctx: CanvasRenderingContext2D, x: (u: number) => number, y: (v: number) => number) {
  const { hood, quarter } = PANELS
  ctx.save()
  ctx.strokeStyle = 'rgba(20,20,26,0.55)'
  ctx.lineWidth = 2
  // hood shut lines
  ctx.strokeRect(x(hood.u0), y(hood.v1), x(hood.u1) - x(hood.u0), y(hood.v0) - y(hood.v1))
  // door shut lines
  for (const [v0, v1] of [
    [0.02, 0.26],
    [0.74, 0.98],
  ]) {
    for (const z of [-0.78, 0.42]) {
      ctx.beginPath()
      ctx.moveTo(x(zToU(z)), y(v0))
      ctx.lineTo(x(zToU(z)), y(v1))
      ctx.stroke()
    }
  }
  // left rear quarter outline (removable panel)
  ctx.beginPath()
  ctx.moveTo(x(quarter.u0), y(quarter.v0))
  ctx.lineTo(x(quarter.u0), y(quarter.v1))
  ctx.lineTo(x(quarter.u1), y(quarter.v1))
  ctx.stroke()
  // signature fender vents behind the front wheels
  ctx.fillStyle = '#111115'
  for (const flip of [false, true]) {
    for (let k = 0; k < 3; k++) {
      const z0 = -0.98 + k * 0.04
      const vv0 = 0.105 + k * 0.006
      const vv1 = 0.165
      const a = flip ? 1 - vv1 : vv0
      const b = flip ? 1 - vv0 : vv1
      ctx.fillRect(x(zToU(z0)), y(b), x(zToU(z0 + 0.02)) - x(zToU(z0)), y(a) - y(b))
    }
  }
  ctx.restore()
}

// ---------------------------------------------------------------------------
// Livery
// ---------------------------------------------------------------------------

export function createLiveryTexture(primary: string, secondary: string) {
  const W = 2048
  const H = 1024
  const { c, ctx } = canvas(W, H)
  const y = (v: number) => (1 - v) * H
  const x = (u: number) => u * W

  // Motorsport white with a very faint pearl gradient
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#E9E9EE')
  g.addColorStop(0.5, '#F6F6F8')
  g.addColorStop(1, '#E9E9EE')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  // Twin centre racing stripes (hood → roof → deck)
  const band = (v0: number, v1: number, color: string, u0 = 0, u1 = 1) => {
    ctx.fillStyle = color
    ctx.fillRect(x(u0), y(v1), x(u1) - x(u0), y(v0) - y(v1))
  }
  for (const s of [-1, 1]) {
    const v = (a: number) => 0.5 + s * a
    const lo = (a: number, b: number) => [Math.min(v(a), v(b)), Math.max(v(a), v(b))] as const
    const [a0, a1] = lo(0.012, 0.062)
    band(a0, a1, primary)
    const [b0, b1] = lo(0.066, 0.074)
    band(b0, b1, secondary)
  }

  // Aggressive lower side stripe – black blade with a crimson pin line and slanted leading edge
  const sideStripe = (vc: number, flip: boolean) => {
    const h = 0.075
    const u0 = 0.16
    const u1 = 0.9
    ctx.save()
    ctx.fillStyle = secondary
    ctx.beginPath()
    ctx.moveTo(x(u0 + 0.06), y(vc + h / 2))
    ctx.lineTo(x(u1), y(vc + h / 2))
    ctx.lineTo(x(u1 - 0.03), y(vc - h / 2))
    ctx.lineTo(x(u0), y(vc - h / 2))
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = primary
    const pin = flip ? -1 : 1
    ctx.beginPath()
    const pv = vc + pin * (h / 2 + 0.012)
    ctx.moveTo(x(u0 + 0.09), y(pv + 0.006))
    ctx.lineTo(x(u1 - 0.02), y(pv + 0.006))
    ctx.lineTo(x(u1 - 0.025), y(pv - 0.006))
    ctx.lineTo(x(u0 + 0.085), y(pv - 0.006))
    ctx.closePath()
    ctx.fill()

    // "APEX" lettering in the blade
    ctx.translate(x(0.62), y(vc))
    if (flip) ctx.rotate(Math.PI)
    ctx.scale(1, 1.0)
    ctx.fillStyle = '#F4F4F6'
    ctx.font = '700 44px "Space Grotesk", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('A P E X', 0, 2)
    ctx.restore()
  }
  sideStripe(0.07, false)
  sideStripe(0.93, true)
  drawPanelGaps(ctx, x, y)

  // subtle panel shading near the sills
  const sill = ctx.createLinearGradient(0, y(0.06), 0, y(0))
  sill.addColorStop(0, 'rgba(0,0,0,0)')
  sill.addColorStop(1, 'rgba(10,10,14,0.85)')
  ctx.fillStyle = sill
  ctx.fillRect(0, y(0.06), W, y(0) - y(0.06))
  const sill2 = ctx.createLinearGradient(0, y(0.94), 0, y(1))
  sill2.addColorStop(0, 'rgba(0,0,0,0)')
  sill2.addColorStop(1, 'rgba(10,10,14,0.85)')
  ctx.fillStyle = sill2
  ctx.fillRect(0, y(1), W, y(0.94) - y(1))

  return finish(c, { aniso: 16 })
}

/** Greenhouse frame: body colour roof with stripes, black window surrounds. */
export function createGreenhouseTextures(primary: string, secondary: string) {
  const W = 1024
  const H = 512
  const color = canvas(W, H)
  const alpha = canvas(W, H)
  const y = (v: number) => (1 - v) * H
  const x = (u: number) => u * W

  color.ctx.fillStyle = '#F2F2F5'
  color.ctx.fillRect(0, 0, W, H)
  // stripes continue over the roof
  for (const s of [-1, 1]) {
    const vv = (a: number) => 0.5 + s * a
    color.ctx.fillStyle = primary
    const a0 = Math.min(vv(0.014), vv(0.075))
    const a1 = Math.max(vv(0.014), vv(0.075))
    color.ctx.fillRect(0, y(a1), W, y(a0) - y(a1))
    color.ctx.fillStyle = secondary
    const b0 = Math.min(vv(0.08), vv(0.09))
    const b1 = Math.max(vv(0.08), vv(0.09))
    color.ctx.fillRect(0, y(b1), W, y(b0) - y(b1))
  }

  // window surrounds (black) & window holes (alpha)
  alpha.ctx.fillStyle = '#fff'
  alpha.ctx.fillRect(0, 0, W, H)

  const poly = (pts: [number, number][], grow: number) => {
    const path = new Path2D()
    pts.forEach(([u, v], i) => {
      const px = x(u)
      const py = y(v)
      if (i === 0) path.moveTo(px, py)
      else path.lineTo(px, py)
    })
    path.closePath()
    color.ctx.save()
    color.ctx.strokeStyle = '#0d0d10'
    color.ctx.fillStyle = '#0d0d10'
    color.ctx.lineWidth = grow
    color.ctx.lineJoin = 'round'
    color.ctx.stroke(path)
    color.ctx.fill(path)
    color.ctx.restore()
    alpha.ctx.fillStyle = '#000'
    alpha.ctx.lineJoin = 'round'
    alpha.ctx.strokeStyle = '#000'
    alpha.ctx.lineWidth = 6
    alpha.ctx.fill(path)
    alpha.ctx.stroke(path)
  }

  // windshield
  poly(
    [
      [0.0, 0.27],
      [0.355, 0.335],
      [0.355, 0.665],
      [0.0, 0.73],
    ],
    12,
  )
  // rear window (fastback)
  poly(
    [
      [0.7, 0.355],
      [0.99, 0.32],
      [0.99, 0.68],
      [0.7, 0.645],
    ],
    12,
  )
  // side windows – left (v ≈ 0..0.3) and right (mirror)
  const side: [number, number][] = [
    [0.1, 0.1],
    [0.34, 0.255],
    [0.56, 0.255],
    [0.68, 0.19],
    [0.74, 0.1],
  ]
  poly(side, 10)
  poly(
    side.map(([u, v]) => [u, 1 - v] as [number, number]),
    10,
  )

  return {
    map: finish(color.c, { aniso: 8 }),
    alphaMap: finish(alpha.c, { srgb: false, aniso: 8 }),
  }
}

// ---------------------------------------------------------------------------
// Carbon fibre weave
// ---------------------------------------------------------------------------

export function createCarbonTexture(repeat: [number, number] = [6, 6]) {
  const S = 256
  const { c, ctx } = canvas(S, S)
  ctx.fillStyle = '#0c0c0f'
  ctx.fillRect(0, 0, S, S)
  const n = 8
  const cell = S / n
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const horiz = (i + j) % 2 === 0
      const gx = i * cell
      const gy = j * cell
      const grad = horiz
        ? ctx.createLinearGradient(gx, gy, gx, gy + cell)
        : ctx.createLinearGradient(gx, gy, gx + cell, gy)
      grad.addColorStop(0, '#141419')
      grad.addColorStop(0.45, '#33333d')
      grad.addColorStop(0.55, '#2a2a33')
      grad.addColorStop(1, '#101014')
      ctx.fillStyle = grad
      ctx.fillRect(gx + 1, gy + 1, cell - 2, cell - 2)
      ctx.strokeStyle = 'rgba(255,255,255,0.04)'
      for (let k = 2; k < cell; k += 4) {
        ctx.beginPath()
        if (horiz) {
          ctx.moveTo(gx + 1, gy + k)
          ctx.lineTo(gx + cell - 1, gy + k)
        } else {
          ctx.moveTo(gx + k, gy + 1)
          ctx.lineTo(gx + k, gy + cell - 1)
        }
        ctx.stroke()
      }
    }
  }
  return finish(c, { repeat })
}

// ---------------------------------------------------------------------------
// Road
// ---------------------------------------------------------------------------

export const ROAD = {
  /** world x of the left road edge */
  x0: -3.2,
  /** world x of the right road edge */
  x1: 11.0,
  /** tile length in metres (texture repeats along z) */
  tile: 24,
  lanes: [0, 3.6, 7.2],
}

export function createAsphaltTexture() {
  const W = 1024
  const H = 1024
  const { c, ctx } = canvas(W, H)
  const width = ROAD.x1 - ROAD.x0
  const px = (wx: number) => ((wx - ROAD.x0) / width) * W
  const pz = (m: number) => (m / ROAD.tile) * H
  const rand = mulberry32(7)

  ctx.fillStyle = '#1b1c20'
  ctx.fillRect(0, 0, W, H)
  // aggregate speckle
  for (let i = 0; i < 26000; i++) {
    const l = 18 + rand() * 30
    ctx.fillStyle = `rgba(${l + 6},${l + 6},${l + 10},${0.25 + rand() * 0.5})`
    ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 1.6, 1 + rand() * 1.6)
  }
  // tyre polish tracks – slightly darker & smoother in each lane
  for (const lx of ROAD.lanes) {
    for (const off of [-0.8, 0.8]) {
      const g = ctx.createLinearGradient(px(lx + off - 0.35), 0, px(lx + off + 0.35), 0)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.5, 'rgba(6,6,10,0.35)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(px(lx + off - 0.35), 0, px(lx + off + 0.35) - px(lx + off - 0.35), H)
    }
  }
  // tar seams
  ctx.strokeStyle = 'rgba(5,5,8,0.6)'
  ctx.lineWidth = 2
  for (let i = 0; i < 5; i++) {
    ctx.beginPath()
    let xx = rand() * W
    ctx.moveTo(xx, 0)
    for (let yy = 0; yy <= H; yy += 32) {
      xx += (rand() - 0.5) * 10
      ctx.lineTo(xx, yy)
    }
    ctx.stroke()
  }

  const paint = (wx: number, wWidth: number, z0: number, z1: number) => {
    ctx.fillStyle = '#d9d9dc'
    ctx.fillRect(px(wx - wWidth / 2), pz(z0), px(wx + wWidth / 2) - px(wx - wWidth / 2), pz(z1) - pz(z0))
  }
  // solid edge lines
  paint(-1.85, 0.16, 0, ROAD.tile)
  paint(9.05, 0.16, 0, ROAD.tile)
  // dashed lane lines: 4m dash / 8m gap
  for (const lx of [1.8, 5.4]) {
    paint(lx, 0.14, 1, 5)
    paint(lx, 0.14, 13, 17)
  }
  // shoulder hatching on the left
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.fillRect(0, 0, px(-1.95), H)

  // wear on paint
  for (let i = 0; i < 6000; i++) {
    ctx.fillStyle = `rgba(27,28,32,${rand() * 0.7})`
    ctx.fillRect(rand() * W, rand() * H, 1.5, 1.5)
  }

  const t = finish(c, { aniso: 16 })
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.RepeatWrapping
  return t
}

export function createConcreteTexture() {
  const W = 512
  const H = 128
  const { c, ctx } = canvas(W, H)
  const rand = mulberry32(11)
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#8c8d92')
  g.addColorStop(0.6, '#6d6e73')
  g.addColorStop(1, '#3a3a3e')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 6000; i++) {
    const l = rand() * 60
    ctx.fillStyle = `rgba(${l},${l},${l},0.12)`
    ctx.fillRect(rand() * W, rand() * H, 2, 2)
  }
  // grime streaks
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(20,20,22,${0.05 + rand() * 0.1})`
    ctx.fillRect(rand() * W, H * 0.4 + rand() * H * 0.3, 2 + rand() * 6, H)
  }
  // panel joint (once per tile)
  ctx.fillStyle = 'rgba(20,20,24,0.9)'
  ctx.fillRect(W - 4, 0, 4, H)
  // reflective band
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.fillRect(0, H * 0.18, W, 6)
  return finish(c, { repeat: [1, 1] })
}

export function createRadialTexture(inner: string, outer = 'rgba(0,0,0,0)') {
  const S = 256
  const { c, ctx } = canvas(S, S)
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  g.addColorStop(0, inner)
  g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, (m) => `${parseFloat(m) * 0.45})`))
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  return finish(c)
}

// ---------------------------------------------------------------------------
// Lighting signatures
// ---------------------------------------------------------------------------

/** Lightning-bolt LED matrix used as the headlight emissive map. */
export function createHeadlightTexture() {
  const W = 512
  const H = 192
  const { c, ctx } = canvas(W, H)
  ctx.fillStyle = '#050507'
  ctx.fillRect(0, 0, W, H)
  // reflector cells
  for (let i = 0; i < 3; i++) {
    const cx = 300 + i * 62
    const g = ctx.createRadialGradient(cx, 100, 2, cx, 100, 30)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.35, '#9fd3ff')
    g.addColorStop(1, 'rgba(30,40,60,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, 100, 30, 0, Math.PI * 2)
    ctx.fill()
  }
  // lightning-bolt DRL
  ctx.strokeStyle = '#ffffff'
  ctx.shadowColor = '#cfe9ff'
  ctx.shadowBlur = 14
  ctx.lineWidth = 9
  ctx.lineJoin = 'miter'
  ctx.beginPath()
  ctx.moveTo(20, 150)
  ctx.lineTo(150, 150)
  ctx.lineTo(205, 60)
  ctx.lineTo(250, 130)
  ctx.lineTo(500, 40)
  ctx.stroke()
  // LED dots along the bolt
  ctx.shadowBlur = 6
  ctx.fillStyle = '#ffffff'
  for (let i = 0; i < 16; i++) {
    ctx.beginPath()
    ctx.arc(30 + i * 7.5, 165, 2.5, 0, Math.PI * 2)
    ctx.fill()
  }
  return finish(c)
}

/** Brake rotor: carbon-ceramic grey with cross-drilled holes. Drawn for RingGeometry planar UVs. */
export function createRotorTexture() {
  const S = 512
  const { c, ctx } = canvas(S, S)
  const cx = S / 2
  const rand = mulberry32(3)
  ctx.fillStyle = '#2b2c31'
  ctx.fillRect(0, 0, S, S)
  for (let i = 0; i < 9000; i++) {
    const l = 30 + rand() * 50
    ctx.fillStyle = `rgba(${l},${l},${l + 4},0.5)`
    ctx.fillRect(rand() * S, rand() * S, 2, 2)
  }
  // swept surface rings
  ctx.strokeStyle = 'rgba(160,160,170,0.08)'
  for (let r = 120; r < 250; r += 3) {
    ctx.beginPath()
    ctx.arc(cx, cx, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  // cross-drilled spiral pattern
  ctx.fillStyle = '#060608'
  for (let k = 0; k < 24; k++) {
    for (let j = 0; j < 4; j++) {
      const a = (k / 24) * Math.PI * 2 + j * 0.09
      const r = 150 + j * 26
      ctx.beginPath()
      ctx.arc(cx + Math.cos(a) * r, cx + Math.sin(a) * r, 5.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return finish(c)
}

/** Lit windows for the distant city skyline. */
export function createWindowsTexture() {
  const W = 256
  const H = 512
  const { c, ctx } = canvas(W, H)
  const rand = mulberry32(21)
  ctx.fillStyle = '#07080c'
  ctx.fillRect(0, 0, W, H)
  for (let y = 6; y < H; y += 12) {
    for (let x = 6; x < W; x += 10) {
      const r = rand()
      if (r > 0.62) {
        const warm = rand() > 0.35
        ctx.fillStyle = warm ? `rgba(255,${180 + rand() * 50},${110 + rand() * 40},${0.5 + rand() * 0.5})` : `rgba(170,200,255,${0.4 + rand() * 0.5})`
        ctx.fillRect(x, y, 6, 7)
      }
    }
  }
  return finish(c, { repeat: [1, 1] })
}

/** Dynamic digital cluster for the cockpit – returns texture + draw fn. */
export function createClusterDisplay() {
  const W = 512
  const H = 192
  const { c, ctx } = canvas(W, H)
  const tex = finish(c, { aniso: 4 })
  const draw = (speed: number, rpm: number, timeScale: number) => {
    ctx.fillStyle = '#05060a'
    ctx.fillRect(0, 0, W, H)
    // rpm arc
    const cx = 120
    const cy = 112
    ctx.lineWidth = 12
    ctx.strokeStyle = '#1b1d24'
    ctx.beginPath()
    ctx.arc(cx, cy, 78, Math.PI * 0.8, Math.PI * 2.2)
    ctx.stroke()
    const frac = Math.min(rpm / 7500, 1)
    ctx.strokeStyle = rpm > 6500 ? '#E60012' : '#F4F4F6'
    ctx.beginPath()
    ctx.arc(cx, cy, 78, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * frac))
    ctx.stroke()
    ctx.fillStyle = '#F4F4F6'
    ctx.font = '700 46px "JetBrains Mono", monospace'
    ctx.textAlign = 'center'
    ctx.fillText(String(Math.round(speed)), cx, cy + 10)
    ctx.font = '500 14px "JetBrains Mono", monospace'
    ctx.fillStyle = '#8a8d99'
    ctx.fillText('KM/H', cx, cy + 32)
    // right side telemetry
    ctx.textAlign = 'left'
    const rows: [string, string][] = [
      ['BOOST', `${(1.05 * timeScale + 0.2).toFixed(2)} BAR`],
      ['OIL', '104 °C'],
      ['AWD F/R', `${Math.round(12 + 6 * Math.sin(performance.now() / 900))}:${Math.round(88 - 6 * Math.sin(performance.now() / 900))}`],
      ['GEAR', '6'],
    ]
    rows.forEach(([k, v], i) => {
      ctx.fillStyle = '#8a8d99'
      ctx.font = '500 15px "JetBrains Mono", monospace'
      ctx.fillText(k, 250, 46 + i * 36)
      ctx.fillStyle = i === 3 ? '#E60012' : '#F4F4F6'
      ctx.font = '700 22px "JetBrains Mono", monospace'
      ctx.fillText(v, 352, 46 + i * 36)
    })
    tex.needsUpdate = true
  }
  draw(142, 3400, 1)
  return { texture: tex, draw }
}

/** Titanium heat-tint gradient (gold → blue → violet) for exhaust pipes. */
export function createTitaniumTexture() {
  const W = 512
  const H = 16
  const { c, ctx } = canvas(W, H)
  const g = ctx.createLinearGradient(0, 0, W, 0)
  g.addColorStop(0, '#9a9ca3')
  g.addColorStop(0.35, '#b6a06a')
  g.addColorStop(0.55, '#6b4fa0')
  g.addColorStop(0.75, '#3b5fb0')
  g.addColorStop(1, '#a5a8b2')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  return finish(c)
}

/**
 * Metallic-flake normal map: tiny randomly tilted facets under the clearcoat.
 * At a distance it averages out; up close / in highlights it sparkles.
 */
export function createFlakeNormalTexture() {
  const S = 256
  const { c, ctx } = canvas(S, S)
  const img = ctx.createImageData(S, S)
  const rand = mulberry32(31)
  for (let y = 0; y < S; y += 2) {
    for (let x = 0; x < S; x += 2) {
      // 2×2 px flakes, each with its own tilt
      const nx = (rand() - 0.5) * 0.9
      const ny = (rand() - 0.5) * 0.9
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
      for (let k = 0; k < 4; k++) {
        const i = ((y + (k >> 1)) * S + x + (k & 1)) * 4
        img.data[i] = (nx * 0.5 + 0.5) * 255
        img.data[i + 1] = (ny * 0.5 + 0.5) * 255
        img.data[i + 2] = (nz * 0.5 + 0.5) * 255
        img.data[i + 3] = 255
      }
    }
  }
  ctx.putImageData(img, 0, 0)
  return finish(c, { srgb: false, repeat: [110, 38], aniso: 4 })
}

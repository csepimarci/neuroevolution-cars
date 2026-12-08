import * as THREE from 'three'

/**
 * Procedural civil-twilight sky: sun ~2° below the horizon ahead-left,
 * Rayleigh-ish blue zenith, warm horizon band, sun-lit cloud undersides and
 * the first stars. Used both for the visible dome and the environment map,
 * so the paint reflects the same sunset the viewer sees.
 */
export function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTime: { value: 0 }, uStars: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform float uTime;
      uniform float uStars;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0; float a = 0.5;
        for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
        return s;
      }
      // ridge line height (elevation of the horizon) for an azimuth, in sin(elevation)
      float ridge(float az, float freq, float seed) {
        float n = 0.0; float amp = 0.5; float f = freq;
        for (int i = 0; i < 4; i++) { n += amp * noise(vec2(az * f, seed)); f *= 2.1; amp *= 0.5; }
        return n;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 sunDir = normalize(vec3(-0.32, -0.06, -1.0));
        float cs = dot(d, sunDir);
        float sunSide = pow(max(0.0, cs * 0.5 + 0.5), 4.0);

        // blue hour: deep indigo zenith, dusky violet mid-sky, a thin ember band low on the sun side
        vec3 zenith = vec3(0.028, 0.04, 0.11);
        vec3 upper = vec3(0.1, 0.13, 0.32);
        vec3 lower = vec3(0.4, 0.21, 0.34);
        vec3 band = vec3(0.95, 0.38, 0.16);
        vec3 col = mix(upper, zenith, smoothstep(0.05, 0.7, h));
        col = mix(mix(lower * 0.4, lower, sunSide), col, smoothstep(-0.02, 0.22, h));
        col += band * exp(-max(h, 0.0) * 22.0) * (0.05 + 0.8 * sunSide);
        col += vec3(1.0, 0.5, 0.25) * pow(max(cs, 0.0), 64.0) * 0.25;

        // a rising moon ahead-right: crisp disc, soft halo, faint maria
        vec3 moonDir = normalize(vec3(0.42, 0.2, -1.0));
        float md = dot(d, moonDir);
        float disc = smoothstep(0.99975, 0.99984, md);
        vec2 mp = (d - moonDir * md).xy * 900.0;
        float maria = 0.82 + 0.18 * noise(mp * 0.35 + 7.0);
        col += vec3(0.07, 0.085, 0.13) * pow(max(md, 0.0), 300.0) + vec3(0.03, 0.035, 0.06) * pow(max(md, 0.0), 30.0);

        if (h > 0.0) {
          vec2 uv = d.xz / (h + 0.1) * 0.55 + vec2(uTime * 0.0015, 0.0);
          float c = smoothstep(0.55, 0.88, fbm(uv * 1.3));
          float thin = smoothstep(0.48, 0.72, fbm(uv * 3.1 + 4.0)) * 0.3;
          vec3 under = mix(vec3(0.045, 0.05, 0.1), vec3(0.6, 0.25, 0.2), sunSide * exp(-h * 3.2));
          float cov = clamp(c + thin * (1.0 - c), 0.0, 1.0) * smoothstep(0.0, 0.08, h);
          col = mix(col, under, cov * 0.85);
          // clouds catch the moonlight
          col += vec3(0.05, 0.06, 0.09) * cov * pow(max(md, 0.0), 40.0);
          vec2 sp = d.xz / (h + 0.35) * 260.0;
          float star = step(0.9965, hash(floor(sp))) * smoothstep(0.12, 0.55, h) * (1.0 - cov);
          col += star * (0.3 + 0.6 * hash(floor(sp) + 3.0)) * uStars;
        }

        // distant mountain ridges: a far, hazy layer and a nearer, darker one,
        // their crests faintly rim-lit on the sunset side
        float az = atan(d.x, -d.z);
        float r1 = 0.012 + 0.055 * ridge(az, 2.2, 3.0);
        float r2 = 0.004 + 0.032 * ridge(az + 1.7, 3.6, 11.0);
        vec3 haze = mix(vec3(0.11, 0.11, 0.21), vec3(0.3, 0.15, 0.2), sunSide);
        if (h < r1) {
          vec3 m1 = mix(haze, vec3(0.03, 0.034, 0.07), 0.4);
          m1 += vec3(0.5, 0.22, 0.12) * smoothstep(r1 - 0.004, r1, h) * sunSide * 0.5;
          col = m1;
        }
        if (h < r2) {
          vec3 m2 = vec3(0.016, 0.018, 0.034);
          m2 += vec3(0.4, 0.18, 0.1) * smoothstep(r2 - 0.003, r2, h) * sunSide * 0.35;
          col = m2;
        }
        // the glow of a city below the horizon, strongest around the road ahead/behind
        float city = exp(-abs(h) * 40.0) * (0.35 + 0.65 * pow(abs(d.z), 2.0));
        col += vec3(0.2, 0.11, 0.06) * city * 0.6;

        // the moon sits above the ridges, behind thin cloud
        if (h > r1) col = mix(col, vec3(1.25, 1.2, 1.05) * maria, disc);
        col = mix(col, vec3(0.03, 0.032, 0.05), smoothstep(0.0, -0.08, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/** Grayscale roughness map for a wet road: polished wheel tracks and puddles in the ruts. */
export function createWetRoughness(roadX0: number, roadX1: number, tile: number, lanes: number[]) {
  const W = 512
  const H = 512
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  const width = roadX1 - roadX0
  const px = (wx: number) => ((wx - roadX0) / width) * W
  ctx.fillStyle = 'rgb(150,150,150)'
  ctx.fillRect(0, 0, W, H)
  let seed = 99
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  // polished, water-filled wheel paths
  for (const lx of lanes) {
    for (const off of [-0.85, 0.85]) {
      const x = px(lx + off)
      const g = ctx.createLinearGradient(x - 18, 0, x + 18, 0)
      g.addColorStop(0, 'rgba(60,60,60,0)')
      g.addColorStop(0.5, 'rgba(60,60,60,0.85)')
      g.addColorStop(1, 'rgba(60,60,60,0)')
      ctx.fillStyle = g
      ctx.fillRect(x - 18, 0, 36, H)
    }
  }
  // puddles
  for (let i = 0; i < 70; i++) {
    const lane = lanes[Math.floor(rnd() * lanes.length)]
    const x = px(lane + (rnd() < 0.5 ? -0.85 : 0.85) + (rnd() - 0.5) * 0.8)
    const y = rnd() * H
    const rx = 8 + rnd() * 22
    const ry = rx * (2 + rnd() * 3)
    const g = ctx.createRadialGradient(x, y, 0, x, y, 1)
    g.addColorStop(0, 'rgba(10,10,10,0.95)')
    g.addColorStop(0.7, 'rgba(10,10,10,0.7)')
    g.addColorStop(1, 'rgba(10,10,10,0)')
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(rx, ry)
    ctx.translate(-x, -y)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, 1, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  // fine aggregate breakup
  const img = ctx.getImageData(0, 0, W, H)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 26
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, img.data[i] + n))
  }
  ctx.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  void tile
  return t
}

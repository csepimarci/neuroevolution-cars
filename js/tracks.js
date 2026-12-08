/*
 * Track definitions and geometry.
 *
 * Each track is a closed centre line plus a width. From that we build:
 *  - an evenly spaced centre line (one point every SPACING px) used to measure
 *    progress (how far along the lap a car is),
 *  - left/right wall polylines the cars can crash into,
 *  - a uniform spatial grid so ray casts and collision checks only look at
 *    wall segments near the car.
 *
 * The world is always 1200 x 800 units; the renderer scales it to the screen.
 */
(function () {
  const NS = (globalThis.CarAI = globalThis.CarAI || {});

  const WORLD = { w: 1200, h: 800 };
  const SPACING = 10;
  const GRID_CELL = 90;

  // ---- shape helpers ---------------------------------------------------------

  function parametric(fn, samples = 2400) {
    const pts = [];
    for (let i = 0; i < samples; i++) pts.push(fn((i / samples) * Math.PI * 2));
    return pts;
  }

  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

  function lerpT(a, b, ta, tb, t) {
    const f = tb - ta === 0 ? 0 : (t - ta) / (tb - ta);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  }

  // Centripetal Catmull-Rom spline through closed control points (no loops/cusps).
  function catmullRomClosed(pts, samples = 40) {
    const out = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      const t0 = 0;
      const t1 = t0 + Math.sqrt(dist(p0, p1));
      const t2 = t1 + Math.sqrt(dist(p1, p2));
      const t3 = t2 + Math.sqrt(dist(p2, p3));
      for (let s = 0; s < samples; s++) {
        const t = t1 + ((t2 - t1) * s) / samples;
        const a1 = lerpT(p0, p1, t0, t1, t), a2 = lerpT(p1, p2, t1, t2, t), a3 = lerpT(p2, p3, t2, t3, t);
        const b1 = lerpT(a1, a2, t0, t2, t), b2 = lerpT(a2, a3, t1, t3, t);
        out.push(lerpT(b1, b2, t1, t2, t));
      }
    }
    return out;
  }

  function resampleClosed(pts, spacing) {
    const n = pts.length;
    const cum = [0];
    for (let i = 0; i < n; i++) cum.push(cum[i] + dist(pts[i], pts[(i + 1) % n]));
    const total = cum[n];
    const count = Math.max(16, Math.round(total / spacing));
    const step = total / count;
    const out = [];
    let seg = 0;
    for (let k = 0; k < count; k++) {
      const target = k * step;
      while (cum[seg + 1] < target) seg++;
      const a = pts[seg], b = pts[(seg + 1) % n];
      const len = cum[seg + 1] - cum[seg];
      const f = len > 0 ? (target - cum[seg]) / len : 0;
      out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
    return { points: out, length: total };
  }

  // ---- the curriculum: easy -> expert ---------------------------------------

  const DEFS = [
    {
      id: "oval",
      name: "Oval",
      difficulty: "Easy",
      width: 92,
      blurb: "Two long gentle curves. Cars only need to learn 'keep turning a bit'.",
      shape: () => parametric((t) => [600 + 450 * Math.cos(t), 400 + 265 * Math.sin(t)]),
    },
    {
      id: "square",
      name: "Rounded Square",
      difficulty: "Easy",
      width: 86,
      blurb: "Straights followed by real corners: cars must turn harder, then straighten out.",
      shape: () =>
        parametric((t) => {
          const c = Math.cos(t), s = Math.sin(t);
          return [600 + 480 * Math.sign(c) * Math.pow(Math.abs(c), 0.5), 400 + 300 * Math.sign(s) * Math.pow(Math.abs(s), 0.5)];
        }),
    },
    {
      id: "bean",
      name: "Bean",
      difficulty: "Medium",
      width: 80,
      blurb: "The bottom edge bends the 'wrong' way, so the cars meet their first left-hand bend.",
      shape: () =>
        parametric((t) => {
          const d = t - Math.PI / 2;
          return [600 + 460 * Math.cos(t), 400 + 275 * Math.sin(t) - 175 * Math.exp(-(d * d) / 0.35)];
        }),
    },
    {
      id: "waves",
      name: "Waves",
      difficulty: "Medium",
      width: 76,
      blurb: "Five lobes: constant left-right-left steering with no straights to rest on.",
      shape: () =>
        parametric((t) => {
          const r = 1 + 0.12 * Math.sin(5 * t);
          return [600 + 440 * r * Math.cos(t), 400 + 285 * r * Math.sin(t)];
        }),
    },
    {
      id: "hairpin",
      name: "Hairpin Valley",
      difficulty: "Hard",
      width: 70,
      blurb: "A narrow 180° hairpin. Arriving at full speed means crashing: cars must learn to brake.",
      shape: () =>
        catmullRomClosed([
          [600, 702], [160, 662], [100, 400], [180, 140], [400, 112], [500, 170], [520, 290],
          [520, 390], [543, 447], [600, 470], [657, 447], [680, 390], [680, 290], [700, 170],
          [800, 112], [1040, 140], [1100, 400], [1040, 662],
        ]),
    },
    {
      id: "gp",
      name: "Grand Prix",
      difficulty: "Expert",
      width: 64,
      blurb: "Everything at once on a narrow road: chicane, hairpin, S-bend and fast straights.",
      shape: () =>
        catmullRomClosed([
          [450, 110], [700, 135], [950, 110], [1080, 180], [1100, 290], [1045, 400], [1100, 510],
          [1080, 670], [900, 705], [790, 660], [780, 540], [780, 440], [758, 387], [705, 365],
          [652, 387], [630, 440], [630, 540], [615, 660], [470, 705], [260, 690], [120, 600],
          [155, 495], [220, 405], [175, 310], [140, 170], [260, 105],
        ]),
    },
  ];

  // ---- spatial grid ------------------------------------------------------------

  class SegmentGrid {
    constructor(segs, cell) {
      this.segs = segs; // Float64Array [ax, ay, bx, by, ...]
      this.cell = cell;
      this.cols = Math.ceil(WORLD.w / cell) + 1;
      this.rows = Math.ceil(WORLD.h / cell) + 1;
      this.cells = Array.from({ length: this.cols * this.rows }, () => []);
      this.marks = new Int32Array(segs.length / 4);
      this.stamp = 0;
      for (let s = 0; s < segs.length / 4; s++) {
        const ax = segs[s * 4], ay = segs[s * 4 + 1], bx = segs[s * 4 + 2], by = segs[s * 4 + 3];
        const c0 = this.col(Math.min(ax, bx)), c1 = this.col(Math.max(ax, bx));
        const r0 = this.row(Math.min(ay, by)), r1 = this.row(Math.max(ay, by));
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.cells[r * this.cols + c].push(s);
      }
    }
    col(x) {
      return Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.cell)));
    }
    row(y) {
      return Math.max(0, Math.min(this.rows - 1, Math.floor(y / this.cell)));
    }
    // Writes unique segment indices inside the box into `out`; returns how many.
    query(x0, y0, x1, y1, out) {
      this.stamp++;
      let n = 0;
      const c0 = this.col(x0), c1 = this.col(x1), r0 = this.row(y0), r1 = this.row(y1);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const list = this.cells[r * this.cols + c];
          for (let i = 0; i < list.length; i++) {
            const s = list[i];
            if (this.marks[s] !== this.stamp) {
              this.marks[s] = this.stamp;
              out[n++] = s;
            }
          }
        }
      }
      return n;
    }
  }

  // ---- building ---------------------------------------------------------------

  function buildTrack(def, index) {
    const { points: center, length } = resampleClosed(def.shape(), SPACING);
    const n = center.length;
    const half = def.width / 2;
    const left = [], right = [], tangents = [];
    for (let i = 0; i < n; i++) {
      const p = center[(i - 1 + n) % n], q = center[(i + 1) % n];
      let tx = q[0] - p[0], ty = q[1] - p[1];
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      tangents.push([tx, ty]);
      const nx = -ty, ny = tx;
      left.push([center[i][0] + nx * half, center[i][1] + ny * half]);
      right.push([center[i][0] - nx * half, center[i][1] - ny * half]);
    }
    const segs = new Float64Array(n * 2 * 4);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      segs.set([left[i][0], left[i][1], left[j][0], left[j][1]], i * 4);
      segs.set([right[i][0], right[i][1], right[j][0], right[j][1]], (n + i) * 4);
    }
    const cx = new Float64Array(n), cy = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      cx[i] = center[i][0];
      cy[i] = center[i][1];
    }
    return {
      index,
      id: def.id,
      name: def.name,
      difficulty: def.difficulty,
      blurb: def.blurb,
      width: def.width,
      n,
      length,
      center,
      cx,
      cy,
      left,
      right,
      tangents,
      segs,
      grid: new SegmentGrid(segs, GRID_CELL),
      start: { x: center[0][0], y: center[0][1], angle: Math.atan2(tangents[0][1], tangents[0][0]) },
    };
  }

  function segIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
    const den = rx * sy - ry * sx;
    if (den === 0) return false;
    const qx = cx - ax, qy = cy - ay;
    const t = (qx * sy - qy * sx) / den;
    const u = (qx * ry - qy * rx) / den;
    return t > 0 && t < 1 && u > 0 && u < 1;
  }

  // Sanity checks used by the benchmark page: tightest corner and broken walls.
  function validateTrack(track) {
    const n = track.n, c = track.center;
    let minRadius = Infinity, minAt = null;
    for (let i = 0; i < n; i++) {
      const a = c[(i - 3 + n) % n], b = c[i], d = c[(i + 3) % n];
      const ab = dist(a, b), bd = dist(b, d), ad = dist(a, d);
      const area2 = Math.abs((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]));
      const r = area2 < 1e-9 ? Infinity : (ab * bd * ad) / (2 * area2);
      if (r < minRadius) {
        minRadius = r;
        minAt = b.map(Math.round);
      }
    }
    const s = track.segs, m = s.length / 4;
    let crossings = 0;
    for (let i = 0; i < m; i++) {
      for (let j = i + 2; j < m; j++) {
        if (i === 0 && j === n - 1) continue;
        if (i === n && j === 2 * n - 1) continue;
        if (segIntersect(s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3], s[j * 4], s[j * 4 + 1], s[j * 4 + 2], s[j * 4 + 3])) crossings++;
      }
    }
    return { minRadius, minAt, halfWidth: track.width / 2, wallCrossings: crossings, length: track.length, points: n };
  }

  let cache = null;
  function getTracks() {
    if (!cache) cache = DEFS.map(buildTrack);
    return cache;
  }

  NS.WORLD = WORLD;
  NS.TRACK_DEFS = DEFS;
  NS.getTracks = getTracks;
  NS.validateTrack = validateTrack;
})();

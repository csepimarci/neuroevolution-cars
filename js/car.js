/*
 * The car: simple top-down physics, 7 distance sensors, and a neural-network
 * "brain" that turns sensor readings into steering + throttle every tick.
 *
 * One tick = 1/60 of a simulated second.
 */
(function () {
  const NS = (globalThis.CarAI = globalThis.CarAI || {});

  const DEG = Math.PI / 180;
  const CFG = {
    sensorAngles: [-90, -50, -20, 0, 20, 50, 90].map((d) => d * DEG),
    rayLength: 180,
    length: 22,
    width: 11,
    maxSpeed: 9, // px per tick  (= 540 px/s)
    accel: 0.3,
    brake: 0.4,
    friction: 0.985,
    maxTurn: 0.05, // radians per tick at full lock
    stallTicks: 100, // no forward progress for this long -> eliminated
    wrongWayPoints: 15, // drove this many centre-line points backwards -> eliminated
  };
  const INPUTS = CFG.sensorAngles.length + 1; // rays + own speed
  const OUTPUTS = 2; // steering, throttle

  const candidates = new Int32Array(4096);

  class Car {
    constructor(brain, track) {
      this.brain = brain;
      this.sensors = new Float64Array(CFG.sensorAngles.length); // 0..1, 1 = nothing in range
      this.hits = new Float64Array(CFG.sensorAngles.length * 2);
      this.inputs = new Float64Array(INPUTS);
      this.steer = 0;
      this.throttle = 0;
      this.reset(track);
    }

    reset(track) {
      this.x = track.start.x;
      this.y = track.start.y;
      this.angle = track.start.angle;
      this.speed = 0;
      this.alive = true;
      this.finished = false;
      this.deathCause = null;
      this.idx = 0;
      this.progress = 0;
      this.maxProgress = 0;
      this.lastImprove = 0;
      this.ticks = 0;
      this.finishTick = 0;
      this.path = [this.x, this.y];
    }

    get active() {
      return this.alive && !this.finished;
    }

    die(cause) {
      this.alive = false;
      this.deathCause = cause;
    }

    update(track, lapsTarget) {
      if (!this.active) return;
      const grid = track.grid, segs = track.segs;
      const R = CFG.rayLength + 10;
      const count = grid.query(this.x - R, this.y - R, this.x + R, this.y + R, candidates);

      // 1. Sense: cast rays, keep the nearest wall hit per ray.
      for (let r = 0; r < CFG.sensorAngles.length; r++) {
        const a = this.angle + CFG.sensorAngles[r];
        const dx = Math.cos(a) * CFG.rayLength, dy = Math.sin(a) * CFG.rayLength;
        let best = 1;
        for (let k = 0; k < count; k++) {
          const s = candidates[k] * 4;
          const ax = segs[s], ay = segs[s + 1];
          const sx = segs[s + 2] - ax, sy = segs[s + 3] - ay;
          const den = dx * sy - dy * sx;
          if (den === 0) continue;
          const qx = ax - this.x, qy = ay - this.y;
          const t = (qx * sy - qy * sx) / den;
          if (t < 0 || t >= best) continue;
          const u = (qx * dy - qy * dx) / den;
          if (u < 0 || u > 1) continue;
          best = t;
        }
        this.sensors[r] = best;
        this.hits[r * 2] = this.x + dx * best;
        this.hits[r * 2 + 1] = this.y + dy * best;
      }

      // 2. Think.
      const inp = this.inputs;
      for (let r = 0; r < this.sensors.length; r++) inp[r] = this.sensors[r];
      inp[this.sensors.length] = this.speed / CFG.maxSpeed;
      const out = this.brain.forward(inp);
      this.steer = out[0];
      this.throttle = out[1];

      // 3. Act: physics.
      this.speed += this.throttle >= 0 ? this.throttle * CFG.accel : this.throttle * CFG.brake;
      this.speed *= CFG.friction;
      if (this.speed < 0) this.speed = 0;
      if (this.speed > CFG.maxSpeed) this.speed = CFG.maxSpeed;
      this.angle += this.steer * CFG.maxTurn * Math.min(1, this.speed / 2);
      this.x += Math.cos(this.angle) * this.speed;
      this.y += Math.sin(this.angle) * this.speed;
      this.ticks++;
      if ((this.ticks & 3) === 0) this.path.push(this.x, this.y);

      // 4. Collision: any edge of the car's rectangle crossing a wall.
      if (this.collides(segs, count)) {
        this.die("crash");
        return;
      }

      // 5. Progress along the centre line (handles wrap-around at the start line).
      const n = track.n, cx = track.cx, cy = track.cy;
      let bestI = this.idx, bestD = Infinity;
      for (let k = -6; k <= 16; k++) {
        const j = (this.idx + k + n) % n;
        const ddx = cx[j] - this.x, ddy = cy[j] - this.y;
        const d = ddx * ddx + ddy * ddy;
        if (d < bestD) {
          bestD = d;
          bestI = j;
        }
      }
      let delta = bestI - this.idx;
      if (delta > n / 2) delta -= n;
      if (delta < -n / 2) delta += n;
      this.progress += delta;
      this.idx = bestI;
      if (this.progress > this.maxProgress) {
        this.maxProgress = this.progress;
        this.lastImprove = this.ticks;
      }
      if (this.maxProgress >= n * lapsTarget) {
        this.finished = true;
        this.finishTick = this.ticks;
        this.path.push(this.x, this.y);
      } else if (this.progress < this.maxProgress - CFG.wrongWayPoints) {
        this.die("wrong-way");
      } else if (this.ticks - this.lastImprove > CFG.stallTicks) {
        this.die("stalled");
      }
    }

    corners() {
      const c = Math.cos(this.angle), s = Math.sin(this.angle);
      const hl = CFG.length / 2, hw = CFG.width / 2;
      return [
        this.x + c * hl - s * hw, this.y + s * hl + c * hw,
        this.x + c * hl + s * hw, this.y + s * hl - c * hw,
        this.x - c * hl + s * hw, this.y - s * hl - c * hw,
        this.x - c * hl - s * hw, this.y - s * hl + c * hw,
      ];
    }

    collides(segs, count) {
      const p = this.corners();
      for (let e = 0; e < 4; e++) {
        const ax = p[e * 2], ay = p[e * 2 + 1];
        const bx = p[((e + 1) % 4) * 2], by = p[((e + 1) % 4) * 2 + 1];
        const rx = bx - ax, ry = by - ay;
        for (let k = 0; k < count; k++) {
          const s = candidates[k] * 4;
          const cx = segs[s], cy = segs[s + 1];
          const sx = segs[s + 2] - cx, sy = segs[s + 3] - cy;
          const den = rx * sy - ry * sx;
          if (den === 0) continue;
          const qx = cx - ax, qy = cy - ay;
          const t = (qx * sy - qy * sx) / den;
          if (t < 0 || t > 1) continue;
          const u = (qx * ry - qy * rx) / den;
          if (u >= 0 && u <= 1) return true;
        }
      }
      return false;
    }
  }

  NS.Car = Car;
  NS.CAR = CFG;
  NS.CAR_INPUTS = INPUTS;
  NS.CAR_OUTPUTS = OUTPUTS;
})();

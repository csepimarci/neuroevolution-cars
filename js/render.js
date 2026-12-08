/*
 * Draws the track and the cars onto the main canvas.
 * The track is pre-rendered once into an off-screen canvas per track/size.
 */
(function () {
  const NS = (globalThis.CarAI = globalThis.CarAI || {});

  class WorldRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.bg = document.createElement("canvas");
      this.bgKey = null;
      this.resize();
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.max(1, Math.round(r.width * dpr));
      this.canvas.height = Math.max(1, Math.round(r.height * dpr));
      const sx = this.canvas.width / NS.WORLD.w, sy = this.canvas.height / NS.WORLD.h;
      this.scale = Math.min(sx, sy);
      this.ox = (this.canvas.width - NS.WORLD.w * this.scale) / 2;
      this.oy = (this.canvas.height - NS.WORLD.h * this.scale) / 2;
      this.bgKey = null;
    }

    toWorld(ctx) {
      ctx.setTransform(this.scale, 0, 0, this.scale, this.ox, this.oy);
    }

    drawTrack(track) {
      const key = track.id + ":" + this.canvas.width + "x" + this.canvas.height;
      if (key === this.bgKey) return;
      this.bgKey = key;
      const c = this.bg;
      c.width = this.canvas.width;
      c.height = this.canvas.height;
      const ctx = c.getContext("2d");

      const g = ctx.createRadialGradient(c.width / 2, c.height / 2, 50, c.width / 2, c.height / 2, c.width * 0.7);
      g.addColorStop(0, "#1c2a20");
      g.addColorStop(1, "#121a15");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, c.width, c.height);

      this.toWorld(ctx);
      const poly = (pts) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
      };

      // Asphalt: the centre line stroked as wide as the road.
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      poly(track.center);
      ctx.strokeStyle = "#2b2f37";
      ctx.lineWidth = track.width;
      ctx.stroke();

      // Centre dashes.
      poly(track.center);
      ctx.setLineDash([14, 18]);
      ctx.strokeStyle = "rgba(255,255,255,0.13)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);

      // Kerbs: white line with red dashes on top.
      for (const wall of [track.left, track.right]) {
        poly(wall);
        ctx.strokeStyle = "#e9ecf2";
        ctx.lineWidth = 3;
        ctx.stroke();
        poly(wall);
        ctx.setLineDash([10, 10]);
        ctx.strokeStyle = "#d9463f";
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Chequered start/finish line.
      const s = track.start, t = track.tangents[0];
      const nx = -t[1], ny = t[0];
      const half = track.width / 2, sq = 5;
      const cols = Math.floor(track.width / sq);
      for (let row = 0; row < 2; row++) {
        for (let k = 0; k < cols; k++) {
          ctx.fillStyle = (k + row) % 2 ? "#f4f4f4" : "#151515";
          const off = -half + k * sq;
          const along = row * sq - sq;
          const x = s.x + nx * off + t[0] * along, y = s.y + ny * off + t[1] * along;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(Math.atan2(t[1], t[0]));
          ctx.fillRect(0, 0, sq, sq);
          ctx.restore();
        }
      }

      // Direction arrow just after the start.
      const a = track.center[6];
      const ang = Math.atan2(track.tangents[6][1], track.tangents[6][0]);
      ctx.save();
      ctx.translate(a[0], a[1]);
      ctx.rotate(ang);
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-6, -9);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-6, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    carShape(ctx, car, fill, stroke) {
      const L = NS.CAR.length, W = NS.CAR.width;
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(-L / 2, -W / 2, L, W, 3);
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      // windscreen
      ctx.fillStyle = "rgba(10,12,16,0.55)";
      ctx.fillRect(L / 2 - 8, -W / 2 + 2, 4, W - 4);
      ctx.restore();
    }

    path(ctx, arr) {
      if (!arr || arr.length < 4) return;
      ctx.beginPath();
      ctx.moveTo(arr[0], arr[1]);
      for (let i = 2; i < arr.length; i += 2) ctx.lineTo(arr[i], arr[i + 1]);
      ctx.stroke();
    }

    draw(sim, opts) {
      const ctx = this.ctx;
      const track = sim.track;
      this.drawTrack(track);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.bg, 0, 0);
      this.toWorld(ctx);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      // Ghost: last generation's best path.
      if (opts.showGhost && sim.ghost) {
        ctx.setLineDash([6, 7]);
        ctx.strokeStyle = "rgba(255,201,77,0.45)";
        ctx.lineWidth = 2;
        this.path(ctx, sim.ghost);
        ctx.setLineDash([]);
      }

      // Crash marks.
      if (opts.showDead) {
        ctx.strokeStyle = "rgba(255,107,107,0.6)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const c of sim.cars) {
          if (c.alive) continue;
          ctx.moveTo(c.x - 4, c.y - 4);
          ctx.lineTo(c.x + 4, c.y + 4);
          ctx.moveTo(c.x + 4, c.y - 4);
          ctx.lineTo(c.x - 4, c.y + 4);
        }
        ctx.stroke();
      }

      const leader = sim.leader();
      const elites = sim.generation > 1 ? sim.opts.elites : 0;

      // Ordinary cars first, then the champion, then the leader on top.
      for (let i = sim.cars.length - 1; i >= 0; i--) {
        const c = sim.cars[i];
        if (!c.alive || c === leader) continue;
        if (c.finished) this.carShape(ctx, c, "#3ddc84");
        else if (i === 0 && elites) this.carShape(ctx, c, "#8fc1ff", "#ffffff");
        else this.carShape(ctx, c, "rgba(120,170,255,0.55)");
      }

      if (leader) {
        ctx.strokeStyle = "rgba(255,201,77,0.8)";
        ctx.lineWidth = 2;
        this.path(ctx, leader.path.concat ? leader.path.concat([leader.x, leader.y]) : leader.path);
        if (opts.showSensors && leader.active) {
          for (let r = 0; r < leader.sensors.length; r++) {
            const d = leader.sensors[r];
            const hx = leader.hits[r * 2], hy = leader.hits[r * 2 + 1];
            const col = d < 0.25 ? "255,95,95" : d < 0.55 ? "255,201,77" : "110,220,140";
            ctx.strokeStyle = `rgba(${col},0.75)`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(leader.x, leader.y);
            ctx.lineTo(hx, hy);
            ctx.stroke();
            if (d < 1) {
              ctx.fillStyle = `rgb(${col})`;
              ctx.beginPath();
              ctx.arc(hx, hy, 3, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        this.carShape(ctx, leader, leader.finished ? "#3ddc84" : "#ffc94d", "#1a1a1a");
      }
    }
  }

  NS.WorldRenderer = WorldRenderer;
})();

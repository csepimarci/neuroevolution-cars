/*
 * Learning curve: best and average progress (% of the target distance) per
 * generation, with dashed separators where the curriculum moved to a new
 * track. Crosshair + tooltip on hover.
 */
(function () {
  const NS = (globalThis.CarAI = globalThis.CarAI || {});

  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  class LearningChart {
    constructor(canvas, tip) {
      this.canvas = canvas;
      this.tip = tip;
      this.ctx = canvas.getContext("2d");
      this.history = [];
      this.tracks = [];
      this.hover = -1;
      this.colors = {
        best: css("--series-1"),
        avg: css("--series-2"),
        text: css("--text-primary"),
        muted: css("--text-secondary"),
        surface: css("--surface-1"),
        grid: "#2a2d34",
      };
      canvas.addEventListener("mousemove", (e) => this.onMove(e));
      canvas.addEventListener("mouseleave", () => {
        this.hover = -1;
        this.tip.classList.remove("show");
        this.draw();
      });
      this.resize();
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = r.width;
      this.h = r.height;
      this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
      this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
      this.draw();
    }

    setData(history, tracks) {
      this.history = history;
      this.tracks = tracks;
      this.draw();
    }

    get pad() {
      return { l: 40, r: 92, t: 22, b: 24 };
    }

    xDomain() {
      const n = this.history.length;
      const first = n ? this.history[0].generation : 1;
      const last = n ? this.history[n - 1].generation : 1;
      return [first, Math.max(first + 9, last)];
    }

    x(gen) {
      const p = this.pad, [a, b] = this.xDomain();
      return p.l + ((gen - a) / (b - a)) * (this.w - p.l - p.r);
    }

    y(pct) {
      const p = this.pad;
      return p.t + (1 - pct / 100) * (this.h - p.t - p.b);
    }

    draw() {
      const ctx = this.ctx, c = this.colors, p = this.pad, H = this.history;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);
      ctx.font = "11.5px system-ui, sans-serif";

      // Grid + y labels.
      ctx.lineWidth = 1;
      for (const v of [0, 25, 50, 75, 100]) {
        const yy = Math.round(this.y(v)) + 0.5;
        ctx.strokeStyle = c.grid;
        ctx.beginPath();
        ctx.moveTo(p.l, yy);
        ctx.lineTo(this.w - p.r, yy);
        ctx.stroke();
        ctx.fillStyle = c.muted;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(v + "%", p.l - 8, yy);
      }

      // X ticks.
      const [a, b] = this.xDomain();
      const span = b - a;
      const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => span / s <= 8) || 2000;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (let g = Math.ceil(a / step) * step; g <= b; g += step) {
        ctx.fillStyle = c.muted;
        ctx.fillText(String(g), this.x(g), this.h - p.b + 6);
      }
      ctx.textAlign = "left";
      ctx.fillText("generation", this.w - p.r + 6, this.h - p.b + 6);

      if (!H.length) {
        ctx.fillStyle = c.muted;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("The first generation is driving…", (p.l + this.w - p.r) / 2, this.h / 2);
        return;
      }

      // Track separators + names.
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = "#6b7280";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      let segStart = 0;
      for (let i = 0; i <= H.length; i++) {
        if (i === H.length || (i > 0 && H[i].trackIndex !== H[i - 1].trackIndex)) {
          const t = this.tracks[H[segStart].trackIndex];
          const x0 = this.x(H[segStart].generation - (segStart > 0 ? 0.5 : 0));
          if (segStart > 0) {
            ctx.beginPath();
            ctx.moveTo(Math.round(x0) + 0.5, p.t - 14);
            ctx.lineTo(Math.round(x0) + 0.5, this.h - p.b);
            ctx.stroke();
          }
          const x1 = i < H.length ? this.x(H[i].generation - 0.5) : this.x(H[H.length - 1].generation);
          if (t && x1 - x0 > 30) {
            ctx.fillStyle = c.muted;
            ctx.save();
            ctx.beginPath();
            ctx.rect(x0, 0, Math.max(0, x1 - x0), p.t);
            ctx.clip();
            ctx.fillText(`${t.index + 1}. ${t.name}`, x0 + 4, 3);
            ctx.restore();
          }
          segStart = i;
        }
      }
      ctx.setLineDash([]);

      // Series lines.
      const line = (key, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.beginPath();
        for (let i = 0; i < H.length; i++) {
          const X = this.x(H[i].generation), Y = this.y(H[i][key]);
          if (i === 0) ctx.moveTo(X, Y);
          else ctx.lineTo(X, Y);
        }
        ctx.stroke();
        if (H.length === 1) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(this.x(H[0].generation), this.y(H[0][key]), 4, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      line("avgPct", c.avg);
      line("bestPct", c.best);

      // Direct labels at the right end, nudged apart if they collide.
      const last = H[H.length - 1];
      let yb = this.y(last.bestPct), ya = this.y(last.avgPct);
      if (Math.abs(yb - ya) < 15) {
        const mid = (yb + ya) / 2;
        yb = mid - 8;
        ya = mid + 8;
      }
      const xl = this.x(last.generation) + 8;
      const label = (yy, color, text) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(xl, yy);
        ctx.lineTo(xl + 10, yy);
        ctx.stroke();
        ctx.fillStyle = c.text;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(text, xl + 14, yy);
      };
      label(yb, c.best, `Best ${Math.round(last.bestPct)}%`);
      label(ya, c.avg, `Avg ${Math.round(last.avgPct)}%`);

      // Hover crosshair.
      if (this.hover >= 0 && this.hover < H.length) {
        const s = H[this.hover];
        const X = Math.round(this.x(s.generation)) + 0.5;
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(X, p.t);
        ctx.lineTo(X, this.h - p.b);
        ctx.stroke();
        for (const [key, color] of [["avgPct", c.avg], ["bestPct", c.best]]) {
          ctx.fillStyle = color;
          ctx.strokeStyle = c.surface;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(X, this.y(s[key]), 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    onMove(e) {
      const H = this.history;
      if (!H.length) return;
      const r = this.canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      let best = 0, bd = Infinity;
      for (let i = 0; i < H.length; i++) {
        const d = Math.abs(this.x(H[i].generation) - mx);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      this.hover = best;
      const s = H[best];
      const t = this.tracks[s.trackIndex];
      const k = s.causes;
      this.tip.innerHTML =
        `<div class="tt-head">Generation ${s.generation} · ${t ? t.name : ""} #${s.trackGen}</div>` +
        `<div class="tt-row"><i class="line l-best"></i>Best car<b>${s.bestPct.toFixed(1)}%</b></div>` +
        `<div class="tt-row"><i class="line l-avg"></i>Average<b>${s.avgPct.toFixed(1)}%</b></div>` +
        `<div class="tt-row">Finished<b>${s.finished}</b></div>` +
        `<div class="tt-row">Crashed / stalled / wrong way<b>${k.crash} / ${k.stalled} / ${k["wrong-way"]}</b></div>` +
        (s.bestTime ? `<div class="tt-row">Finish time<b>${s.bestTime.toFixed(1)} s</b></div>` : "");
      this.tip.classList.add("show");
      const tw = this.tip.offsetWidth;
      const X = this.x(s.generation);
      this.tip.style.left = (X + 14 + tw > this.w ? X - 14 - tw : X + 14) + "px";
      this.tip.style.top = "8px";
      this.draw();
    }
  }

  NS.LearningChart = LearningChart;
})();

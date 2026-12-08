/*
 * Live picture of one car's neural network: nodes coloured by activation,
 * connections coloured by weight sign and drawn thicker for larger weights.
 */
(function () {
  const NS = (globalThis.CarAI = globalThis.CarAI || {});

  const POS = [51, 140, 235]; // rgb for positive (blue)
  const NEG = [235, 98, 99]; // rgb for negative (red)
  const INPUT_LABELS = ["ray −90°", "ray −50°", "ray −20°", "ray 0°", "ray +20°", "ray +50°", "ray +90°", "speed"];

  class NetView {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.resize();
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = r.width;
      this.h = r.height;
      this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
      this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
    }

    draw(net, car) {
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);
      if (!net) return;
      const sizes = net.sizes;
      const left = 66, right = this.w - 86, top = 14, bottom = this.h - 14;
      const xs = sizes.map((_, l) => left + ((right - left) * l) / (sizes.length - 1));
      const ys = sizes.map((n) => Array.from({ length: n }, (_, i) => (n === 1 ? (top + bottom) / 2 : top + ((bottom - top) * i) / (n - 1))));
      // Centre the output layer vertically with a sensible gap.
      const outN = sizes[sizes.length - 1];
      ys[ys.length - 1] = Array.from({ length: outN }, (_, i) => (top + bottom) / 2 + (i - (outN - 1) / 2) * 70);

      // Connections.
      const w = net.w;
      let k = 0;
      for (let l = 1; l < sizes.length; l++) {
        for (let j = 0; j < sizes[l]; j++) {
          k++; // bias
          for (let i = 0; i < sizes[l - 1]; i++) {
            const wt = w[k++];
            const a = Math.min(1, Math.abs(wt) / 2.5);
            if (a < 0.08) continue;
            const col = wt >= 0 ? POS : NEG;
            ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${0.12 + a * 0.55})`;
            ctx.lineWidth = 0.5 + a * 2.2;
            ctx.beginPath();
            ctx.moveTo(xs[l - 1], ys[l - 1][i]);
            ctx.lineTo(xs[l], ys[l][j]);
            ctx.stroke();
          }
        }
      }

      // Nodes.
      ctx.font = "11px system-ui, sans-serif";
      ctx.textBaseline = "middle";
      for (let l = 0; l < sizes.length; l++) {
        const act = net.activations[l];
        const gap = sizes[l] > 1 ? (bottom - top) / (sizes[l] - 1) : 99;
        const r = l === sizes.length - 1 ? 9 : Math.max(3, Math.min(7, gap / 2 - 1));
        for (let i = 0; i < sizes[l]; i++) {
          const v = act[i];
          const col = v >= 0 ? POS : NEG;
          const m = Math.min(1, Math.abs(v));
          ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${0.15 + 0.85 * m})`;
          ctx.strokeStyle = "#5b616d";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(xs[l], ys[l][i], r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (l === 0) {
            ctx.fillStyle = "#9c9c9c";
            ctx.textAlign = "right";
            ctx.fillText(INPUT_LABELS[i] || `in ${i}`, xs[l] - 12, ys[l][i]);
          }
        }
      }

      // Output labels with live values.
      const out = net.activations[sizes.length - 1];
      const steer = out[0], thr = out[1];
      ctx.textAlign = "left";
      const ox = xs[xs.length - 1] + 15;
      ctx.fillStyle = "#efefef";
      ctx.fillText("steer", ox, ys[ys.length - 1][0] - 8);
      ctx.fillStyle = "#9c9c9c";
      ctx.fillText(Math.abs(steer) < 0.1 ? "straight" : (steer < 0 ? "left " : "right ") + Math.abs(steer).toFixed(2), ox, ys[ys.length - 1][0] + 7);
      ctx.fillStyle = "#efefef";
      ctx.fillText("throttle", ox, ys[ys.length - 1][1] - 8);
      ctx.fillStyle = "#9c9c9c";
      ctx.fillText((thr >= 0 ? "gas " : "brake ") + Math.abs(thr).toFixed(2), ox, ys[ys.length - 1][1] + 7);

      if (car) {
        ctx.fillStyle = "#9c9c9c";
        ctx.textAlign = "right";
        ctx.fillText(`${(car.speed * NS.TICKS_PER_SECOND).toFixed(0)} px/s`, this.w - 6, this.h - 8);
      }
    }
  }

  NS.NetView = NetView;
})();

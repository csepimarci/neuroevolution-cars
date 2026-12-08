/*
 * Headless benchmark: trains through the whole curriculum without drawing
 * anything and measures how many generations each track takes.
 *
 * URL options:  bench.html?seeds=5&maxGens=120&transfer=0&pop=50
 */
(function () {
  const NS = globalThis.CarAI;
  const out = document.getElementById("out");
  const q = new URLSearchParams(location.search);
  const seeds = +(q.get("seeds") || 5);
  const maxGens = +(q.get("maxGens") || 120);
  const transfer = q.get("transfer") === "1";
  const pop = +(q.get("pop") || NS.SIM_DEFAULTS.popSize);

  const log = (s = "") => {
    out.textContent += s + "\n";
  };
  const pad = (s, n) => String(s).padEnd(n);
  const lpad = (s, n) => String(s).padStart(n);
  const tick = () => new Promise((r) => setTimeout(r, 0));

  async function run() {
    const tracks = NS.getTracks();
    log("TRACK CHECK");
    log(pad("track", 16) + pad("length px", 11) + pad("width", 7) + pad("tightest r", 22) + "wall crossings");
    for (const t of tracks) {
      const v = NS.validateTrack(t);
      log(pad(t.name, 16) + pad(Math.round(v.length), 11) + pad(t.width, 7) + pad(v.minRadius.toFixed(1) + " @" + v.minAt, 22) + v.wallCrossings);
    }
    log();
    log(`TRAINING  seeds=${seeds}  population=${pop}  transfer=${transfer}  give up after ${maxGens} generations per track`);
    log();

    const results = []; // results[seed][track] = {gens, simSeconds, wallMs, time}
    for (let s = 1; s <= seeds; s++) {
      NS.rng.seed(s * 7919);
      const sim = new NS.Simulation({ transfer, popSize: pop });
      const per = tracks.map(() => ({ gens: null, simSeconds: 0, wallMs: 0, time: null }));
      let ticksAtTrackStart = 0;
      let wallAtTrackStart = performance.now();
      let current = 0;
      sim.on((ev) => {
        if (ev.type === "mastered") {
          per[ev.trackIndex].gens = ev.trackGen;
          per[ev.trackIndex].time = ev.time;
        }
      });
      const t0 = performance.now();
      while (true) {
        const sliceEnd = performance.now() + 40;
        while (performance.now() < sliceEnd) {
          sim.step();
          if (sim.trackIndex !== current) break;
        }
        if (sim.trackIndex !== current || sim.complete) {
          per[current].simSeconds = (sim.totalTicks - ticksAtTrackStart) / NS.TICKS_PER_SECOND;
          per[current].wallMs = performance.now() - wallAtTrackStart;
          ticksAtTrackStart = sim.totalTicks;
          wallAtTrackStart = performance.now();
          if (sim.complete) break;
          current = sim.trackIndex;
        } else if (sim.trackGen > maxGens) {
          per[current].simSeconds = (sim.totalTicks - ticksAtTrackStart) / NS.TICKS_PER_SECOND;
          per[current].wallMs = performance.now() - wallAtTrackStart;
          if (current === tracks.length - 1) break;
          ticksAtTrackStart = sim.totalTicks;
          wallAtTrackStart = performance.now();
          current++;
          sim.switchTrack(current);
        }
        await tick();
      }
      results.push(per);
      log(
        `seed ${s}: ` +
          per.map((p, i) => `${tracks[i].name}=${p.gens ?? "FAIL"}`).join("  ") +
          `   (${((performance.now() - t0) / 1000).toFixed(1)} s wall)`
      );
    }

    log();
    log("SUMMARY (median over seeds)");
    log(pad("track", 16) + lpad("gens", 6) + lpad("solved", 8) + lpad("sim time", 10) + lpad("wall time", 11) + lpad("2-lap time", 12));
    const med = (a) => {
      const b = a.filter((x) => x !== null).sort((x, y) => x - y);
      return b.length ? b[Math.floor((b.length - 1) / 2)] : null;
    };
    const summary = tracks.map((t, i) => {
      const col = results.map((r) => r[i]);
      const row = {
        track: t.name,
        gens: med(col.map((c) => c.gens)),
        solved: col.filter((c) => c.gens !== null).length,
        simSeconds: med(col.map((c) => c.simSeconds)),
        wallMs: med(col.map((c) => c.wallMs)),
        time: med(col.map((c) => c.time)),
      };
      log(
        pad(t.name, 16) +
          lpad(row.gens ?? "-", 6) +
          lpad(`${row.solved}/${seeds}`, 8) +
          lpad(row.simSeconds.toFixed(0) + " s", 10) +
          lpad((row.wallMs / 1000).toFixed(2) + " s", 11) +
          lpad(row.time ? row.time.toFixed(1) + " s" : "-", 12)
      );
      return row;
    });
    globalThis.benchResults = { seeds, pop, transfer, maxGens, results, summary };
    log();
    log("done");
    document.title = "done";
  }

  run();
})();

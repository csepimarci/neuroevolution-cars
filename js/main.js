/*
 * Wires the simulation to the page: animation loop, controls, stats,
 * event log, banners.
 */
(function () {
  const NS = globalThis.CarAI;
  const $ = (id) => document.getElementById(id);

  const sim = new NS.Simulation({ popSize: 50, transfer: false });
  const world = new NS.WorldRenderer($("world"));
  const chart = new NS.LearningChart($("chart"), $("chartTip"));
  const netView = new NS.NetView($("net"));
  const view = { showSensors: true, showGhost: true, showDead: true };

  let paused = false;
  let speed = 2;
  let chartDirty = true;
  let tracksDirty = true;

  // ---- tracks list & selector ---------------------------------------------------

  const trackItems = [];
  sim.tracks.forEach((t, i) => {
    const opt = document.createElement("option");
    opt.value = i;
    opt.textContent = `${i + 1}. ${t.name} (${t.difficulty})`;
    $("trackSelect").appendChild(opt);

    const li = document.createElement("li");
    li.title = t.blurb;
    li.innerHTML = `<span class="num">${i + 1}</span><span class="name">${t.name}<span class="diff">${t.difficulty}</span></span><span class="status"></span>`;
    li.addEventListener("click", () => goToTrack(i));
    $("trackList").appendChild(li);
    trackItems.push(li);
  });

  function goToTrack(i) {
    if (i === sim.trackIndex) return;
    sim.switchTrack(i);
  }

  function updateTrackList() {
    sim.trackStats.forEach((ts, i) => {
      const li = trackItems[i];
      li.classList.toggle("current", i === sim.trackIndex);
      const st = li.querySelector(".status");
      st.className = "status";
      if (ts.status === "mastered") {
        st.classList.add("ok");
        st.textContent = `${ts.masteredAt} gen${ts.masteredAt === 1 ? "" : "s"}` + (ts.bestTime ? ` · ${ts.bestTime.toFixed(1)} s` : "");
      } else if (ts.status === "training") {
        st.classList.add("run");
        st.textContent = `gen ${i === sim.trackIndex ? sim.trackGen : ts.generations} · best ${Math.round(ts.bestPct)}%`;
      } else {
        st.textContent = "";
      }
    });
    $("trackSelect").value = sim.trackIndex;
  }

  // ---- log & banner --------------------------------------------------------------

  function log(text, cls) {
    const li = document.createElement("li");
    if (cls) li.className = cls;
    const g = document.createElement("span");
    g.className = "g";
    g.textContent = `#${sim.generation}`;
    li.appendChild(g);
    li.appendChild(document.createTextNode(text));
    const ul = $("log");
    ul.insertBefore(li, ul.firstChild);
    while (ul.children.length > 200) ul.removeChild(ul.lastChild);
  }

  let bannerTimer = null;
  function banner(title, small, ms = 2600) {
    const b = $("banner");
    b.textContent = title;
    if (small) {
      const s = document.createElement("small");
      s.textContent = small;
      b.appendChild(s);
    }
    b.classList.add("show");
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => b.classList.remove("show"), ms);
  }

  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  sim.on((ev) => {
    const t = sim.tracks[ev.trackIndex];
    if (ev.type === "generation") {
      const s = ev.stats, k = s.causes;
      const parts = [`${k.crash} crashed`];
      if (k.stalled) parts.push(`${k.stalled} stalled`);
      if (k["wrong-way"]) parts.push(`${k["wrong-way"]} turned around`);
      if (k.timeout) parts.push(`${k.timeout} out of time`);
      if (s.finished) parts.push(`${s.finished} finished`);
      log(`${t.name} gen ${s.trackGen}: best ${s.bestPct.toFixed(0)}%${ev.improved ? " ★ new record" : ""} · ${parts.join(", ")}`, ev.improved ? "big" : "");
      chartDirty = tracksDirty = true;
    } else if (ev.type === "firstLap") {
      log(`🏁 First full lap on ${t.name}, generation ${ev.trackGen}`, "good");
      banner("🏁 First full lap!", `${t.name}, generation ${ev.trackGen}`);
    } else if (ev.type === "mastered") {
      const laps = sim.opts.lapsToMaster;
      const next = sim.opts.autoAdvance && ev.trackIndex < sim.tracks.length - 1 ? sim.tracks[ev.trackIndex + 1] : null;
      log(`✅ ${t.name} mastered in ${plural(ev.trackGen, "generation")}` + (ev.time ? ` (${plural(laps, "lap")} in ${ev.time.toFixed(1)} s)` : ""), "good");
      banner(`✅ ${t.name} mastered in ${plural(ev.trackGen, "generation")}`, next ? `Next up: ${next.name} (${next.difficulty})` : "");
      tracksDirty = true;
    } else if (ev.type === "track") {
      log(`➡ Track ${ev.trackIndex + 1}: ${t.name} (${t.difficulty}), ${sim.opts.transfer ? "keeping the trained brains" : "starting again from random brains"}`, "big");
      if (ev.manual) banner(`${t.name}`, t.blurb);
      tracksDirty = chartDirty = true;
    } else if (ev.type === "complete") {
      log("🏆 All tracks mastered! Training continues on the last track to get faster.", "good");
      setTimeout(() => banner("🏆 All tracks mastered!", "Training continues on the last track to set faster times."), 2700);
    }
  });

  // ---- controls -----------------------------------------------------------------

  function setPaused(p) {
    paused = p;
    $("btnPlay").textContent = paused ? "Play" : "Pause";
  }
  $("btnPlay").addEventListener("click", () => setPaused(!paused));
  $("speed").addEventListener("change", (e) => {
    speed = e.target.value === "max" ? "max" : +e.target.value;
  });
  $("btnSkip").addEventListener("click", () => sim.skipGeneration());
  $("trackSelect").addEventListener("change", (e) => goToTrack(+e.target.value));

  function restart(trackIndex = 0) {
    sim.resetAll(trackIndex);
    $("log").innerHTML = "";
    log(`Restarted: ${plural(sim.opts.popSize, "car")} with random brains on ${sim.track.name}`, "big");
    banner("Generation 1", `${plural(sim.opts.popSize, "random brain")} take the wheel. Expect crashes.`);
    chartDirty = tracksDirty = true;
  }
  $("btnRestart").addEventListener("click", () => restart(0));

  const bindRange = (id, outId, key, fmt) => {
    const el = $(id);
    const apply = () => {
      sim.opts[key] = +el.value;
      $(outId).textContent = fmt(+el.value);
    };
    el.addEventListener("input", apply);
    apply();
  };
  bindRange("pop", "popOut", "popSize", (v) => v);
  bindRange("rate", "rateOut", "mutationRate", (v) => v.toFixed(2));
  bindRange("strength", "strOut", "mutationStrength", (v) => v.toFixed(2));
  bindRange("laps", "lapsOut", "lapsToMaster", (v) => v);

  $("hidden").addEventListener("change", (e) => {
    sim.opts.hidden = +e.target.value;
    $("howHidden").textContent = e.target.value;
    restart(sim.trackIndex);
  });
  $("autoAdvance").addEventListener("change", (e) => (sim.opts.autoAdvance = e.target.checked));
  $("transfer").addEventListener("change", (e) => (sim.opts.transfer = e.target.checked));
  $("showSensors").addEventListener("change", (e) => (view.showSensors = e.target.checked));
  $("showGhost").addEventListener("change", (e) => (view.showGhost = e.target.checked));
  $("showDead").addEventListener("change", (e) => (view.showDead = e.target.checked));
  $("howLink").addEventListener("click", (e) => {
    e.preventDefault();
    $("how").scrollIntoView({ behavior: "smooth" });
  });

  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, select, textarea, button")) return;
    if (e.code === "Space") {
      e.preventDefault();
      setPaused(!paused);
    } else if (e.key === "n" || e.key === "N") sim.skipGeneration();
    else if (e.key === "r" || e.key === "R") restart(0);
  });

  window.addEventListener("resize", () => {
    world.resize();
    chart.resize();
    netView.resize();
  });

  // ---- per-frame UI ---------------------------------------------------------------

  const setText = (id, text) => {
    const el = $(id);
    if (el.textContent !== text) el.textContent = text;
  };
  const fmtTime = (s) => (s < 60 ? `${s.toFixed(0)} s` : `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, "0")} s`);

  let lastChart = 0, lastSlow = 0, rateT = performance.now(), rateTicks = 0;

  function updateUI(now) {
    const t = sim.track, ts = sim.trackStats[sim.trackIndex];
    const leader = sim.leader();
    setText("hudGen", String(sim.generation));
    setText("hudTrack", `Track ${t.index + 1}/${sim.tracks.length} · ${t.name} (${t.difficulty})`);
    setText("hudAlive", `Driving ${sim.activeCount()} / ${sim.cars.length}`);

    netView.draw(leader ? leader.brain : null, leader);

    if (now - lastSlow > 150) {
      lastSlow = now;
      const target = t.n * sim.opts.lapsToMaster;
      setText("stTrackGen", String(sim.trackGen));
      setText("stLeader", leader ? `${Math.min(100, (leader.maxProgress / target) * 100).toFixed(0)}%` : "–");
      setText("stBest", sim.trackGen > 1 || ts.bestPct > 0 ? `${ts.bestPct.toFixed(0)}%` : "–");
      setText("stTime", ts.bestTime ? `${ts.bestTime.toFixed(1)} s` : "–");
      setText("stMut", (sim.opts.mutationStrength * sim.mutationBoost).toFixed(2));
      setText("stSimTime", fmtTime(sim.totalTicks / NS.TICKS_PER_SECOND));
      if (tracksDirty) {
        updateTrackList();
        tracksDirty = false;
      }
    }

    if (now - rateT > 600) {
      const sims = (sim.totalTicks - rateTicks) / NS.TICKS_PER_SECOND;
      const real = (now - rateT) / 1000;
      setText("speedReadout", paused ? "paused" : `≈ ${(sims / real).toFixed(1)}× real time`);
      rateT = now;
      rateTicks = sim.totalTicks;
    }

    if (chartDirty && now - lastChart > 250) {
      chart.setData(sim.history, sim.tracks);
      chartDirty = false;
      lastChart = now;
    }
  }

  function frame(now) {
    if (!paused) {
      if (speed === "max") {
        const end = performance.now() + 14;
        do sim.step();
        while (performance.now() < end);
      } else {
        for (let i = 0; i < speed; i++) sim.step();
      }
    }
    world.draw(sim, view);
    updateUI(now);
    requestAnimationFrame(frame);
  }

  rateTicks = sim.totalTicks;
  log(`${plural(sim.opts.popSize, "car")} with random brains start on ${sim.track.name}`, "big");
  banner("Generation 1", `${plural(sim.opts.popSize, "random brain")} take the wheel. Expect crashes.`, 3200);
  updateTrackList();
  requestAnimationFrame(frame);

  NS.app = { sim, world, chart, netView };
})();

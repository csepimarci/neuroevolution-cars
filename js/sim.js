/*
 * The simulation: one population of cars on one track at a time.
 *
 * A "generation" = every car drives from the start line until it crashes,
 * stalls, turns around, runs out of time or completes the target laps.
 * Then fitness is scored, the genetic algorithm breeds the next generation,
 * and everyone is reset to the start line.
 *
 * A track counts as mastered when at least one car completes `lapsToMaster`
 * laps. With auto-advance on, the population then moves to the next track,
 * keeping its brains (transfer learning) unless that option is turned off.
 *
 * No DOM access here, so the same code drives the visual page and the
 * headless benchmark page.
 */
(function () {
  const NS = (globalThis.CarAI = globalThis.CarAI || {});

  const DEFAULTS = {
    popSize: 50,
    hidden: 10,
    lapsToMaster: 2,
    elites: 4,
    selectTop: 0.2,
    crossoverRate: 0.6,
    immigrants: 2,
    mutationRate: 0.1,
    mutationStrength: 0.3,
    adaptiveMutation: true,
    transfer: false,
    autoAdvance: true,
  };

  const TICKS_PER_SECOND = 60;

  class Simulation {
    constructor(opts = {}) {
      this.opts = Object.assign({}, DEFAULTS, opts);
      this.tracks = NS.getTracks();
      this.listeners = [];
      this.resetAll();
    }

    on(fn) {
      this.listeners.push(fn);
    }

    emit(ev) {
      ev.generation = this.generation;
      ev.trackIndex = this.trackIndex;
      ev.trackGen = this.trackGen;
      for (const fn of this.listeners) fn(ev);
    }

    get sizes() {
      return [NS.CAR_INPUTS, this.opts.hidden, NS.CAR_OUTPUTS];
    }

    get track() {
      return this.tracks[this.trackIndex];
    }

    randomGenomes() {
      return Array.from({ length: this.opts.popSize }, () => NS.NeuralNet.randomWeights(this.sizes));
    }

    // Fresh random brains, back to track `trackIndex` (default: the first).
    resetAll(trackIndex = 0) {
      this.generation = 0;
      this.totalTicks = 0;
      this.history = [];
      this.trackStats = this.tracks.map(() => ({
        status: "waiting",
        generations: 0,
        masteredAt: null,
        firstLapGen: null,
        bestPct: 0,
        bestTime: null,
        startedAtGen: null,
      }));
      this.complete = false;
      this.enterTrack(trackIndex);
      this.startGeneration(this.randomGenomes());
    }

    enterTrack(i) {
      this.trackIndex = i;
      this.trackGen = 0;
      this.trackBest = -Infinity;
      this.stagnant = 0;
      this.mutationBoost = 1;
      this.ghost = null;
      const ts = this.trackStats[i];
      if (ts.status !== "mastered") ts.status = "training";
      if (ts.startedAtGen === null) ts.startedAtGen = this.generation + 1;
    }

    // Jump to a track mid-run (from the UI).
    switchTrack(i) {
      const genomes = this.opts.transfer ? this.rankedGenomes() : this.randomGenomes();
      this.enterTrack(i);
      this.emit({ type: "track", manual: true });
      this.startGeneration(this.resize(genomes));
    }

    rankedGenomes() {
      return this.cars
        .slice()
        .sort((a, b) => b.maxProgress - a.maxProgress)
        .map((c) => c.brain.w);
    }

    // Keep the population at popSize after the user changes it.
    resize(genomes) {
      const out = genomes.slice(0, this.opts.popSize);
      while (out.length < this.opts.popSize) out.push(NS.NeuralNet.randomWeights(this.sizes));
      return out;
    }

    startGeneration(genomes) {
      this.generation++;
      this.trackGen++;
      const t = this.track;
      this.cars = genomes.map((g) => new NS.Car(new NS.NeuralNet(this.sizes, g), t));
      this.tick = 0;
      // Enough time for a slow-but-steady car (about 2.2 px/tick average) to finish.
      this.maxTicks = Math.ceil((t.length * this.opts.lapsToMaster) / 2.2) + 120;
    }

    activeCount() {
      let n = 0;
      for (const c of this.cars) if (c.active) n++;
      return n;
    }

    // The car currently furthest along (finished cars included).
    leader() {
      let best = null;
      for (const c of this.cars) {
        if (!c.alive && !c.finished) continue;
        if (!best || c.maxProgress > best.maxProgress) best = c;
      }
      return best;
    }

    step() {
      const t = this.track, laps = this.opts.lapsToMaster;
      let active = 0;
      for (const c of this.cars) {
        c.update(t, laps);
        if (c.active) active++;
      }
      this.tick++;
      this.totalTicks++;
      if (active === 0 || this.tick >= this.maxTicks) this.endGeneration();
    }

    // Kill the current generation early (UI "skip" button).
    skipGeneration() {
      this.endGeneration();
    }

    endGeneration() {
      const t = this.track, n = t.n, laps = this.opts.lapsToMaster;
      const causes = { crash: 0, stalled: 0, "wrong-way": 0, timeout: 0 };
      for (const c of this.cars) {
        if (c.active) c.die("timeout");
        if (c.deathCause) causes[c.deathCause]++;
        // Fitness = laps of progress, + up to 1 bonus point for finishing fast.
        c.fitness = c.maxProgress / n + (c.finished ? 1 - c.finishTick / this.maxTicks : 0);
      }
      const ranked = this.cars.slice().sort((a, b) => b.fitness - a.fitness);
      const best = ranked[0];
      const pct = (c) => Math.max(0, Math.min(1, c.maxProgress / (n * laps))) * 100;
      const finished = this.cars.filter((c) => c.finished).length;
      const ts = this.trackStats[this.trackIndex];

      const stats = {
        generation: this.generation,
        trackIndex: this.trackIndex,
        trackGen: this.trackGen,
        bestPct: pct(best),
        avgPct: this.cars.reduce((s, c) => s + pct(c), 0) / this.cars.length,
        finished,
        causes,
        ticks: this.tick,
        bestTime: best.finished ? best.finishTick / TICKS_PER_SECOND : null,
        mutationStrength: this.opts.mutationStrength * this.mutationBoost,
      };
      this.history.push(stats);
      ts.generations = this.trackGen;
      ts.bestPct = Math.max(ts.bestPct, stats.bestPct);
      if (stats.bestTime !== null && (ts.bestTime === null || stats.bestTime < ts.bestTime)) ts.bestTime = stats.bestTime;

      // Adaptive mutation: if nothing improves for a while, take bigger steps.
      const improved = best.fitness > this.trackBest + 1e-9;
      if (improved) {
        this.trackBest = best.fitness;
        this.stagnant = 0;
        this.mutationBoost = 1;
      } else {
        this.stagnant++;
        if (this.opts.adaptiveMutation && this.stagnant >= 4) this.mutationBoost = Math.min(3, this.mutationBoost * 1.25);
      }

      this.ghost = Float32Array.from(best.path);
      this.champion = Float64Array.from(best.brain.w);
      this.emit({ type: "generation", stats, improved });

      if (ts.firstLapGen === null && best.maxProgress >= n) {
        ts.firstLapGen = this.trackGen;
        this.emit({ type: "firstLap" });
      }

      const genomes = NS.nextGeneration(
        ranked.map((c) => c.brain.w),
        {
          popSize: this.opts.popSize,
          elites: this.opts.elites,
          selectTop: this.opts.selectTop,
          crossoverRate: this.opts.crossoverRate,
          immigrants: this.opts.immigrants,
          rate: this.opts.mutationRate,
          strength: this.opts.mutationStrength * this.mutationBoost,
          sizes: this.sizes,
        }
      );

      if (finished > 0 && ts.status !== "mastered") {
        ts.status = "mastered";
        ts.masteredAt = this.trackGen;
        this.emit({ type: "mastered", time: stats.bestTime });
        if (this.opts.autoAdvance) {
          if (this.trackIndex < this.tracks.length - 1) {
            this.enterTrack(this.trackIndex + 1);
            this.emit({ type: "track", manual: false });
            this.startGeneration(this.opts.transfer ? genomes : this.randomGenomes());
            return;
          }
          if (!this.complete) {
            this.complete = true;
            this.emit({ type: "complete" });
          }
        }
      }
      this.startGeneration(genomes);
    }
  }

  NS.Simulation = Simulation;
  NS.SIM_DEFAULTS = DEFAULTS;
  NS.TICKS_PER_SECOND = TICKS_PER_SECOND;
})();

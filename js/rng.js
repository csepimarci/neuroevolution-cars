/*
 * Seedable random number generator (mulberry32) + Gaussian samples.
 * Every random decision in the simulation goes through here, so a run
 * started with the same seed is exactly reproducible.
 */
(function () {
  const NS = (globalThis.CarAI = globalThis.CarAI || {});

  let state = (Math.random() * 4294967296) >>> 0;
  let spare = null;

  function seed(s) {
    state = s >>> 0;
    spare = null;
  }

  function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Standard normal sample (Marsaglia polar method).
  function gaussian() {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    let u, v, s;
    do {
      u = random() * 2 - 1;
      v = random() * 2 - 1;
      s = u * u + v * v;
    } while (s >= 1 || s === 0);
    const m = Math.sqrt((-2 * Math.log(s)) / s);
    spare = v * m;
    return u * m;
  }

  NS.rng = { seed, random, gaussian };
})();

/*
 * Genetic algorithm that evolves the network weights (neuroevolution).
 *
 * Given last generation's genomes sorted best-first, it builds the next one:
 *   1. Elitism    - the top few are copied unchanged (the best car never gets lost).
 *   2. Selection  - parents are drawn from the top `selectTop` fraction,
 *                   biased towards better ranks.
 *   3. Crossover  - a child takes each neuron's whole set of incoming
 *                   weights from one parent or the other.
 *   4. Mutation   - each weight has `rate` chance to get Gaussian noise
 *                   of size `strength` (and a small chance to be re-rolled).
 *   5. Immigrants - a couple of completely random brains keep diversity up.
 */
(function () {
  const NS = (globalThis.CarAI = globalThis.CarAI || {});
  const { random, gaussian } = NS.rng;

  function pickParent(pool) {
    // Squaring a uniform number favours low indices (= better cars).
    const r = random();
    return pool[Math.floor(r * r * pool.length)];
  }

  function crossover(a, b, blocks) {
    const child = new Float64Array(a.length);
    for (const [s, e] of blocks) {
      const src = random() < 0.5 ? a : b;
      for (let i = s; i < e; i++) child[i] = src[i];
    }
    return child;
  }

  function mutate(w, rate, strength) {
    let changed = 0;
    for (let i = 0; i < w.length; i++) {
      if (random() < rate) {
        if (random() < 0.05) w[i] = random() * 2 - 1;
        else w[i] += gaussian() * strength;
        if (w[i] > 4) w[i] = 4;
        if (w[i] < -4) w[i] = -4;
        changed++;
      }
    }
    if (changed === 0) {
      const i = Math.floor(random() * w.length);
      w[i] += gaussian() * strength;
    }
    return w;
  }

  /**
   * @param {Float64Array[]} ranked genomes, best first
   * @param {object} o {popSize, elites, selectTop, crossoverRate, rate, strength, immigrants, sizes}
   */
  function nextGeneration(ranked, o) {
    const blocks = NS.NeuralNet.neuronBlocks(o.sizes);
    const out = [];
    const elites = Math.min(o.elites, ranked.length, o.popSize);
    for (let i = 0; i < elites; i++) out.push(Float64Array.from(ranked[i]));
    const pool = ranked.slice(0, Math.max(2, Math.round(ranked.length * o.selectTop)));
    const immigrants = Math.min(o.immigrants, o.popSize - out.length);
    while (out.length < o.popSize - immigrants) {
      const a = pickParent(pool);
      const child = random() < o.crossoverRate ? crossover(a, pickParent(pool), blocks) : Float64Array.from(a);
      out.push(mutate(child, o.rate, o.strength));
    }
    while (out.length < o.popSize) out.push(NS.NeuralNet.randomWeights(o.sizes));
    return out;
  }

  NS.nextGeneration = nextGeneration;
})();

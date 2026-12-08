/*
 * A tiny fully-connected feed-forward neural network.
 *
 * Weights live in one flat Float64Array so the genetic algorithm can treat a
 * brain as a plain list of numbers (the "genome"). Layout, layer by layer and
 * neuron by neuron:  [bias, w_from_input_0, w_from_input_1, ...].
 * Every neuron uses tanh, so all outputs are in [-1, 1].
 */
(function () {
  const NS = (globalThis.CarAI = globalThis.CarAI || {});

  class NeuralNet {
    constructor(sizes, weights) {
      this.sizes = sizes.slice();
      this.count = NeuralNet.weightCount(sizes);
      if (weights) {
        if (weights.length !== this.count) throw new Error("Genome size does not match network shape");
        this.w = Float64Array.from(weights);
      } else {
        this.w = NeuralNet.randomWeights(sizes);
      }
      this.activations = sizes.map((n) => new Float64Array(n));
    }

    static weightCount(sizes) {
      let c = 0;
      for (let l = 1; l < sizes.length; l++) c += (sizes[l - 1] + 1) * sizes[l];
      return c;
    }

    static randomWeights(sizes) {
      const w = new Float64Array(NeuralNet.weightCount(sizes));
      for (let i = 0; i < w.length; i++) w[i] = NS.rng.random() * 2 - 1;
      return w;
    }

    // Index ranges of each neuron's incoming weights (used for crossover).
    static neuronBlocks(sizes) {
      const blocks = [];
      let k = 0;
      for (let l = 1; l < sizes.length; l++) {
        const len = sizes[l - 1] + 1;
        for (let j = 0; j < sizes[l]; j++) {
          blocks.push([k, k + len]);
          k += len;
        }
      }
      return blocks;
    }

    forward(input) {
      const a0 = this.activations[0];
      for (let i = 0; i < a0.length; i++) a0[i] = input[i];
      const w = this.w;
      let k = 0;
      for (let l = 1; l < this.sizes.length; l++) {
        const prev = this.activations[l - 1];
        const cur = this.activations[l];
        for (let j = 0; j < cur.length; j++) {
          let sum = w[k++]; // bias
          for (let i = 0; i < prev.length; i++) sum += w[k++] * prev[i];
          cur[j] = Math.tanh(sum);
        }
      }
      return this.activations[this.activations.length - 1];
    }
  }

  NS.NeuralNet = NeuralNet;
})();

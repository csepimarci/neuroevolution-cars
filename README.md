# Neuroevolution Cars

Watch a population of neural-network cars **learn to drive** in your browser. Every
generation they start at the line, most of them crash, the best ones get bred and
mutated, everyone resets and they try again until one completes two laps. Then they
move on to a harder track.

**▶ Live demo: [csepimarci.github.io/neuroevolution-cars](https://csepimarci.github.io/neuroevolution-cars/)**

**No install, no build, no dependencies.** It is plain HTML + JavaScript.

## Run it

- **Online:** open the [live demo](https://csepimarci.github.io/neuroevolution-cars/), hosted on GitHub Pages from `main`.
- **Locally:** download or clone the repo and double-click `index.html`.

## What you see

| On screen | Meaning |
|---|---|
| Blue cars | The current generation, all driving at the same time |
| **Gold car + coloured lines** | The car that is furthest ahead right now, with its 7 distance sensors (green = far, yellow = closer, red = about to hit) |
| Light-blue car with white outline | Last generation's best brain, copied unchanged (elitism) |
| Red ✕ | Where a car crashed this generation |
| Dashed gold line | The path of last generation's best car, so you can see each generation get further |
| Learning curve | Best and average progress per generation; dashed lines mark track changes |
| Leader's brain | Live view of the neural network: inputs, hidden neurons, outputs, weights |
| Event log | One line per generation (how many crashed, stalled, turned around, finished) plus milestones |

Controls: pause/play (**Space**), speed 1× … 60× / Max, skip generation (**N**),
restart from scratch (**R**), jump to any track, and live settings (population, mutation
rate/strength, laps, hidden neurons, transfer learning, auto-advance).

## The tracks (curriculum)

| # | Track | Difficulty | Road width | Tightest corner radius | What the cars have to learn |
|---|---|---|---|---|---|
| 1 | Oval | Easy | 92 px | 157 px | Keep turning a little |
| 2 | Rounded Square | Easy | 86 px | 139 px | Straights, then real corners |
| 3 | Bean | Medium | 80 px | 156 px | A bend in the *other* direction |
| 4 | Waves | Medium | 76 px | 63 px | Constant left-right-left, no straights |
| 5 | Hairpin Valley | Hard | 70 px | 64 px | A 180° hairpin: **braking** becomes necessary |
| 6 | Grand Prix | Expert | 64 px | 47 px | Chicane, hairpin, S-bend and fast straights on a narrow road |

At full speed (9 px per tick) a car's tightest possible turn has a radius of 180 px. On
tracks 4–6 the corners are much tighter than that, so the cars have to learn to slow down.

## The learning model

This is **neuroevolution**: a **genetic algorithm** evolves the weights of a fixed
**feed-forward neural network**. There is no backpropagation and no gradient. The only
training signal is how far each car got.

### Inputs → network → outputs

```
7 distance sensors (−90°, −50°, −20°, 0°, +20°, +50°, +90°, range 180 px, scaled 0…1)
+ own speed (0…1)
        │  8 inputs
        ▼
  hidden layer: 10 neurons, tanh        (adjustable: 4 / 6 / 8 / 10 / 16 / 24)
        │
        ▼
  2 outputs, tanh:  steering  (−1 = full left … +1 = full right)
                    throttle  (+ = accelerate, − = brake)
```

8 → 10 → 2 with biases = **112 weights**. That list of 112 numbers is the car's whole "DNA".
The network runs **60 times per simulated second**.

### Car physics (per tick, 60 ticks = 1 s)

| Parameter | Value |
|---|---|
| Top speed | 9 px/tick (540 px/s) |
| Acceleration / braking | 0.30 / 0.40 px/tick² × throttle |
| Rolling friction | speed × 0.985 every tick |
| Max steering | 0.05 rad/tick, reduced below 2 px/tick so a stopped car can't spin |
| Car size | 22 × 11 px; any edge touching a wall = crash |

### When a car is out

- **Crash:** the car's body touches a wall.
- **Stalled:** no new forward progress for 100 ticks (1.7 s), for example a car that stops or circles.
- **Wrong way:** drove 150 px backwards along the track.
- **Out of time:** generous limit based on track length.
- **Finished:** completed the target laps (default 2). That's success.

### Fitness

```
fitness = laps of progress along the centre line          (e.g. 0.37 = 37 % of one lap)
        + (finished ? 1 − finish_time / time_limit : 0)    (bonus for being fast)
```

Progress is measured by snapping the car to the nearest of the evenly spaced centre-line
points (one every 10 px), so cutting corners is fine but driving backwards is not.

### Genetic algorithm (each generation)

| Step | Setting |
|---|---|
| Population | 50 cars (adjustable 10–300) |
| Elitism | the 4 best brains are copied unchanged |
| Selection | parents come from the top 20 %, rank-biased toward the best |
| Crossover (60 % of children) | for each neuron, all its incoming weights come from one parent or the other |
| Mutation | each weight has a 10 % chance to get Gaussian noise with σ = 0.3 (5 % of those are re-rolled completely); weights are clamped to ±4 |
| Immigrants | 2 completely random brains per generation, to keep diversity |
| Adaptive mutation | if the best car hasn't improved for 4 generations, σ grows by ×1.25 per generation (up to ×3), then resets on the next improvement |

A track is **mastered** when one car completes **2 laps**. With *auto-advance* on (default)
the training moves to the next track. *Transfer brains* (off by default) keeps the trained
population for the next track instead of starting from random brains.

## How fast does it learn?

Measured with the included headless benchmark (`bench.html`): every track learned **from
scratch**, population 50, 5 different random seeds:

| Track | Generations to master: median (range) | Solved | Median simulated time | Median wall time (headless) |
|---|---|---|---|---|
| Oval | **1** (1–2) | 5/5 | 26 s | 0.1 s |
| Rounded Square | **2** (1–3) | 5/5 | 36 s | 0.2 s |
| Bean | **3** (2–6) | 5/5 | 35 s | 0.3 s |
| Waves | **12** (5–23) | 5/5 | 2 min | 1.6 s |
| Hairpin Valley | **9** (5–32) | 5/5 | 4 min | 3.1 s |
| Grand Prix | **26** (8–101) | 5/5 | 7 min | 7.0 s |

- Headless, the **whole curriculum takes 3–35 seconds** of computer time.
- In the visual mode at the default **2×** speed, divide the simulated time by 2: the oval is
  solved in about 15 seconds, and the Grand Prix typically takes a few minutes. Use the speed
  selector (up to *Max*) to fast-forward.
- On the easy tracks a lucky random brain often finishes in the very first generation.
  Simple "follow the wall" behaviour appears by chance. The difficulty, and the visible
  generation-by-generation improvement, shows up from Waves onward, where cars must learn
  to alternate steering and to **brake** before tight corners.
- **Transfer learning is not always better.** In a 3-seed test with *Transfer brains* on,
  the later tracks were sometimes solved faster (e.g. Grand Prix in 3 generations), but one
  population that had specialised on gentle right-handers needed 76 generations for Waves.
  It had lost the diversity it needed. Try both in the settings.

Run it yourself: open `bench.html` (options:
`?seeds=5&maxGens=120&transfer=0&pop=50`). All randomness goes through a seeded RNG, so a
given seed always gives the same result.

## Project structure

```
index.html        the visual simulator
bench.html        headless benchmark (no graphics)
css/style.css
js/rng.js         seedable random numbers (mulberry32) + Gaussian samples
js/nn.js          the neural network (flat weight array, tanh)
js/tracks.js      track shapes, wall geometry, spatial grid for fast ray casts
js/car.js         car physics, sensors, collision, progress tracking
js/genetic.js     selection, crossover, mutation, elitism
js/sim.js         generations, fitness, curriculum (no DOM, also used by the benchmark)
js/render.js      track + car drawing
js/chart.js       learning-curve chart
js/netview.js     live neural-network diagram
js/main.js        UI wiring and animation loop
js/bench.js       benchmark runner
```

## Tech

Plain HTML, CSS and JavaScript with the Canvas 2D API. No libraries, no build step.

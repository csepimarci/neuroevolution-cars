import { trafficState } from '../components/Traffic'
import { HERO_MAP } from '../data/cars'
import { sim, useShowcase } from '../store'

/**
 * Fully synthesised soundscape (Web Audio API, no samples):
 *  • VR38-style V6: firing order fundamental (3 pulses / rev) plus half-order
 *    and 2nd/3rd order partials through a load-dependent low-pass + soft clipper
 *  • twin turbos: whistle that spools with throttle, blow-off "pssh" on lift-off
 *  • DCT upshifts: 70 ms ignition cut + exhaust crackle
 *  • tyre roar ∝ speed, wind ∝ v², stereo whoosh when traffic passes close by
 * Everything is pitched by sim.timeScale so slow motion audibly winds down.
 */
export class EngineAudio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private eng!: { osc: OscillatorNode; gain: GainNode; mult: number }[]
  private engGain!: GainNode
  private engFilter!: BiquadFilterNode
  private whistle!: OscillatorNode
  private whistleGain!: GainNode
  private tyre!: { filter: BiquadFilterNode; gain: GainNode }
  private wind!: { filter: BiquadFilterNode; gain: GainNode }
  private pass!: { filter: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode }
  private noiseBuf!: AudioBuffer
  private raf = 0
  private on = false
  private boost = 0.2
  private load = 0.3
  private lastGear = 0
  private lastLoad = 0.3

  private noise(ctx: AudioContext) {
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.loop = true
    src.loopStart = Math.random()
    return src
  }

  private build() {
    const ctx = new AudioContext()
    this.ctx = ctx
    this.master = ctx.createGain()
    this.master.gain.value = 0
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.ratio.value = 3.5
    this.master.connect(comp).connect(ctx.destination)

    // pink-ish noise buffer shared by every noise voice
    const len = ctx.sampleRate * 3
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = this.noiseBuf.getChannelData(0)
    let b0 = 0
    let b1 = 0
    let b2 = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.997 * b0 + w * 0.029591
      b1 = 0.985 * b1 + w * 0.032534
      b2 = 0.95 * b2 + w * 0.048056
      d[i] = (b0 + b1 + b2 + w * 0.05) * 2.2
    }

    // ---- engine
    const shaper = ctx.createWaveShaper()
    const curve = new Float32Array(1024)
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1
      curve[i] = Math.tanh(x * 2.2)
    }
    shaper.curve = curve
    this.engFilter = ctx.createBiquadFilter()
    this.engFilter.type = 'lowpass'
    this.engFilter.Q.value = 2.5
    this.engGain = ctx.createGain()
    this.engGain.gain.value = 0.2
    shaper.connect(this.engFilter).connect(this.engGain).connect(this.master)
    const partials: [OscillatorType, number, number][] = [
      ['sawtooth', 1, 0.5], // firing frequency
      ['triangle', 0.5, 0.55], // half order – the uneven V6 "burble"
      ['sawtooth', 1.5, 0.18],
      ['square', 2, 0.07],
      ['sine', 3, 0.06],
    ]
    this.eng = partials.map(([type, mult, g]) => {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.detune.value = (Math.random() - 0.5) * 8
      const gain = ctx.createGain()
      gain.gain.value = g
      osc.connect(gain).connect(shaper)
      osc.start()
      return { osc, gain, mult }
    })

    // ---- turbo whistle
    this.whistle = ctx.createOscillator()
    this.whistle.type = 'sine'
    this.whistleGain = ctx.createGain()
    this.whistleGain.gain.value = 0
    this.whistle.connect(this.whistleGain).connect(this.master)
    this.whistle.start()

    const band = (type: BiquadFilterType, f: number, q: number, g: number) => {
      const src = this.noise(ctx)
      const filter = ctx.createBiquadFilter()
      filter.type = type
      filter.frequency.value = f
      filter.Q.value = q
      const gain = ctx.createGain()
      gain.gain.value = g
      src.connect(filter).connect(gain)
      src.start()
      return { filter, gain }
    }
    // ---- tyres on (wet) asphalt
    this.tyre = band('lowpass', 420, 0.7, 0)
    this.tyre.gain.connect(this.master)
    // ---- wind
    this.wind = band('bandpass', 900, 0.5, 0)
    this.wind.gain.connect(this.master)
    // ---- pass-by whoosh, panned toward the passing car
    const p = band('bandpass', 1100, 0.9, 0)
    const pan = ctx.createStereoPanner()
    p.gain.connect(pan).connect(this.master)
    this.pass = { ...p, pan }
  }

  /** short blow-off valve burst */
  private blowOff(strength: number) {
    const ctx = this.ctx!
    const t = ctx.currentTime
    const src = this.noise(ctx)
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 1.4
    f.frequency.setValueAtTime(3200, t)
    f.frequency.exponentialRampToValueAtTime(900, t + 0.4)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.22 * strength, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45)
    src.connect(f).connect(g).connect(this.master)
    src.start(t)
    src.stop(t + 0.5)
  }

  /** DCT upshift: brief ignition cut and a couple of exhaust pops */
  private shift() {
    const ctx = this.ctx!
    const t = ctx.currentTime
    this.engGain.gain.cancelScheduledValues(t)
    this.engGain.gain.setValueAtTime(this.engGain.gain.value, t)
    this.engGain.gain.linearRampToValueAtTime(0.03, t + 0.02)
    this.engGain.gain.linearRampToValueAtTime(0.2, t + 0.09)
    for (let k = 0; k < 2; k++) {
      const src = this.noise(ctx)
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 500
      const g = ctx.createGain()
      const t0 = t + 0.02 + k * 0.05 + Math.random() * 0.02
      g.gain.setValueAtTime(0, t0)
      g.gain.linearRampToValueAtTime(0.35, t0 + 0.004)
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.06)
      src.connect(f).connect(g).connect(this.master)
      src.start(t0)
      src.stop(t0 + 0.08)
    }
  }

  private tick = () => {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const ts = sim.timeScale
    const pitch = 0.42 + 0.58 * ts
    const v = sim.speed

    // throttle estimate from longitudinal acceleration (+ road load)
    const targetLoad = Math.min(1, Math.max(0, sim.accel / 2 + 0.32))
    this.load += (targetLoad - this.load) * 0.12
    // turbos spool up slowly, dump instantly
    this.boost += ((this.load > 0.55 ? 1 : 0.15) - this.boost) * (this.load > 0.55 ? 0.025 : 0.12)
    if (this.lastLoad > 0.62 && this.load < 0.3 && this.boost > 0.45) this.blowOff(this.boost)
    this.lastLoad = this.load
    if (sim.gear > this.lastGear && this.lastGear > 0) this.shift()
    this.lastGear = sim.gear

    // firing frequency: cylinders / 2 pulses per revolution (four-stroke)
    const cyl = HERO_MAP[useShowcase.getState().active].cylinders
    const fire = (sim.rpm / 60) * (cyl / 2) * pitch
    for (const p of this.eng) p.osc.frequency.setTargetAtTime(fire * p.mult * 0.5, t, 0.05)
    this.engFilter.frequency.setTargetAtTime((240 + sim.rpm * 0.12 + this.load * 900) * (0.5 + 0.5 * ts), t, 0.08)
    this.whistle.frequency.setTargetAtTime((1700 + this.boost * 2900 + sim.rpm * 0.15) * pitch, t, 0.15)
    this.whistleGain.gain.setTargetAtTime(this.boost * this.boost * 0.012 * ts, t, 0.12)

    const vn = v / 40
    this.tyre.gain.gain.setTargetAtTime(0.12 * vn * ts, t, 0.15)
    this.tyre.filter.frequency.setTargetAtTime((220 + 320 * vn) * pitch, t, 0.2)
    this.wind.gain.gain.setTargetAtTime(0.32 * vn * vn * (0.25 + 0.75 * ts), t, 0.2)
    this.wind.filter.frequency.setTargetAtTime((500 + 700 * vn) * pitch, t, 0.2)

    // nearest neighbour for the pass-by whoosh
    let best = 0
    let pan = 0
    for (const a of trafficState.agents) {
      if (a.ego || !a.active) continue
      const dx = a.x - sim.carX
      if (Math.abs(dx) > 8) continue
      const rel = Math.abs(v - a.v)
      const w = (rel / 12) / (1 + (a.z / 7) ** 2) / (1 + (dx / 4) ** 2) * (a.kind === 'truck' ? 1.6 : 1)
      if (w > best) {
        best = w
        pan = Math.max(-1, Math.min(1, dx / 4))
      }
    }
    this.pass.gain.gain.setTargetAtTime(Math.min(0.5, best * 0.35) * ts, t, 0.08)
    this.pass.pan.pan.setTargetAtTime(pan, t, 0.1)

    this.raf = requestAnimationFrame(this.tick)
  }

  async setEnabled(enabled: boolean) {
    if (enabled && !this.ctx) this.build()
    const ctx = this.ctx
    if (!ctx) return
    if (enabled) {
      await ctx.resume()
      if (!this.on) {
        this.on = true
        cancelAnimationFrame(this.raf)
        this.raf = requestAnimationFrame(this.tick)
      }
      this.master.gain.setTargetAtTime(0.55, ctx.currentTime, 0.6)
    } else {
      this.on = false
      this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.25)
      window.setTimeout(() => {
        if (!this.on) {
          cancelAnimationFrame(this.raf)
          void ctx.suspend()
        }
      }, 1200)
    }
  }
}

export const engineAudio = new EngineAudio()

import { sim } from '../store'

/**
 * Fully synthesised twin-turbo V6 + wind ambience (Web Audio API, no samples).
 *  - V6 firing pulse: detuned sawtooth pair through a resonant low-pass
 *  - sub rumble: sine one octave down
 *  - turbo whistle: quiet high sine with slow wobble
 *  - wind/road: pink-ish noise through a band-pass
 * Pitch and filter track sim.timeScale, so slow motion audibly "spools down".
 */
export class EngineAudio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private oscA!: OscillatorNode
  private oscB!: OscillatorNode
  private sub!: OscillatorNode
  private whistle!: OscillatorNode
  private whistleGain!: GainNode
  private engineFilter!: BiquadFilterNode
  private windFilter!: BiquadFilterNode
  private windGain!: GainNode
  private raf = 0
  private on = false

  private build() {
    const ctx = new AudioContext()
    this.ctx = ctx
    this.master = ctx.createGain()
    this.master.gain.value = 0
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 3
    this.master.connect(comp).connect(ctx.destination)

    this.engineFilter = ctx.createBiquadFilter()
    this.engineFilter.type = 'lowpass'
    this.engineFilter.frequency.value = 520
    this.engineFilter.Q.value = 4
    const engineGain = ctx.createGain()
    engineGain.gain.value = 0.16
    this.engineFilter.connect(engineGain).connect(this.master)

    this.oscA = ctx.createOscillator()
    this.oscA.type = 'sawtooth'
    this.oscB = ctx.createOscillator()
    this.oscB.type = 'sawtooth'
    this.oscB.detune.value = 9
    this.oscA.connect(this.engineFilter)
    this.oscB.connect(this.engineFilter)

    this.sub = ctx.createOscillator()
    this.sub.type = 'sine'
    const subGain = ctx.createGain()
    subGain.gain.value = 0.22
    this.sub.connect(subGain).connect(this.master)

    this.whistle = ctx.createOscillator()
    this.whistle.type = 'sine'
    this.whistleGain = ctx.createGain()
    this.whistleGain.gain.value = 0.006
    this.whistle.connect(this.whistleGain).connect(this.master)

    // noise buffer (brown-ish)
    const len = ctx.sampleRate * 2
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    let last = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      last = (last + 0.02 * w) / 1.02
      d[i] = last * 3.2
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    noise.loop = true
    this.windFilter = ctx.createBiquadFilter()
    this.windFilter.type = 'bandpass'
    this.windFilter.frequency.value = 700
    this.windFilter.Q.value = 0.6
    this.windGain = ctx.createGain()
    this.windGain.gain.value = 0.5
    noise.connect(this.windFilter).connect(this.windGain).connect(this.master)

    for (const o of [this.oscA, this.oscB, this.sub, this.whistle]) o.start()
    noise.start()
  }

  private tick = () => {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const ts = sim.timeScale
    const pitch = 0.42 + 0.58 * ts
    // V6: 3 firing events per crank revolution
    const fire = (sim.rpm / 60) * 3 * pitch * 0.5
    this.oscA.frequency.setTargetAtTime(fire, t, 0.08)
    this.oscB.frequency.setTargetAtTime(fire * 1.002, t, 0.08)
    this.sub.frequency.setTargetAtTime(fire / 2, t, 0.08)
    this.whistle.frequency.setTargetAtTime(2600 * pitch + Math.sin(t * 0.7) * 60, t, 0.2)
    this.whistleGain.gain.setTargetAtTime(0.004 + 0.004 * ts, t, 0.3)
    this.engineFilter.frequency.setTargetAtTime(260 + 420 * ts, t, 0.15)
    this.windFilter.frequency.setTargetAtTime(260 + 820 * ts, t, 0.2)
    this.windGain.gain.setTargetAtTime(0.18 + 0.42 * ts, t, 0.2)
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

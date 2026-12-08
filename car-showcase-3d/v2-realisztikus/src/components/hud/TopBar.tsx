import { motion, useAnimationFrame } from 'framer-motion'
import { useRef } from 'react'
import { HERO_MAP } from '../../data/cars'
import { heroKin, sim, useShowcase } from '../../store'

export function BrandMark() {
  return (
    <svg width="38" height="26" viewBox="0 0 38 26" aria-hidden="true">
      <path d="M2 24 L12 2 H36 L26 24 Z" fill="none" stroke="#F4F4F6" strokeWidth="1.6" />
      <path d="M8 24 L16 7 H22 L14 24 Z" fill="#E60012" />
    </svg>
  )
}

function StatusReadout() {
  const label = useRef<HTMLSpanElement>(null)
  const dot = useRef<HTMLSpanElement>(null)
  useAnimationFrame(() => {
    const { focus, active } = useShowcase.getState()
    const ts = sim.timeScale
    if (label.current) {
      const text =
        focus || ts < 0.97
          ? `INSPECTION // ${ts.toFixed(2)}x TIME`
          : `${heroKin[active].sprint ? 'SPRINTING' : sim.laneState === 'home' ? 'CRUISING' : 'OVERTAKING'} // ${Math.round(sim.speed * 3.6)} KM/H // G${sim.gear}`
      if (label.current.textContent !== text) label.current.textContent = text
    }
    if (dot.current) dot.current.style.background = focus ? '#E60012' : '#F4F4F6'
  })
  return (
    <div
      className="glass-panel flex items-center gap-2.5 rounded-full px-3.5 py-1 font-mono text-[10px] tracking-[0.18em] text-ms"
      role="status"
      aria-live="off"
    >
      <span className="relative flex h-2 w-2">
        <span ref={dot} className="absolute inset-0 rounded-full bg-ms" />
        <span className="absolute inset-0 animate-ping rounded-full bg-crimson/60" />
      </span>
      <span ref={label} className="tabular-nums">
        CRUISING // 142 KM/H
      </span>
    </div>
  )
}

function AudioToggle() {
  const on = useShowcase((s) => s.audioOn)
  const toggle = useShowcase((s) => s.toggleAudio)
  return (
    <button
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? 'Mute engine audio' : 'Enable engine audio'}
      className="group flex items-center gap-2.5 rounded-full px-3 py-1.5 font-mono text-[10.5px] tracking-[0.16em] text-steel transition-colors hover:text-ms"
    >
      <span className="flex h-3.5 items-end gap-[2px]">
        {[0.5, 1, 0.7, 0.9].map((h, i) => (
          <motion.span
            key={i}
            className="w-[2px] rounded-full"
            style={{ background: on ? '#E60012' : '#8A8D99' }}
            animate={on ? { height: ['30%', `${h * 100}%`, '45%', `${h * 80}%`] } : { height: '25%' }}
            transition={on ? { duration: 0.9 + i * 0.13, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.3 }}
          />
        ))}
      </span>
      <span className="hidden sm:inline">{on ? 'ENGINE AUDIO ON' : 'ENGINE AUDIO OFF'}</span>
    </button>
  )
}

export function TopBar() {
  const setDrawer = useShowcase((s) => s.setDrawer)
  const car = HERO_MAP[useShowcase((s) => s.active)]
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex h-16 items-center justify-between bg-gradient-to-b from-carbon/90 via-carbon/50 to-transparent px-4 md:px-8">
      <div className="pointer-events-auto flex items-center gap-3">
        <BrandMark />
        <div className="leading-none">
          <div className="font-display text-[15px] font-bold tracking-[0.08em] text-ms">{car.make} {car.name}</div>
          <div className="mt-1 font-mono text-[9.5px] tracking-[0.3em] text-crimson">// {car.edition}</div>
        </div>
      </div>

      <div className="pointer-events-auto absolute left-1/2 hidden -translate-x-1/2 md:block">
        <StatusReadout />
      </div>

      <div className="pointer-events-auto flex items-center gap-2 md:gap-4">
        <AudioToggle />
        <button
          onClick={() => setDrawer(true)}
          className="group relative overflow-hidden bg-crimson px-4 py-2 font-display text-[12px] font-bold tracking-[0.18em] text-white transition-transform active:scale-[0.98] md:px-5"
          style={{ clipPath: 'polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%)' }}
        >
          <span className="relative z-10">RESERVE BUILD</span>
          <span className="absolute inset-0 -translate-x-full bg-white/20 transition-transform duration-500 group-hover:translate-x-0" />
        </button>
      </div>
    </header>
  )
}

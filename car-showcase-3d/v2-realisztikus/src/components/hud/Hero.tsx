import { AnimatePresence, motion } from 'framer-motion'
import { HERO_MAP } from '../../data/cars'
import { useShowcase } from '../../store'

export function Hero() {
  const focus = useShowcase((s) => s.focus)
  const active = useShowcase((s) => s.active)
  const car = HERO_MAP[active]
  return (
    <AnimatePresence>
      {!focus && (
        <motion.section
          key={`hero-${active}`}
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0, transition: { duration: 0.9, delay: 0.3, ease: [0.2, 0.7, 0.2, 1] } }}
          exit={{ opacity: 0, x: -30, filter: 'blur(6px)', transition: { duration: 0.45 } }}
          className="pointer-events-none absolute left-4 top-24 z-10 max-w-[420px] md:left-10 md:top-[15vh]"
        >
          <div className="mb-3 flex items-center gap-3 font-mono text-[9.5px] tracking-[0.32em] text-steel">
            <span className="h-px w-8 bg-crimson" />
            {active === 'gtr' ? 'FLAGSHIP // ONE CAR. ONE BUILD.' : 'ON THE SAME HIGHWAY // LIVE'}
          </div>
          <h1 className="font-display text-[34px] font-bold leading-[0.92] tracking-[-0.02em] text-ms md:text-[56px]">
            {car.make} {car.name}
            <span className="mt-2 block text-[14px] font-medium tracking-[0.34em] text-crimson md:text-[18px]">{car.edition}</span>
          </h1>
          <p className="mt-4 max-w-[340px] text-[12.5px] leading-relaxed text-ms/60">
            {car.tagline}
          </p>
          <dl className="mt-5 grid max-w-[340px] grid-cols-4 gap-px overflow-hidden rounded-sm bg-ms/10">
            {car.stats.map(([v, l]) => (
              <div key={l} className="bg-carbon/60 px-2.5 py-2 backdrop-blur-sm">
                <dt className="sr-only">{l}</dt>
                <dd className="font-mono text-[15px] font-bold leading-none text-ms md:text-[17px]">{v}</dd>
                <div className="mt-1 font-mono text-[8px] tracking-[0.18em] text-steel">{l}</div>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex items-center gap-2 font-mono text-[9.5px] tracking-[0.2em] text-steel">
            <span className="inline-block h-1.5 w-1.5 rotate-45 bg-crimson" />
            {active === 'gtr' ? 'HOVER THE CAR OR PRESS 1–6 TO INSPECT' : 'PICK ANOTHER CAR ON THE RIGHT TO FOLLOW IT'}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}

import { AnimatePresence, motion } from 'framer-motion'
import { useShowcase } from '../../store'

const STATS: [string, string][] = [
  ['600', 'HP'],
  ['652', 'NM'],
  ['2.7', 'S 0–100'],
  ['AWD', 'E-TS'],
]

export function Hero() {
  const focus = useShowcase((s) => s.focus)
  return (
    <AnimatePresence>
      {!focus && (
        <motion.section
          key="hero"
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0, transition: { duration: 0.9, delay: 0.3, ease: [0.2, 0.7, 0.2, 1] } }}
          exit={{ opacity: 0, x: -30, filter: 'blur(6px)', transition: { duration: 0.45 } }}
          className="pointer-events-none absolute left-4 top-24 z-10 max-w-[420px] md:left-10 md:top-[15vh]"
        >
          <div className="mb-3 flex items-center gap-3 font-mono text-[9.5px] tracking-[0.32em] text-steel">
            <span className="h-px w-8 bg-crimson" />
            FLAGSHIP // ONE CAR. ONE BUILD.
          </div>
          <h1 className="font-display text-[34px] font-bold leading-[0.92] tracking-[-0.02em] text-ms md:text-[56px]">
            NISSAN GT-R
            <span className="mt-2 block text-[14px] font-medium tracking-[0.34em] text-crimson md:text-[18px]">APEX EDITION</span>
          </h1>
          <p className="mt-4 max-w-[340px] text-[12.5px] leading-relaxed text-ms/60">
            A hand-built twin-turbo V6 and all-wheel drive. Select any system on the car to slow time and look inside.
          </p>
          <dl className="mt-5 grid max-w-[340px] grid-cols-4 gap-px overflow-hidden rounded-sm bg-ms/10">
            {STATS.map(([v, l]) => (
              <div key={l} className="bg-carbon/60 px-2.5 py-2 backdrop-blur-sm">
                <dt className="sr-only">{l}</dt>
                <dd className="font-mono text-[15px] font-bold leading-none text-ms md:text-[17px]">{v}</dd>
                <div className="mt-1 font-mono text-[8px] tracking-[0.18em] text-steel">{l}</div>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex items-center gap-2 font-mono text-[9.5px] tracking-[0.2em] text-steel">
            <span className="inline-block h-1.5 w-1.5 rotate-45 bg-crimson" />
            HOVER THE CAR OR PRESS 1–6 TO INSPECT
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}

import { AnimatePresence, motion, useAnimationFrame } from 'framer-motion'
import { useRef } from 'react'
import { HERO_CARS } from '../../data/cars'
import { heroKin, useShowcase } from '../../store'

/** live distance of a car to the one the camera follows, e.g. "+42 M" / "−18 M" */
function Gap({ id }: { id: (typeof HERO_CARS)[number]['id'] }) {
  const el = useRef<HTMLSpanElement>(null)
  useAnimationFrame(() => {
    if (!el.current) return
    const k = heroKin[id]
    const z = Math.round(-k.z)
    const text = k.sprint ? 'PASSING' : `${z > 0 ? '+' : z < 0 ? '−' : ''}${Math.abs(z)} M`
    if (el.current.textContent !== text) el.current.textContent = text
  })
  return <span ref={el} className="tabular-nums" />
}

/**
 * Switch which car the camera follows. All four drive on the same highway;
 * picking one glides the camera over to it and it sprints past the current car.
 */
export function CarSwitcher() {
  const active = useShowcase((s) => s.active)
  const focus = useShowcase((s) => s.focus)
  const setActive = useShowcase((s) => s.setActive)
  return (
    <AnimatePresence>
      {!focus && (
        <motion.nav
          key="switcher"
          aria-label="Choose car"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0, transition: { duration: 0.6, delay: 0.5 } }}
          exit={{ opacity: 0, x: 20, transition: { duration: 0.25 } }}
          className="pointer-events-auto absolute right-3 top-1/2 z-20 -translate-y-1/2 md:right-6"
        >
          <ul className="glass-panel flex flex-col gap-px rounded-sm p-1">
            {HERO_CARS.map((c) => {
              const on = c.id === active
              return (
                <li key={c.id}>
                  <button
                    onClick={() => setActive(c.id)}
                    aria-pressed={on}
                    title={`${c.make} ${c.name}`}
                    className={`relative flex w-[128px] flex-col items-start px-3 py-1.5 text-left transition-colors md:w-[142px] ${
                      on ? 'bg-ms/[0.07]' : 'hover:bg-ms/[0.04]'
                    }`}
                  >
                    {on && (
                      <motion.span
                        layoutId="car-active"
                        className="absolute inset-y-1.5 left-0 w-[2px] bg-crimson"
                        transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                      />
                    )}
                    <span className="font-mono text-[8.5px] tracking-[0.2em] text-steel">{c.make}</span>
                    <span className="flex w-full items-baseline justify-between gap-2">
                      <span className={`font-display text-[11.5px] font-bold tracking-[0.1em] ${on ? 'text-ms' : 'text-ms/70'}`}>{c.short}</span>
                      {!on && (
                        <span className="font-mono text-[8.5px] tracking-[0.12em] text-steel">
                          <Gap id={c.id} />
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </motion.nav>
      )}
    </AnimatePresence>
  )
}

/** CC attribution for the 3D models, as the licences require. */
export function Credits() {
  const open = useShowcase((s) => s.creditsOpen)
  const setOpen = useShowcase((s) => s.setCredits)
  return (
    <div className="pointer-events-auto absolute bottom-3 right-3 z-30 flex flex-col items-end gap-2 md:bottom-4 md:right-6">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="glass-panel w-[min(360px,calc(100vw-1.5rem))] p-3.5 text-[10.5px] leading-relaxed text-ms/70"
          >
            <div className="mb-2 font-mono text-[9px] tracking-[0.26em] text-crimson">3D MODEL CREDITS</div>
            <ul className="space-y-2">
              {HERO_CARS.map((c) => (
                <li key={c.id}>
                  <span className="font-bold text-ms/90">{c.make} {c.name}: </span>
                  {c.credit ? (
                    <>
                      “<a className="underline decoration-ms/30 hover:text-ms" href={c.credit.source} target="_blank" rel="noreferrer">{c.credit.title}</a>” by{' '}
                      <a className="underline decoration-ms/30 hover:text-ms" href={c.credit.authorUrl} target="_blank" rel="noreferrer">{c.credit.author}</a>,{' '}
                      <a className="underline decoration-ms/30 hover:text-ms" href={c.credit.licenseUrl} target="_blank" rel="noreferrer">{c.credit.license}</a>. Scaled, re-lit and rigged (wheels, lamps).
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
            <p className="mt-2.5 border-t border-ms/10 pt-2 text-[9.5px] text-steel">
              Concept showcase. Not affiliated with or endorsed by Nissan, Mazda, Chevrolet or Ford. Trademarks belong to their owners.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="glass-panel rounded-full px-3 py-1 font-mono text-[9px] tracking-[0.2em] text-steel transition-colors hover:text-ms"
      >
        © MODELS
      </button>
    </div>
  )
}

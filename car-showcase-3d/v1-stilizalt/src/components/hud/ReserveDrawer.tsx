import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { BASE_PRICE, LIVERIES, PACKAGES } from '../../data/carSpecs'
import { useShowcase } from '../../store'

const fmt = (n: number) => `$${n.toLocaleString('en-US')}`

const SUMMARY: [string, string][] = [
  ['Powertrain', '3.8L Twin-Turbo V6 · 600 HP'],
  ['Torque', '652 Nm'],
  ['Performance', '0–100 km/h 2.7 s'],
  ['Drive', 'ATTESA E-TS AWD · 6-spd DCT'],
  ['Brakes', 'Brembo 390mm carbon-ceramic'],
  ['Wheels', '20" RAYS forged'],
]

export function ReserveDrawer() {
  const open = useShowcase((s) => s.drawerOpen)
  const setDrawer = useShowcase((s) => s.setDrawer)
  const liveryId = useShowcase((s) => s.liveryId)
  const setLivery = useShowcase((s) => s.setLivery)
  const packages = useShowcase((s) => s.packages)
  const togglePackage = useShowcase((s) => s.togglePackage)
  const [ref, setRef] = useState<string | null>(null)

  useEffect(() => {
    if (!open) setRef(null)
  }, [open])

  const livery = LIVERIES.find((l) => l.id === liveryId) ?? LIVERIES[0]
  const pkgTotal = PACKAGES.filter((p) => packages.includes(p.id)).reduce((a, p) => a + p.price, 0)
  const total = BASE_PRICE + livery.price + pkgTotal
  const deposit = Math.round(total * 0.1)

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDrawer(false)}
            className="pointer-events-auto fixed inset-0 z-40 bg-carbon/50 backdrop-blur-[2px]"
          />
          <motion.aside
            key="drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Reserve build"
            initial={{ x: '100%' }}
            animate={{ x: 0, transition: { type: 'spring', stiffness: 260, damping: 32 } }}
            exit={{ x: '100%', transition: { duration: 0.3, ease: [0.4, 0, 1, 1] } }}
            className="pointer-events-auto fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-ms/10 bg-carbon/95 backdrop-blur-xl"
          >
            <div className="flex items-start justify-between border-b border-ms/10 px-6 pb-5 pt-6">
              <div>
                <div className="font-mono text-[10px] tracking-[0.3em] text-crimson">RESERVE BUILD</div>
                <h2 className="mt-1.5 font-display text-[26px] font-bold leading-none text-ms">GT-R // APEX EDITION</h2>
                <div className="mt-2 font-mono text-[10.5px] tracking-[0.16em] text-steel">ALLOCATION NO. 047 / 100</div>
              </div>
              <button
                onClick={() => setDrawer(false)}
                aria-label="Close"
                className="-mr-2 p-2 font-mono text-[18px] leading-none text-steel transition-colors hover:text-ms"
              >
                ✕
              </button>
            </div>

            <div className="scrollbar-none flex-1 overflow-y-auto px-6 py-6">
              <section>
                <h3 className="font-mono text-[10px] tracking-[0.26em] text-steel">01 — LIVERY</h3>
                <p className="mt-1 text-[12px] text-ms/55">Motorsport White body. Stripe colour updates live on the car.</p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {LIVERIES.map((l) => {
                    const active = l.id === liveryId
                    return (
                      <button
                        key={l.id}
                        onClick={() => setLivery(l.id)}
                        aria-pressed={active}
                        className={`border p-2.5 text-left transition-colors ${active ? 'border-crimson bg-ms/[0.05]' : 'border-ms/10 hover:border-ms/30'}`}
                      >
                        <div className="relative h-9 overflow-hidden bg-ms">
                          <span className="absolute inset-y-0 left-[38%] w-[9%]" style={{ background: l.primary }} />
                          <span className="absolute inset-y-0 left-[53%] w-[9%]" style={{ background: l.primary }} />
                          <span className="absolute inset-y-0 left-[35%] w-[2%]" style={{ background: l.secondary }} />
                          <span className="absolute inset-y-0 left-[63%] w-[2%]" style={{ background: l.secondary }} />
                        </div>
                        <div className="mt-2 text-[11.5px] font-medium leading-tight text-ms">{l.name}</div>
                        <div className="mt-0.5 font-mono text-[10px] text-steel">{l.price ? `+${fmt(l.price)}` : 'Included'}</div>
                      </button>
                    )
                  })}
                </div>
              </section>

              <section className="mt-7">
                <h3 className="font-mono text-[10px] tracking-[0.26em] text-steel">02 — PACKAGES</h3>
                <ul className="mt-3 space-y-1.5">
                  {PACKAGES.map((p) => {
                    const on = packages.includes(p.id)
                    return (
                      <li key={p.id}>
                        <button
                          onClick={() => togglePackage(p.id)}
                          aria-pressed={on}
                          className={`flex w-full items-center justify-between border px-3.5 py-3 text-left transition-colors ${
                            on ? 'border-crimson/70 bg-crimson/[0.07]' : 'border-ms/10 hover:border-ms/25'
                          }`}
                        >
                          <span className="flex items-center gap-3">
                            <span className={`flex h-4 w-4 items-center justify-center border ${on ? 'border-crimson bg-crimson' : 'border-ms/30'}`}>
                              {on && <span className="text-[10px] leading-none text-white">✓</span>}
                            </span>
                            <span className="text-[13px] text-ms">{p.name}</span>
                          </span>
                          <span className="font-mono text-[11.5px] text-ms/70">+{fmt(p.price)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>

              <section className="mt-7">
                <h3 className="font-mono text-[10px] tracking-[0.26em] text-steel">03 — SPECIFICATION</h3>
                <dl className="mt-3 divide-y divide-ms/[0.06] border-y border-ms/[0.06]">
                  {SUMMARY.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 py-2.5">
                      <dt className="text-[12px] text-steel">{k}</dt>
                      <dd className="text-right font-mono text-[11.5px] text-ms">{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>

            <div className="border-t border-ms/10 px-6 pb-6 pt-5">
              <dl className="space-y-1.5 font-mono text-[11.5px]">
                <div className="flex justify-between text-steel">
                  <dt>Base vehicle</dt>
                  <dd>{fmt(BASE_PRICE)}</dd>
                </div>
                <div className="flex justify-between text-steel">
                  <dt>Livery + packages</dt>
                  <dd>{fmt(livery.price + pkgTotal)}</dd>
                </div>
                <div className="flex items-baseline justify-between pt-2 text-ms">
                  <dt className="text-[12px] tracking-[0.12em]">TOTAL (EST.)</dt>
                  <dd className="text-[24px] font-bold tracking-[-0.02em]">{fmt(total)}</dd>
                </div>
              </dl>
              <AnimatePresence mode="wait">
                {ref ? (
                  <motion.div
                    key="done"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-4 border border-crimson/60 bg-crimson/[0.08] p-4"
                  >
                    <div className="font-mono text-[10px] tracking-[0.24em] text-crimson">BUILD CONFIGURED</div>
                    <div className="mt-1 font-mono text-[20px] font-bold text-ms">{ref}</div>
                    <p className="mt-1.5 text-[11.5px] leading-snug text-ms/60">
                      Your configuration reference. This is a concept showcase, so no order has been placed and no data has been sent.
                    </p>
                  </motion.div>
                ) : (
                  <motion.button
                    key="cta"
                    onClick={() => setRef(`GTR-APX-${Math.floor(1000 + Math.random() * 8999)}`)}
                    className="mt-4 flex w-full items-center justify-between bg-crimson px-5 py-3.5 font-display text-[13px] font-bold tracking-[0.18em] text-white transition-colors hover:bg-crimson-hi"
                  >
                    <span>REQUEST ALLOCATION</span>
                    <span className="font-mono text-[11px] font-normal tracking-normal text-white/80">{fmt(deposit)} deposit</span>
                  </motion.button>
                )}
              </AnimatePresence>
              <p className="mt-3 text-center font-mono text-[9.5px] tracking-[0.12em] text-ms/30">
                CONCEPT SHOWCASE · FIGURES INDICATIVE · NOT AFFILIATED WITH NISSAN
              </p>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

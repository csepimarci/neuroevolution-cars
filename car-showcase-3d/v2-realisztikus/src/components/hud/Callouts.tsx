import { AnimatePresence, motion, useAnimationFrame } from 'framer-motion'
import { useRef } from 'react'
import type { Subsystem } from '../../data/carSpecs'
import { SUBSYSTEMS, SUBSYSTEM_MAP } from '../../data/carSpecs'
import { sim, useShowcase } from '../../store'
import { Telltale } from './Telltale'

const EASE = [0.2, 0.7, 0.2, 1] as const

/** SVG "thought-map": hotspot node → trunk → hub → branches to each card. */
function LeaderLines({ sub, cards }: { sub: Subsystem; cards: React.RefObject<(HTMLDivElement | null)[]> }) {
  const trunk = useRef<SVGPathElement>(null)
  const trunkGlow = useRef<SVGPathElement>(null)
  const branches = useRef<(SVGPathElement | null)[]>([])
  const ends = useRef<(SVGCircleElement | null)[]>([])
  const node = useRef<SVGGElement>(null)
  const hub = useRef<SVGCircleElement>(null)
  const group = useRef<SVGGElement>(null)
  const sm = useRef({ x: 0, y: 0, init: false })

  useAnimationFrame(() => {
    const els = cards.current ?? []
    const a = sim.anchor
    if (!group.current) return
    group.current.style.opacity = a.visible ? '1' : '0'
    if (!a.visible) return
    const s = sm.current
    const k = s.init ? 0.5 : 1
    s.x += (a.x - s.x) * k
    s.y += (a.y - s.y) * k
    s.init = true
    const right = sub.cardSide === 'right'
    const pts = els.map((el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: right ? r.left : r.right, y: r.top + Math.min(34, r.height / 2) }
    })
    const valid = pts.filter((p): p is { x: number; y: number } => !!p)
    if (!valid.length) return
    const edge = right ? Math.min(...valid.map((p) => p.x)) : Math.max(...valid.map((p) => p.x))
    const hx = edge + (right ? -64 : 64)
    const hy = valid.reduce((acc, p) => acc + p.y, 0) / valid.length
    const mx = s.x + (hx - s.x) * 0.55
    const d = `M ${s.x} ${s.y} C ${mx} ${s.y}, ${mx} ${hy}, ${hx} ${hy}`
    trunk.current?.setAttribute('d', d)
    trunkGlow.current?.setAttribute('d', d)
    hub.current?.setAttribute('cx', String(hx))
    hub.current?.setAttribute('cy', String(hy))
    node.current?.setAttribute('transform', `translate(${s.x} ${s.y})`)
    pts.forEach((p, i) => {
      const b = branches.current[i]
      const e = ends.current[i]
      if (!p || !b || !e) return
      const c = right ? -28 : 28
      b.setAttribute('d', `M ${hx} ${hy} C ${hx - c} ${hy}, ${p.x + c} ${p.y}, ${p.x} ${p.y}`)
      e.setAttribute('cx', String(p.x))
      e.setAttribute('cy', String(p.y))
    })
  })

  return (
    <svg className="pointer-events-none fixed inset-0 z-20 hidden h-full w-full lg:block" aria-hidden="true">
      <defs>
        <filter id="leader-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <motion.g
        ref={group}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { delay: 0.55, duration: 0.5 } }}
        exit={{ opacity: 0, transition: { duration: 0.2 } }}
      >
        <path ref={trunkGlow} fill="none" stroke="#E60012" strokeWidth="4" opacity="0.35" filter="url(#leader-glow)" />
        <path ref={trunk} fill="none" stroke="#E60012" strokeWidth="1.5" />
        {sub.cards.map((_, i) => (
          <path
            key={i}
            ref={(el) => {
              branches.current[i] = el
            }}
            fill="none"
            stroke="rgba(244,244,246,0.55)"
            strokeWidth="1"
            strokeDasharray="4 6"
            className="leader-dash"
          />
        ))}
        <circle ref={hub} r="4" fill="#0B0B0E" stroke="#E60012" strokeWidth="1.5" />
        {sub.cards.map((_, i) => (
          <circle
            key={i}
            ref={(el) => {
              ends.current[i] = el
            }}
            r="2.5"
            fill="#F4F4F6"
          />
        ))}
        <g ref={node}>
          <circle r="16" fill="none" stroke="#E60012" strokeWidth="1.5" className="pulse-ring" />
          <circle r="9" fill="none" stroke="#F4F4F6" strokeWidth="1" opacity="0.8" />
          <circle r="3.5" fill="#E60012" />
          <path d="M -15 0 H -11 M 11 0 H 15 M 0 -15 V -11 M 0 11 V 15" stroke="#F4F4F6" strokeWidth="1" />
        </g>
      </motion.g>
    </svg>
  )
}

function Header({ sub }: { sub: Subsystem }) {
  const right = sub.cardSide === 'right'
  return (
    <motion.aside
      key={`h-${sub.id}`}
      initial={{ opacity: 0, x: right ? -30 : 30 }}
      animate={{ opacity: 1, x: 0, transition: { duration: 0.6, delay: 0.25, ease: EASE } }}
      exit={{ opacity: 0, x: right ? -20 : 20, transition: { duration: 0.25 } }}
      className={`glass-panel tick-corners pointer-events-auto absolute top-[84px] z-20 w-[min(290px,calc(100vw-2rem))] p-4 ${
        right ? 'left-4 md:left-8' : 'right-4 md:right-8'
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[9px] tracking-[0.26em] text-crimson">{sub.kicker}</span>
        <Telltale id={sub.id} lit size={26} />
      </div>
      <h2 className="mt-1.5 font-display text-[18px] font-bold leading-tight tracking-[-0.01em] text-ms">{sub.title}</h2>
      <p className="mt-2 hidden text-[11.5px] leading-relaxed text-ms/55 lg:block">{sub.summary}</p>
      <div className="hairline my-3 max-md:hidden" />
      <dl className="space-y-1.5 max-md:hidden">
        {sub.specs.map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0, transition: { delay: 0.45 + i * 0.07 } }}
            className="grid grid-cols-[78px_1fr] gap-2.5"
          >
            <dt className="pt-[1px] font-mono text-[8.5px] uppercase tracking-[0.14em] text-steel">{s.label}</dt>
            <dd className="font-mono text-[10.5px] leading-snug text-ms/85">{s.value}</dd>
          </motion.div>
        ))}
      </dl>
    </motion.aside>
  )
}

function Cards({ sub, cardRefs }: { sub: Subsystem; cardRefs: React.RefObject<(HTMLDivElement | null)[]> }) {
  const right = sub.cardSide === 'right'
  return (
    <div
      className={`pointer-events-none absolute z-20 flex gap-3 max-lg:inset-x-3 max-lg:bottom-[150px] max-lg:overflow-x-auto lg:top-1/2 lg:w-[236px] lg:-translate-y-[44%] lg:flex-col lg:gap-3 ${
        right ? 'lg:right-8' : 'lg:left-8'
      }`}
    >
      {sub.cards.map((c, i) => (
        <motion.div
          key={`${sub.id}-${c.tag}`}
          ref={(el) => {
            if (cardRefs.current) cardRefs.current[i] = el
          }}
          initial={{ opacity: 0, x: right ? 40 : -40, filter: 'blur(4px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)', transition: { delay: 0.6 + i * 0.12, duration: 0.55, ease: EASE } }}
          exit={{ opacity: 0, x: right ? 20 : -20, transition: { duration: 0.2, delay: i * 0.03 } }}
          className="glass-panel pointer-events-auto relative min-w-[170px] p-3 lg:min-w-0"
          style={{ [right ? 'borderLeft' : 'borderRight']: '2px solid #E60012' } as React.CSSProperties}
        >
          <div className="flex items-center justify-between font-mono text-[8.5px] tracking-[0.22em] text-steel">
            <span>{c.tag}</span>
            <span className="text-ms/30">
              {sub.index}.{i + 1}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-[22px] font-bold leading-none tracking-[-0.03em] text-ms">{c.metric}</span>
            {c.unit && <span className="font-mono text-[9.5px] tracking-[0.16em] text-crimson">{c.unit}</span>}
          </div>
          <p className="mt-1.5 hidden text-[11px] leading-snug text-ms/55 lg:block">{c.body}</p>
        </motion.div>
      ))}
    </div>
  )
}

function ExitBar({ sub }: { sub: Subsystem }) {
  const setFocus = useShowcase((s) => s.setFocus)
  const i = SUBSYSTEMS.findIndex((s) => s.id === sub.id)
  const prev = SUBSYSTEMS[(i + SUBSYSTEMS.length - 1) % SUBSYSTEMS.length]
  const next = SUBSYSTEMS[(i + 1) % SUBSYSTEMS.length]
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0, transition: { delay: 0.2 } }}
      exit={{ opacity: 0, y: -10, transition: { duration: 0.2 } }}
      className="pointer-events-auto absolute left-1/2 top-[76px] z-30 flex -translate-x-1/2 items-stretch gap-px max-lg:top-auto max-lg:bottom-[96px]"
    >
      <button
        onClick={() => setFocus(prev.id)}
        aria-label={`Previous: ${prev.dockLabel}`}
        title={prev.hoverLabel}
      className="glass-panel flex items-center gap-1.5 px-2.5 font-mono text-[11px] text-steel transition-colors hover:text-ms"
      >
        ← <Telltale id={prev.id} size={16} />
      </button>
      <button
        onClick={() => setFocus(null)}
        className="group flex items-center gap-3 border border-crimson bg-carbon/80 px-4 py-1.5 font-display text-[10.5px] font-bold tracking-[0.2em] text-ms backdrop-blur transition-colors hover:bg-crimson"
      >
        <span className="h-1.5 w-1.5 bg-crimson transition-colors group-hover:bg-white" />
        EXIT INSPECTION
        <kbd className="border border-ms/25 px-1.5 py-0.5 font-mono text-[9.5px] tracking-[0.1em] text-ms/70">ESC</kbd>
      </button>
      <button
        onClick={() => setFocus(next.id)}
        aria-label={`Next: ${next.dockLabel}`}
        title={next.hoverLabel}
      className="glass-panel flex items-center gap-1.5 px-2.5 font-mono text-[11px] text-steel transition-colors hover:text-ms"
      >
        <Telltale id={next.id} size={16} /> →
      </button>
    </motion.div>
  )
}

export function Callouts() {
  const focus = useShowcase((s) => s.focus)
  const cardRefs = useRef<(HTMLDivElement | null)[]>([])
  const sub = focus ? SUBSYSTEM_MAP[focus] : null
  return (
    <AnimatePresence mode="wait">
      {sub && (
        <motion.div key={sub.id} className="pointer-events-none fixed inset-0 z-20" exit={{ opacity: 1 }}>
          <Header sub={sub} />
          <Cards sub={sub} cardRefs={cardRefs} />
          <LeaderLines sub={sub} cards={cardRefs} />
          <ExitBar sub={sub} />
          {sub.id === 'cabin' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { delay: 1.2 } }}
              exit={{ opacity: 0 }}
              className="absolute bottom-[104px] left-1/2 -translate-x-1/2 font-mono text-[10px] tracking-[0.24em] text-ms/50 max-lg:hidden"
            >
              MOVE THE POINTER TO LOOK AROUND
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

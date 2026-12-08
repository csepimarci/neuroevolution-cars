import { AnimatePresence, motion, useAnimationFrame } from 'framer-motion'
import { useRef } from 'react'
import { SUBSYSTEM_MAP } from '../../data/carSpecs'
import { sim, useShowcase } from '../../store'

/** Screen-space crimson reticle + floating label around the hovered 3D zone. */
export function HoverReticle() {
  const hovered = useShowcase((s) => s.hovered)
  const focus = useShowcase((s) => s.focus)
  const frame = useRef<HTMLDivElement>(null)
  const smooth = useRef({ x0: 0, y0: 0, x1: 0, y1: 0, init: false })

  useAnimationFrame(() => {
    const el = frame.current
    if (!el) return
    const b = sim.hoverBox
    if (!b.visible) {
      el.style.opacity = '0'
      return
    }
    const s = smooth.current
    const pad = 10
    const k = s.init ? 0.35 : 1
    s.x0 += (b.x0 - pad - s.x0) * k
    s.y0 += (b.y0 - pad - s.y0) * k
    s.x1 += (b.x1 + pad - s.x1) * k
    s.y1 += (b.y1 + pad - s.y1) * k
    s.init = true
    el.style.opacity = '1'
    el.style.transform = `translate3d(${s.x0}px, ${s.y0}px, 0)`
    el.style.width = `${Math.max(40, s.x1 - s.x0)}px`
    el.style.height = `${Math.max(40, s.y1 - s.y0)}px`
  })

  const sub = hovered && hovered !== focus ? SUBSYSTEM_MAP[hovered] : null
  if (!sub) smooth.current.init = false

  return (
    <AnimatePresence>
      {sub && (
        <motion.div
          key={sub.id}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="pointer-events-none fixed inset-0 z-20"
        >
          <div ref={frame} className="absolute left-0 top-0 transition-opacity duration-150" style={{ opacity: 0 }}>
            {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
              <span
                key={c}
                className="absolute h-4 w-4 border-crimson"
                style={{
                  top: c[0] === 't' ? 0 : undefined,
                  bottom: c[0] === 'b' ? 0 : undefined,
                  left: c[1] === 'l' ? 0 : undefined,
                  right: c[1] === 'r' ? 0 : undefined,
                  borderTopWidth: c[0] === 't' ? 2 : 0,
                  borderBottomWidth: c[0] === 'b' ? 2 : 0,
                  borderLeftWidth: c[1] === 'l' ? 2 : 0,
                  borderRightWidth: c[1] === 'r' ? 2 : 0,
                  boxShadow: '0 0 12px rgba(230,0,18,0.45)',
                }}
              />
            ))}
            <span className="absolute left-1/2 top-1/2 h-px w-3 -translate-x-1/2 bg-crimson/70" />
            <span className="absolute left-1/2 top-1/2 h-3 w-px -translate-y-1/2 bg-crimson/70" />
            <div className="absolute -top-8 left-0 flex items-center gap-2 whitespace-nowrap bg-carbon/85 py-1.5 pl-2 pr-3 backdrop-blur">
              <span className="bg-crimson px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">{sub.index}</span>
              <span className="font-display text-[10.5px] font-bold tracking-[0.12em] text-ms">{sub.hoverLabel.toUpperCase()}</span>
              <span className="font-mono text-[11px] text-crimson">→</span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

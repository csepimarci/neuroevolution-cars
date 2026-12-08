import { motion } from 'framer-motion'
import { SUBSYSTEMS } from '../../data/carSpecs'
import { useShowcase } from '../../store'

export function Dock() {
  const focus = useShowcase((s) => s.focus)
  const hovered = useShowcase((s) => s.hovered)
  const setFocus = useShowcase((s) => s.setFocus)
  const setHovered = useShowcase((s) => s.setHovered)

  return (
    <nav
      aria-label="Vehicle subsystems"
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex justify-center bg-gradient-to-t from-carbon/90 via-carbon/50 to-transparent px-3 pb-3 pt-8 md:pb-4"
    >
      <ul className="glass-panel scrollbar-none flex max-w-full gap-px overflow-x-auto rounded-sm p-1">
        {SUBSYSTEMS.map((s) => {
          const active = focus === s.id
          const hot = hovered === s.id
          return (
            <li key={s.id}>
              <button
                onClick={() => setFocus(active ? null : s.id)}
                onMouseEnter={() => setHovered(s.id, 'dock')}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(s.id, 'dock')}
                onBlur={() => setHovered(null)}
                aria-pressed={active}
                className={`relative flex min-w-[92px] flex-col items-start gap-0.5 px-3 py-1.5 text-left transition-colors md:min-w-[108px] ${
                  active ? 'bg-ms/[0.07]' : hot ? 'bg-ms/[0.05]' : 'hover:bg-ms/[0.04]'
                }`}
              >
                <span className={`font-mono text-[9px] tracking-[0.2em] ${active || hot ? 'text-crimson' : 'text-steel'}`}>{s.index}</span>
                <span className={`whitespace-nowrap font-display text-[10.5px] font-bold tracking-[0.12em] ${active ? 'text-ms' : 'text-ms/80'}`}>
                  {s.dockLabel}
                </span>
                {(active || hot) && (
                  <motion.span
                    layoutId={active ? 'dock-active' : undefined}
                    className={`absolute inset-x-3 bottom-0 h-[2px] ${active ? 'bg-crimson' : 'bg-crimson/50'}`}
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

import { motion } from 'framer-motion'
import { SUBSYSTEMS } from '../../data/carSpecs'
import { useShowcase } from '../../store'
import { Telltale } from './Telltale'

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
                aria-label={s.hoverLabel}
                title={s.hoverLabel}
                className={`relative flex h-11 w-12 items-center justify-center transition-colors md:h-12 md:w-14 ${
                  active ? 'bg-ms/[0.07]' : hot ? 'bg-ms/[0.05]' : 'hover:bg-ms/[0.04]'
                }`}
              >
                <span className={active || hot ? 'text-ms' : 'text-ms/55'}>
                  <Telltale id={s.id} lit={active || hot} />
                </span>
                {(active || hot) && (
                  <motion.span
                    layoutId={active ? 'dock-active' : undefined}
                    className={`absolute inset-x-2.5 bottom-0 h-[2px] ${active ? 'bg-crimson' : 'bg-crimson/50'}`}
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

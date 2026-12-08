import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { engineAudio } from '../audio/EngineAudio'
import { SUBSYSTEMS } from '../data/carSpecs'
import { useShowcase } from '../store'
import { Callouts } from './hud/Callouts'
import { CarSwitcher, Credits } from './hud/CarSwitcher'
import { Dock } from './hud/Dock'
import { Hero } from './hud/Hero'
import { HoverReticle } from './hud/HoverReticle'
import { ReserveDrawer } from './hud/ReserveDrawer'
import { TopBar } from './hud/TopBar'

function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const s = useShowcase.getState()
      if (e.key === 'Escape') {
        if (s.drawerOpen) s.setDrawer(false)
        else if (s.focus) s.setFocus(null)
        return
      }
      if (s.drawerOpen) return
      if (s.active !== 'gtr') return
      const n = Number(e.key)
      if (n >= 1 && n <= SUBSYSTEMS.length) {
        s.setFocus(SUBSYSTEMS[n - 1].id)
        return
      }
      if (s.focus && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        const i = SUBSYSTEMS.findIndex((x) => x.id === s.focus)
        const d = e.key === 'ArrowRight' ? 1 : -1
        s.setFocus(SUBSYSTEMS[(i + d + SUBSYSTEMS.length) % SUBSYSTEMS.length].id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

function useAudioSync() {
  const on = useShowcase((s) => s.audioOn)
  useEffect(() => {
    void engineAudio.setEnabled(on)
  }, [on])
}

/** Inspection letterbox bars – a cinematic cue that time has slowed. */
function Letterbox() {
  const focus = useShowcase((s) => s.focus)
  return (
    <>
      {(['top', 'bottom'] as const).map((side) => (
        <motion.div
          key={side}
          className={`pointer-events-none absolute inset-x-0 z-10 h-[4vh] bg-carbon ${side === 'top' ? 'top-0' : 'bottom-0'}`}
          initial={false}
          animate={{ scaleY: focus ? 1 : 0, opacity: focus ? 0.85 : 0 }}
          style={{ transformOrigin: side }}
          transition={{ duration: 0.7, ease: [0.2, 0.7, 0.2, 1] }}
        />
      ))}
    </>
  )
}

export function HUD() {
  useKeyboard()
  useAudioSync()
  const active = useShowcase((s) => s.active)
  const [intro, setIntro] = useState(true)
  useEffect(() => {
    const t = window.setTimeout(() => setIntro(false), 900)
    return () => window.clearTimeout(t)
  }, [])

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <Letterbox />
      <TopBar />
      <Hero />
      <HoverReticle />
      <Callouts />
      {active === 'gtr' && <Dock />}
      <CarSwitcher />
      <Credits />
      <ReserveDrawer />
      <AnimatePresence>
        {intro && (
          <motion.div
            key="intro"
            className="pointer-events-none absolute inset-0 z-[60] flex items-center justify-center bg-carbon"
            exit={{ opacity: 0, transition: { duration: 1.1, ease: 'easeOut' } }}
          >
            <div className="font-mono text-[10px] tracking-[0.4em] text-steel">GT-R // APEX EDITION</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

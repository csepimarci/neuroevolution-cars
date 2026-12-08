import { useEffect, useState } from 'react'
import { HUD } from './components/HUD'
import { Scene } from './components/Scene'

export default function App() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    // Canvas textures use the bundled webfonts – wait for them before building the scene.
    let alive = true
    const go = () => alive && setReady(true)
    if ("fonts" in document) {
      Promise.all([
        document.fonts.load('700 44px "Space Grotesk"'),
        document.fonts.load('700 46px "JetBrains Mono"'),
        document.fonts.load('700 46px "Inter"'),
      ])
        .catch(() => undefined)
        .finally(go)
    } else go()
    return () => {
      alive = false
    }
  }, [])

  return (
    <main className="relative h-full w-full select-none bg-carbon">
      <div className="absolute inset-0">{ready && <Scene />}</div>
      <HUD />
    </main>
  )
}

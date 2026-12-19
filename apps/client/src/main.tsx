import { useState, useEffect, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import type { Profile } from '@moc/shared'
import { Menu } from './Menu.tsx'
import { applySettings, preferences } from './common.tsx'
import { click } from './audio.ts'
import '@fontsource/anton/latin-400.css'
import '@fontsource/oswald/700.css'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import './base.css'
import './menu.css'

const Game = lazy(() => import('./Game.tsx'))
function App() {
  const [player, setPlayer] = useState<Profile>()
  const [error, setError] = useState('')
  const [settings, change] = useState(preferences)
  useEffect(() => applySettings(settings), [settings])
  const options = { settings, change }
  if (!player)
    return (
      <Menu
        {...options}
        error={error}
        enter={(p) => {
          setError('')
          setPlayer(p)
        }}
      />
    )
  return (
    <Suspense fallback={<div className="waiting">Настройка частоты…</div>}>
      <Game
        {...options}
        player={player}
        exit={(notice = '') => {
          setError(notice)
          setPlayer(undefined)
        }}
      />
    </Suspense>
  )
}
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('button')) click()
})
createRoot(document.getElementById('root')!).render(<App />)

import { useEffect, useRef } from 'react'
import type { Input } from '@moc/network'

const bindings: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
}

export function useKeys(enabled: boolean, send: (msg: Input) => void, action: (code: string) => void) {
  const events = useRef(action)
  events.current = action
  useEffect(() => {
    if (!enabled) return
    const down = new Set<string>()
    function transmit() {
      let x = 0,
        y = 0
      for (const code of down) {
        const [dx, dy] = bindings[code]!
        x += dx
        y += dy
      }
      send({ type: 'steer', x: Math.sign(x) as -1 | 0 | 1, y: Math.sign(y) as -1 | 0 | 1 })
    }
    function press(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.code === 'Enter' && document.activeElement?.matches('button:focus-visible')) return
      if (bindings[e.code]) {
        e.preventDefault()
        events.current('steer')
        down.add(e.code)
        transmit()
      } else if (
        ['Escape', 'Enter', 'KeyE', 'KeyJ', 'KeyM', 'KeyI', 'F1', 'F2', 'F3', 'F4'].includes(e.code)
      ) {
        e.preventDefault()
        events.current(e.code)
      }
    }
    function release(e: KeyboardEvent) {
      if (down.delete(e.code)) transmit()
    }
    function stop() {
      if (down.size) {
        down.clear()
        transmit()
      }
    }
    const timer = setInterval(() => {
      if (down.size) transmit()
    }, 175)
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', stop)
    return () => {
      clearInterval(timer)
      stop()
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', stop)
    }
  }, [enabled, send])
}

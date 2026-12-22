import { useState, useCallback, useEffect, useRef } from 'react'
import type { Snapshot, Event, Input } from '@moc/network'
import type { Pack, Listing } from '@moc/inventory'
import type { Exchange } from '@moc/dialogues'
import { protocolVersion, type Report, type ChatLine } from '@moc/shared'
import { regular } from '@moc/characters'
import { click } from './audio.ts'

export function useRoom(id: string, exit: (notice?: string) => void) {
  const [origin, identify] = useState(regular)
  const [frame, update] = useState<Snapshot>()
  const [report, setReport] = useState<Report>()
  const [chat, lines] = useState<ChatLine[]>([])
  const [listing, display] = useState<Listing>()
  const [dialogue, speak] = useState<Exchange>()
  const [pack, inventory] = useState<Pack>()
  const [notice, notify] = useState('')
  const [online, connect] = useState(false)
  const socket = useRef<WebSocket | null>(null)
  const leave = useRef(exit)
  leave.current = exit
  useEffect(() => {
    if (!notice) return
    const handle = setTimeout(() => notify(''), 3000)
    return () => clearTimeout(handle)
  }, [notice])
  useEffect(() => {
    let ended = false
    let retry: ReturnType<typeof setTimeout>
    let attempts = 0
    function open() {
      const ws = new WebSocket(
        (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/world',
      )
      socket.current = ws
      // An idle room sends identical snapshots. Leave open panels and their focus alone.
      let lastFrame: string | undefined
      ws.onmessage = ({ data }) => {
        if (ended || data === lastFrame) return
        const packet: Event = JSON.parse(data)
        switch (packet.type) {
          case 'hello':
            if (packet.id !== id || packet.version !== protocolVersion)
              return leave.current('Обнови страницу для подключения.')
            identify(packet.origin)
            connect(true)
            attempts = 0
            break
          case 'report':
            setReport(packet.report)
            break
          case 'listing':
            display(packet.listing)
            break
          case 'inventory':
            inventory(packet.pack)
            if (packet.message) notify(packet.message)
            break
          case 'state':
            lastFrame = data
            update(packet)
            break
          case 'conversation':
            speak(packet.dialogue)
            click('radio')
            break
          case 'error':
            notify(packet.message)
            break
          case 'chat':
            lines((previous) => [...previous.slice(-49), packet.line])
            break
        }
      }
      ws.onclose = ({ code }) => {
        if (ended) return
        display(undefined)
        connect(false)
        speak(undefined)
        if (code === 4001) return leave.current('Время сеанса истекло. Войди снова.')
        if (code === 4009) return leave.current('Этот персонаж вошёл с другого устройства.')
        if (code === 4013) return leave.current('Сервер заполнен. Попробуй позже.')
        if (attempts >= 5) return leave.current('Не удалось восстановить связь.')
        retry = setTimeout(open, Math.min(5000, 500 * 2 ** attempts++))
      }
    }
    open()
    return () => {
      ended = true
      clearTimeout(retry)
      socket.current?.close()
    }
  }, [id])

  const send = useCallback((data: Input) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(data))
  }, [])
  return { listing, display, frame, report, origin, pack, chat, dialogue, speak, notice, online, send }
}

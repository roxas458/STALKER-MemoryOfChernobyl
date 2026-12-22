import { useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { Hud } from './hud/Hud.tsx'
import { nearby, talkRange, npcs, npcIds, width, height } from '@moc/world'
import { tasks } from '@moc/dialogues'
import { Bulletin } from './Bulletin.tsx'
import { distance, type Positions, type Actor, type NpcId, type Point, type Profile } from '@moc/shared'
import { Dialog, Help, Options, Portrait, type OptionsProps } from './common.tsx'
import { useRoom } from './useRoom.ts'
import { Field } from './field/Field.tsx'
import { useKeys } from './field/controls.ts'
import { Talk } from './Talk.tsx'
import { Inventory } from './inventory/Inventory.tsx'
import { keys } from '@moc/inventory'
import './game.css'

type Panel = 'map' | 'diary' | 'pause' | 'settings' | 'help' | 'chat'
const titles = {
  map: 'Карта переправы',
  diary: 'Дневник КПК',
  pause: 'Меню игры',
  settings: 'Опции',
  help: 'Управление',
  chat: 'Чат локации',
}

function position(p: Point) {
  return { left: (p.x * 100) / width + '%', top: (p.y * 100) / height + '%' }
}
function MapView({
  positions,
  actors,
  id,
  interact,
  move,
}: {
  positions: Positions
  actors: Actor[]
  id: string
  interact: (npc: NpcId) => void
  move: (p: Point) => void
}) {
  return (
    <>
      <div
        className="atlas"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          move({
            x: ((e.clientX - rect.left) * width) / rect.width,
            y: ((e.clientY - rect.top) * height) / rect.height,
          })
        }}
      >
        {actors.map((a) => (
          <i title={a.name} key={a.id} className={a.id === id ? 'you' : ''} style={position(a)} />
        ))}
        {npcIds.map((npc) => (
          <button
            key={npc}
            data-id={npc}
            style={position(positions[npc])}
            onClick={(e) => {
              e.stopPropagation()
              interact(npc)
            }}
          >
            {npcs[npc].name}
          </button>
        ))}
      </div>
      <p>Кордон · Переправа. Выбери точку или персонажа. Жёлтая метка показывает твоё положение.</p>
    </>
  )
}

export default function Game({
  player,
  exit,
  settings,
  change,
}: OptionsProps & { player: Profile; exit: (notice?: string) => void }) {
  const { frame, report, pack, send, online, notice, chat, dialogue, speak } = useRoom(player.id, exit)
  const [inventory, equip] = useState(false)
  const [panel, show] = useState<Panel>()
  const [unread, mark] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const pending = useRef<{ npc: NpcId; target: Point; issued: number } | undefined>(undefined)
  const self = frame?.actors.find((a) => a.id === player.id)
  const near = self && frame && nearby(self, frame.positions, tasks[frame.stage].npc ?? 'guide')
  const last = chat.at(-1)
  useEffect(() => {
    if (last) mark(true)
  }, [last])
  useEffect(() => {
    if (panel === 'chat') {
      mark(false)
      input.current?.focus()
      const log = document.querySelector('.chatlog')
      if (log) log.scrollTop = log.scrollHeight
    }
  }, [panel, last])
  useEffect(() => {
    if (!online) pending.current = undefined
    const order = pending.current
    if (!frame || !self || !order || panel || inventory || dialogue) return
    const target = frame.positions[order.npc]
    if (distance(self, target) < talkRange - 15) {
      pending.current = undefined
      send({ type: 'talk', npc: order.npc })
      return
    }
    const now = performance.now()
    if (now - order.issued > 450 && (!frame.destination || distance(order.target, target) > 25)) {
      pending.current = { ...order, target, issued: now }
      send({ type: 'walk', x: target.x, y: target.y })
    }
  }, [online, frame, self, panel, inventory, dialogue, send])

  function navigate(point: Point) {
    pending.current = undefined
    show(undefined)
    send({ type: 'walk', x: point.x, y: point.y })
  }
  function interact(npc: NpcId) {
    show(undefined)
    if (!frame || !self) return
    const target = frame.positions[npc]
    if (distance(self, target) < talkRange - (target.moving ? 15 : 0)) {
      pending.current = undefined
      send({ type: 'talk', npc })
    } else {
      navigate(target)
      pending.current = { npc, target, issued: performance.now() }
    }
  }
  useKeys(online && !panel && !inventory && !dialogue, send, (code) => {
    if (code === 'KeyI') equip(true)
    const index = keys.findIndex((key) => key === code)
    if (index >= 0 && pack) send({ type: 'pack', item: pack.quick[index]!, target: 'use' })
    if (code === 'steer') pending.current = undefined
    if (code === 'KeyE' && near) interact(near)
    if (code === 'KeyM') show('map')
    if (code === 'KeyJ') show('diary')
    if (code === 'Escape') show('pause')
    if (code === 'Enter') show('chat')
  })

  if (!frame || !self || !pack || !report) return <div className="waiting">Установка связи…</div>
  const task = tasks[frame.stage]
  const dusk = Math.max(0, Math.min(1, (Math.cos((report.minute * Math.PI) / 720) + 0.15) * 1.6))
  const close = () => show(panel === 'help' || panel === 'settings' ? 'pause' : undefined)
  return (
    <main className={inventory ? 'game inspecting' : 'game'}>
      <Field
        frame={frame}
        covered={!!dialogue || inventory}
        id={player.id}
        weather={settings.weather}
        move={navigate}
        interact={interact}
      />
      <div className="shade" style={{ backgroundColor: 'rgb(8 19 43 / ' + dusk * 0.35 + ')' }} />
      <Hud
        minute={report.minute}
        self={self}
        frame={frame}
        pack={pack}
        unread={unread}
        show={show}
        openPack={() => equip(true)}
        use={(item) => send({ type: 'pack', item, target: 'use' })}
      />
      {near && !panel && !dialogue && (
        <button className="talk" onClick={() => interact(near)}>
          <kbd>E</kbd> Поговорить · {npcs[near].name}
        </button>
      )}
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {!online && <div className="lost">Восстановление связи…</div>}
      {inventory && pack && (
        <Inventory
          minute={report.minute}
          positions={frame.positions}
          player={self}
          pack={pack}
          send={send}
          close={() => equip(false)}
          notice={notice}
        />
      )}
      {dialogue && (
        <Talk
          dialogue={dialogue}
          player={player}
          choose={(answer) => send({ type: 'talk', npc: dialogue.npc, answer })}
          close={() => {
            send({ type: 'bye' })
            speak(undefined)
          }}
        />
      )}
      {panel && (
        <Dialog key={panel} title={titles[panel]} close={close} className={panel}>
          {panel === 'map' && (
            <MapView
              positions={frame.positions}
              actors={frame.actors}
              id={player.id}
              move={navigate}
              interact={interact}
            />
          )}
          {panel === 'pause' && (
            <div className="list">
              <button className="primary" onClick={close}>
                Продолжить
              </button>
              <button className="secondary" onClick={() => show('settings')}>
                Опции
              </button>
              <button className="secondary" onClick={() => show('help')}>
                Управление
              </button>
              <button className="secondary" onClick={() => exit()}>
                В главное меню
              </button>
              <p>
                Нажми на радар для карты, на коробку патронов для инвентаря. Кнопки дневника и чата рядом со
                счётчиком.
              </p>
              <a className="secondary save-file" href="/api/backup" download>
                Скачать персонажа
              </a>
              <p>
                На бесплатном сервере прогресс может исчезнуть после сна или обновления. Скачай файл перед
                выходом. Восстановление доступно в меню «Загрузить игру».
              </p>
            </div>
          )}
          {panel === 'settings' && <Options value={settings} change={change} />}
          {panel === 'help' && <Help />}
          {panel === 'diary' && (
            <Bulletin report={report} interact={interact}>
              <div className="identity-strip">
                <Portrait index={player.portrait} />
                <div>
                  <b>{player.name}</b>
                  <small>{frame.stage === 'complete' ? 'Связной' : 'Новичок'}</small>
                </div>
                <span>
                  Кордон · Переправа<small>В сети · {frame.actors.length}</small>
                </span>
              </div>
              <h3>Три коротких</h3>
              <p>{task.text}</p>
              <p>
                {frame.stage === 'arrival'
                  ? 'У костра на западном берегу дежурит проводник. Похоже, он ждёт кого-то с реки.'
                  : frame.stage === 'transmitter'
                    ? 'Отряд пропал на восточном берегу. Радистка Ива перехватила сообщение к северу от моста.'
                    : 'Запись из эфира · «Маяк, это Первый. Увидели твой огонь. Выходим к старой пристани. Не гаси его…»'}
              </p>
              {task.npc ? (
                <button className="primary" onClick={() => interact(task.npc!)}>
                  Идти к цели
                </button>
              ) : (
                <strong>Задание выполнено · 350 RU, антирад и артефакт «Огонёк»</strong>
              )}
            </Bulletin>
          )}
          {panel === 'chat' && (
            <>
              <div className="chatlog" aria-live="polite">
                {!chat.length && <p>В эфире тихо. Твоё сообщение увидят все на переправе.</p>}
                {chat.map((line, i) => (
                  <p key={i}>
                    <strong>{line.author}</strong> {line.text}
                  </p>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const value = input.current!.value.trim()
                  if (value) send({ type: 'say', text: value })
                  input.current!.value = ''
                  input.current!.focus()
                }}
              >
                <input placeholder="Сообщение" ref={input} aria-label="Сообщение" maxLength={160} />
                <button type="submit" className="icon" aria-label="Отправить">
                  <Send size={20} />
                </button>
              </form>
              {notice && <p role="status">{notice}</p>}
            </>
          )}
        </Dialog>
      )}
    </main>
  )
}

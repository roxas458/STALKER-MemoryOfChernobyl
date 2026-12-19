import { useEffect, useRef, useState } from 'react'
import { Backpack, BookOpen, Map as MapIcon, Menu, MessageSquare, Radio, Send, Users } from 'lucide-react'
import { nearby, npcs, npcIds, width, height } from '@moc/world'
import { tasks } from '@moc/dialogues'
import type { Actor, NpcId, Point, Profile } from '@moc/shared'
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
  actors,
  id,
  interact,
  move,
}: {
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
            style={position(npcs[npc])}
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
  const { frame, pack, send, online, notice, chat, dialogue, speak } = useRoom(player.id, exit)
  const [inventory, equip] = useState(false)
  const [panel, show] = useState<Panel>()
  const [unread, mark] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const pending = useRef<NpcId | undefined>(undefined)
  const self = frame?.actors.find((a) => a.id === player.id)
  const near = self && nearby(self)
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
    if (near && pending.current === near && !panel && !inventory && !dialogue) {
      pending.current = undefined
      send({ type: 'talk', npc: near })
    }
  }, [near, panel, inventory, dialogue, send])

  function navigate(point: Point) {
    pending.current = undefined
    show(undefined)
    send({ type: 'walk', x: point.x, y: point.y })
  }
  function interact(npc: NpcId) {
    show(undefined)
    if (npc === near) {
      pending.current = undefined
      send({ type: 'talk', npc })
    } else {
      const target = npcs[npc]
      navigate({ x: target.x - 24, y: target.y + 48 })
      pending.current = npc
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

  if (!frame || !self) return <div className="waiting">Установка связи…</div>
  const task = tasks[frame.stage]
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
      <div className="shade" />
      <section className="hud">
        <button className="location" onClick={() => show('map')} aria-label="Карта">
          <span className="minimap">
            <i style={position(self)} />
          </span>
          <span>
            <b>Кордон · Переправа</b>
            <small>
              <Users size={14} /> В сети · {frame.actors.length}
            </small>
          </span>
        </button>
        <button className="mission" onClick={() => show('diary')}>
          <Radio size={19} />
          <span>
            <b>Три коротких</b>
            <small>{task.text}</small>
          </span>
        </button>
      </section>
      <button
        className="tool open-pack"
        aria-label="Инвентарь"
        title="Инвентарь · I"
        onClick={() => equip(true)}
      >
        <Backpack />
      </button>
      <div className="hud-actions">
        <button className="tool" aria-label="Карта местности" title="Карта · M" onClick={() => show('map')}>
          <MapIcon />
        </button>
        <button className="tool" aria-label="Дневник" title="Дневник · J" onClick={() => show('diary')}>
          <BookOpen />
        </button>
        <button className="tool" aria-label="Меню игры" title="Меню · Esc" onClick={() => show('pause')}>
          <Menu />
        </button>
      </div>
      <section className="bio metal">
        <Portrait index={player.portrait} />
        <span>
          <b>{player.name}</b>
          <small>{frame.stage === 'complete' ? 'Связной' : 'Новичок'}</small>
        </span>
      </section>
      {near && !panel && !dialogue && (
        <button className="talk" onClick={() => interact(near)}>
          <kbd>E</kbd> Поговорить · {npcs[near].name}
        </button>
      )}
      <button
        className={'tool chatbtn' + (unread ? ' unread' : '')}
        title="Чат · Enter"
        aria-label="Чат"
        onClick={() => show('chat')}
      >
        <MessageSquare />
      </button>
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {!online && <div className="lost">Восстановление связи…</div>}
      {inventory && pack && (
        <Inventory player={self} pack={pack} send={send} close={() => equip(false)} notice={notice} />
      )}
      {dialogue && (
        <Talk
          dialogue={dialogue}
          player={player}
          choose={(answer) => send({ type: 'talk', npc: dialogue.npc, answer })}
          close={() => speak(undefined)}
        />
      )}
      {panel && (
        <Dialog key={panel} title={titles[panel]} close={close} className={panel}>
          {panel === 'map' && (
            <MapView actors={frame.actors} id={player.id} move={navigate} interact={interact} />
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
              <p>Пока меню открыто, мир продолжает жить. Прогресс сохраняется автоматически.</p>
            </div>
          )}
          {panel === 'settings' && <Options value={settings} change={change} />}
          {panel === 'help' && <Help />}
          {panel === 'diary' && (
            <>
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
                <strong>Задание выполнено · Звание «Связной»</strong>
              )}
            </>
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

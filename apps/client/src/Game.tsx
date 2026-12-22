import { useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { Hud } from './hud/Hud.tsx'
import { nearby, npcs, npcIds, width, height } from '@moc/world'
import { Contact } from './Contact.tsx'
import { tasks, second } from '@moc/dialogues'
import { Bulletin } from './Bulletin.tsx'
import { type Positions, type Actor, type NpcId, type Point, type Profile } from '@moc/shared'
import { Dialog, Help, Options, Portrait, type OptionsProps } from './common.tsx'
import { useRoom } from './useRoom.ts'
import { Field } from './field/Field.tsx'
import { useKeys } from './field/controls.ts'
import { Talk } from './Talk.tsx'
import { Inventory } from './inventory/Inventory.tsx'
import { fallen, fallenIds, isFallen, type FallenId, type Source, keys } from '@moc/inventory'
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
  search,
  positions,
  actors,
  id,
  interact,
  move,
}: {
  search: (id: FallenId) => void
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
        {fallenIds.map((id) => (
          <button
            type="button"
            className="grave"
            key={id}
            title={'Обыскать · ' + fallen[id].name}
            aria-label={'Обыскать · ' + fallen[id].name}
            style={position(fallen[id])}
            onClick={(e) => {
              e.stopPropagation()
              search(id)
            }}
          >
            †
          </button>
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
      <p>
        Кордон · Переправа. Выбери точку или персонажа. Жёлтая точка — ты. Крестом отмечены погибшие. Нажми,
        чтобы подойти и обыскать.
      </p>
    </>
  )
}

export default function Game({
  player,
  exit,
  settings,
  change,
}: OptionsProps & { player: Profile; exit: (notice?: string) => void }) {
  const { listing, display, frame, report, origin, pack, send, online, notice, chat, dialogue, speak } =
    useRoom(player.id, exit)
  const [selected, select] = useState<string>()
  const [center, recenter] = useState(0)
  const [opened, equip] = useState(false)
  const inventory = opened || !!listing
  const [panel, show] = useState<Panel>()
  const [unread, mark] = useState(false)
  const input = useRef<HTMLInputElement>(null)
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
    if (!online || listing || dialogue) select(undefined)
    if (listing || dialogue) show(undefined)
  }, [online, listing, dialogue])

  function navigate(point: Point) {
    select(undefined)
    recenter((n) => n + 1)
    show(undefined)
    send({ type: 'walk', x: point.x, y: point.y })
  }
  function interact(source: Source) {
    select(undefined)
    show(undefined)
    recenter((n) => n + 1)
    send({ type: 'approach', source })
  }
  useKeys(online && !selected && !panel && !inventory && !dialogue, send, (code) => {
    if (code === 'KeyI') equip(true)
    const index = keys.findIndex((key) => key === code)
    if (index >= 0 && pack) send({ type: 'pack', item: pack.quick[index]!, target: 'use' })
    if (code === 'steer') recenter((n) => n + 1)
    if (code === 'KeyE' && near) interact(near)
    if (code === 'KeyM') show('map')
    if (code === 'KeyJ') show('diary')
    if (code === 'Escape') show('pause')
    if (code === 'Enter') show('chat')
  })

  if (!frame || !self || !pack || !report) return <div className="waiting">Установка связи…</div>
  const task = tasks[frame.stage]
  const followup = second[frame.stage]
  const dusk = Math.max(0, Math.min(1, (Math.cos((report.minute * Math.PI) / 720) + 0.15) * 1.6))
  const close = () => show(panel === 'help' || panel === 'settings' ? 'pause' : undefined)
  return (
    <main className={inventory ? 'game inspecting' : 'game'}>
      <Field
        frame={frame}
        covered={!!dialogue || inventory || !!panel}
        origin={origin}
        selected={selected}
        center={center}
        health={pack.health}
        report={report}
        id={player.id}
        weather={settings.weather}
        move={navigate}
        select={(id) => {
          if (isFallen(id)) interact(id)
          else select(id)
        }}
      />
      <div className="shade" style={{ backgroundColor: 'rgb(8 19 43 / ' + dusk * 0.35 + ')' }} />
      {selected && (
        <Contact
          id={selected}
          self={self}
          actors={frame.actors}
          positions={frame.positions}
          origin={origin}
          report={report}
          close={() => select(undefined)}
          move={navigate}
          interact={interact}
          showDiary={() => {
            select(undefined)
            show('diary')
          }}
        />
      )}
      <Hud
        origin={origin}
        minute={report.minute}
        self={self}
        frame={frame}
        pack={pack}
        unread={unread}
        show={show}
        openPack={() => equip(true)}
        use={(item) => send({ type: 'pack', item, target: 'use' })}
      />
      {near && !selected && !inventory && !panel && !dialogue && (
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
          listing={listing}
          close={() => {
            if (listing) {
              send({ type: 'leave' })
              display(undefined)
            }
            equip(false)
          }}
          notice={notice}
        />
      )}
      {dialogue && !inventory && (
        <Talk
          dialogue={dialogue}
          notice={notice}
          shop={() => send({ type: 'open', source: dialogue.npc })}
          player={self}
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
              search={interact}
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
                  <small>{followup ? 'Связной' : 'Новичок'}</small>
                </div>
                <span>
                  Сентябрь 2011<small>Кордон · В сети {frame.actors.length}</small>
                </span>
              </div>
              {followup && <small className="closed-task">✓ Три коротких · 350 RU, антирад и «Огонёк»</small>}
              <h3>{followup ? 'Семь минут' : 'Три коротких'}</h3>
              <p>{task.text}</p>
              <p>
                {followup ??
                  (frame.stage === 'arrival'
                    ? 'У костра на западном берегу дежурит проводник. Похоже, он ждёт кого-то с реки.'
                    : frame.stage === 'transmitter'
                      ? 'Отряд пропал на восточном берегу. Радистка Ива перехватила сообщение к северу от моста.'
                      : 'Запись из эфира · «Маяк, это Первый. Увидели твой огонь. Выходим к старой пристани. Не гаси его…»')}
              </p>
              {task.npc ? (
                <button className="primary" onClick={() => interact(task.npc!)}>
                  Идти к цели
                </button>
              ) : (
                <strong>
                  Задание выполнено · {frame.stage === 'crew' ? 'Чистое небо' : 'Открытый эфир'}
                </strong>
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

import { useState, type ReactNode } from 'react'
import { BookOpen, Radio, Navigation } from 'lucide-react'
import { timeOfDay, dayNumber, npcIds, type NpcId, type Report } from '@moc/shared'
import { npcs } from '@moc/world'
import { Portrait } from './common.tsx'

export function Bulletin({
  report,
  interact,
  children,
}: {
  report: Report
  interact: (npc: NpcId) => void
  children: ReactNode
}) {
  const [listening, tune] = useState(false)
  return (
    <>
      <div className="diary-stations">
        <button aria-pressed={!listening} onClick={() => tune(false)}>
          <BookOpen size={16} /> Задание
        </button>
        <button aria-pressed={listening} onClick={() => tune(true)}>
          <Radio size={17} /> Сводка
        </button>
        <time>
          День {dayNumber(report.minute)} · {timeOfDay(report.minute)}
        </time>
      </div>
      {!listening ? (
        children
      ) : (
        <>
          <div className="roster">
            {npcIds.map((id) => {
              const npc = npcs[id]
              const duty = report.duties[id]
              return (
                <button
                  key={id}
                  onClick={() => interact(id)}
                  aria-label={'Идти к персонажу · ' + npc.name}
                  title={'Силы ' + duty.energy + '% · Сытость ' + duty.satiety + '%'}
                >
                  <Portrait index={npc.portrait} />
                  <span>
                    <b>{npc.name}</b> <small>{npc.role}</small>
                    <span>
                      {duty.action} {duty.travelling ? '→' : '·'} {duty.place}
                    </span>
                  </span>
                  <Navigation size={17} />
                </button>
              )
            })}
          </div>
          <div className="relay-log">
            <h3>
              Эфир переправы <small>Батареи · {report.batteries}</small>
            </h3>
            <div tabIndex={0} aria-label="Последние события">
              {report.journal.map((event, i) => (
                <div key={i}>
                  <time title={'День ' + dayNumber(event.minute)}>{timeOfDay(event.minute)}</time>
                  <span>
                    <b>{npcs[event.npc].name}</b> · {event.text}
                  </span>
                </div>
              ))}
            </div>
            <footer>
              Рейсы {report.deliveries} · Обходы {report.rounds} · Передачи {report.transmissions}
            </footer>
          </div>
        </>
      )}
    </>
  )
}

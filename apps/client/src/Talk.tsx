import { useEffect, useRef } from 'react'
import { tasks, second, type Exchange, type Answer } from '@moc/dialogues'
import type { Profile, Stage } from '@moc/shared'
import { npcs } from '@moc/world'
import { Overlay, Portrait } from './common.tsx'
import { ScrollRail } from './ScrollRail.tsx'
import './talk.css'

function Update({ stage }: { stage: Stage }) {
  const finished = ['complete', 'broadcast', 'archive', 'crew'].includes(stage)
  const start = stage === 'transmitter' || stage === 'trail'
  return (
    <div className={'radio-task ' + stage}>
      <i aria-hidden />
      <div>
        <b>{finished ? 'Задание выполнено' : start ? 'Новое задание' : 'Задание обновлено'}</b>
        <span>
          {stage === 'complete'
            ? 'Три коротких · 350 RU, антирад и «Огонёк»'
            : (second[stage] ? 'Семь минут' : 'Три коротких') + ' · ' + tasks[stage].text}
        </span>
      </div>
    </div>
  )
}
export function Talk({
  dialogue,
  player,
  choose,
  close,
  shop,
  notice,
}: {
  dialogue: Exchange
  player: Profile
  choose: (answer: Answer) => void
  close: () => void
  shop: () => void
  notice: string
}) {
  const speaker = npcs[dialogue.npc]
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function hotkey(e: KeyboardEvent) {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.code === 'KeyT') {
        shop()
        return
      }
      if (!/^[1-9]$/.test(e.key)) return
      const index = Number(e.key) - 1
      const reply = dialogue.replies[index]
      if (reply) choose(reply.id)
      else if (index === dialogue.replies.length) close()
    }
    window.addEventListener('keydown', hotkey)
    return () => window.removeEventListener('keydown', hotkey)
  }, [dialogue, choose, shop, close])
  return (
    <Overlay className={'talking ' + dialogue.npc} label={speaker.name} close={close}>
      <div className="transceiver">
        <div className="transceiver-art">
          <Portrait index={speaker.portrait} />
        </div>
        <section className="transcript">
          <div ref={scroll} className="logbook" tabIndex={0} role="log" aria-label="История разговора">
            <div>
              {dialogue.history.map((line, i) => (
                <div className={line.speaker} key={i}>
                  <strong>{line.speaker === 'npc' ? speaker.name : player.name}</strong>
                  <p>{line.text}</p>
                  {line.task && <Update stage={line.task} />}
                </div>
              ))}
            </div>
          </div>
          <ScrollRail viewport={scroll} follow={dialogue} />
        </section>
        <section className="answers" key={dialogue.line} aria-label="Варианты ответа">
          {dialogue.replies.map((r, i) => (
            <button key={r.id} onClick={() => choose(r.id)}>
              <span aria-hidden>{i + 1}.</span>
              {r.text}
            </button>
          ))}
          <button aria-label="Завершить разговор" onClick={close}>
            <span aria-hidden>{dialogue.replies.length + 1}.</span>Бывай.
          </button>
        </section>
        <button className="trade-key" title="Торговля · T" onClick={shop}>
          Торговля
        </button>
        {notice && (
          <div className="notice" role="status">
            {notice}
          </div>
        )}
      </div>
    </Overlay>
  )
}

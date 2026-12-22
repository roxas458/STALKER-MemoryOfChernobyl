import { useRef } from 'react'
import { ChevronsDown, Radio, Sun, Star } from 'lucide-react'
import type { Exchange, Answer } from '@moc/dialogues'
import type { Profile } from '@moc/shared'
import { npcs } from '@moc/world'
import { Overlay, Portrait } from './common.tsx'
import { ScrollRail } from './ScrollRail.tsx'
import './talk.css'

function Speaker({
  name,
  portrait,
  role,
  left,
}: {
  name: string
  portrait: number
  role: string
  left?: boolean
}) {
  return (
    <section className={'speaker ' + (left ? 'left' : 'right')}>
      <div className="badge" aria-hidden>
        <span>
          <ChevronsDown strokeWidth={3.5} />
          {left && (
            <>
              <Star />
              <Star />
            </>
          )}
        </span>
        {left && <span>{portrait === 3 ? <Sun /> : <Radio />}</span>}
      </div>
      <div className="mug">
        <Portrait index={portrait} />
      </div>
      <div className="nameplate">
        <strong>{name}</strong>
        <div>Группировка　{role}</div>
      </div>
    </section>
  )
}

export function Talk({
  dialogue,
  player,
  choose,
  close,
}: {
  dialogue: Exchange
  player: Profile
  choose: (answer: Answer) => void
  close: () => void
}) {
  const speaker = npcs[dialogue.npc]
  const scroll = useRef<HTMLDivElement>(null)
  return (
    <Overlay className={'talking ' + dialogue.npc} label={speaker.name} close={close}>
      <div className="transceiver">
        <Speaker
          {...speaker}
          left
          role={dialogue.npc === 'guide' ? 'Проводники' : dialogue.npc === 'watch' ? 'Дозор' : 'Связисты'}
        />
        <section className="transcript bezel">
          <div ref={scroll} className="logbook" tabIndex={0} role="log" aria-label="История разговора">
            <div>
              {dialogue.history.map((line, i) => (
                <div className={line.speaker} key={i}>
                  <strong>{line.speaker === 'npc' ? speaker.name : player.name}</strong>
                  <p>{line.text}</p>
                </div>
              ))}
            </div>
          </div>
          <ScrollRail viewport={scroll} follow={dialogue} />
        </section>
        <Speaker {...player} role="Одиночки" />
        <section className="answers bezel">
          <div key={dialogue.line}>
            {dialogue.replies.map((r) => (
              <button key={r.id} onClick={() => choose(r.id)}>
                {r.text}
              </button>
            ))}
            <button onClick={close}>Завершить разговор</button>
          </div>
        </section>
        <div className="baseplate" />
      </div>
    </Overlay>
  )
}

import { affiliation, careers, factions, residents, type Origin } from '@moc/characters'
import { npcs, talkRange } from '@moc/world'
import {
  distance,
  npcIds,
  timeOfDay,
  type Actor,
  type Point,
  type Positions,
  type Report,
  type NpcId,
} from '@moc/shared'
import { Dialog, Portrait } from './common.tsx'
import { Insignia } from './Insignia.tsx'

export function Contact({
  id,
  self,
  actors,
  positions,
  origin,
  report,
  close,
  interact,
  move,
  showDiary,
}: {
  id: string
  self: Actor
  actors: Actor[]
  positions: Positions
  origin: Origin
  report: Report
  close: () => void
  interact: (id: NpcId) => void
  move: (p: Point) => void
  showDiary: () => void
}) {
  const npc = npcIds.find((key) => key === id)
  const player = actors.find((a) => a.id === id)
  const profile = npc ? npcs[npc] : player
  const loc = npc ? positions[npc] : player
  const side = npc ? affiliation[npc] : (player?.side ?? 'loner')
  const current = npc ? report.duties[npc] : undefined
  const own = id === self.id
  return (
    <Dialog
      title={npc ? 'Досье сталкера' : own ? 'Мой профиль' : 'Игрок рядом'}
      close={close}
      className="contact"
    >
      {profile && loc ? (
        <>
          <div className="calling-card">
            <Portrait index={profile.portrait} />
            <div>
              <h3>{profile.name}</h3>
              <span>{npc ? npcs[npc].role : own ? careers[origin.profession][0] : 'Игрок в сети'}</span>
              <small>
                {factions[side].title}
                {npc ? ' · ' + residents[npc].rank : ''}
              </small>
            </div>
            <Insignia side={side} />
          </div>
          {npc && current ? (
            <>
              <p>{residents[npc].note}</p>
              <dl className="readings">
                <div>
                  <dt>Занятие</dt>
                  <dd>
                    {current.action} · {current.place}
                  </dd>
                </div>
                <div>
                  <dt>{current.travelling ? 'Прибытие' : 'До смены занятия'}</dt>
                  <dd>{timeOfDay(current.until)}</dd>
                </div>
                <div>
                  <dt>Силы / сытость</dt>
                  <dd>
                    {current.energy}% / {current.satiety}%
                  </dd>
                </div>
                <div>
                  <dt>При себе</dt>
                  <dd>{current.inventory.join(', ')}</dd>
                </div>
              </dl>
              <button className="primary" onClick={() => interact(npc)}>
                {distance(self, loc) <= talkRange ? 'Поговорить' : 'Подойти и поговорить'}
              </button>
            </>
          ) : own ? (
            <>
              <p>
                {origin.firstName && <b>{origin.firstName} · </b>}
                {origin.bio || careers[origin.profession][1]}
              </p>
              <p>
                {factions[side].title} · {factions[side].history}
              </p>
              <button className="primary" onClick={showDiary}>
                Открыть КПК
              </button>
            </>
          ) : (
            <>
              <p>Кордон · Переправа. {player?.moving ? 'В пути.' : 'На месте.'}</p>
              <button className="primary" onClick={() => move(loc)}>
                Идти к игроку
              </button>
            </>
          )}
        </>
      ) : (
        <p>Игрок покинул переправу.</p>
      )}
    </Dialog>
  )
}

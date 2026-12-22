import { echo } from './echo.ts'
export { second } from './echo.ts'
import type { NpcId, Save, Stage, Report } from '@moc/shared'

export type Line = { task?: Stage; speaker: 'player' | 'npc'; text: string }
export type Exchange = Conversation & { history: Line[] }
export type Answer =
  | 'fire'
  | 'signal'
  | 'story'
  | 'accept'
  | 'listen'
  | 'deliver'
  | 'work'
  | 'road'
  | 'echo'
  | 'trace'
  | 'verify'
  | 'release'
  | 'hide'
  | 'join'
export type Conversation = {
  npc: NpcId
  line: string
  replies: { id: Answer; text: string }[]
}

export const tasks: Record<Stage, { text: string; npc?: NpcId }> = {
  arrival: { text: 'Поговорить с Маяком у костра', npc: 'guide' },
  transmitter: { text: 'Найти Иву у вышки за мостом', npc: 'operator' },
  return: { text: 'Передать запись Маяку', npc: 'guide' },
  complete: { text: 'Расспросить Маяка о записке под катушкой', npc: 'guide' },
  trail: { text: 'Найти курьера Шороха', npc: 'courier' },
  reel: { text: 'Сверить запись с журналом Клёна', npc: 'watch' },
  decision: { text: 'Решить судьбу плёнки вместе с Ивой', npc: 'operator' },
  broadcast: { text: 'Предупреждение передано · получено 450 RU' },
  archive: { text: 'Плёнка передана · получено 250 RU', npc: 'operator' },
  crew: { text: 'Принят в полевую группу «Чистого неба»' },
}

const accept = { id: 'accept', text: 'Схожу к вышке. Жди здесь.' } as const
const listen = { id: 'listen', text: 'Включай запись.' } as const

// Only responses offered in the last conversation are accepted by the server.
export function converse(save: Save, npc: NpcId, answer?: Answer, report?: Report): Conversation {
  const say = (line: string, ...replies: Conversation['replies']) => ({ npc, line, replies })
  const followup = echo(save, npc, answer)
  if (followup) return followup
  if (npc === 'courier' || npc === 'watch') {
    const courier = npc === 'courier'
    const duty = report?.duties[npc]
    const work = { id: 'work', text: courier ? 'Как там связь на вышке?' : 'Что видел в обходе?' } as const
    const road = { id: 'road', text: 'Где здесь можно перейти реку?' } as const
    if (answer === 'road')
      return say(
        courier
          ? 'По настилу моста. За ним налево, по тропе к антенне. Ящики с батареями я только там и таскаю.'
          : 'Держись середины настила. Ниже по течению торчат сваи старой переправы. С берега кажется, что там мелко. Обманчивое место.',
        work,
      )
    if (answer === 'work' && report) {
      if (courier)
        return say(
          'У Ивы на вышке осталось батарей — ' +
            report.batteries +
            '. ' +
            (report.batteries === 0
              ? 'В эфире будет тихо, пока я не донесу запас.'
              : 'Каждый выход в эфир стоит одной батареи.') +
            ' Всего рейсов с грузом — ' +
            report.deliveries +
            '.',
          road,
        )
      const last = report.journal.find((entry) => entry.npc === npc && entry.text.startsWith('Проверил'))
      return say(
        (last
          ? 'В развалинах за мостом тихо. Свежих следов не видел.'
          : 'Проверяю опоры моста и старое здание на востоке.') +
          ' Полных обходов за всё время — ' +
          report.rounds +
          '.',
        road,
      )
    }
    const route = duty?.travelling ? ' Иду дальше. Следующая остановка — «' + duty.place + '».' : ''
    return say(
      (courier
        ? 'Шорох, связной. Если слышишь голос Ивы, значит, я не зря стоптал ботинки.'
        : 'Клён. Держу под присмотром оба берега. Видел что-нибудь на мосту?') + route,
      work,
      road,
    )
  }
  if (npc === 'operator') {
    if (save.stage === 'arrival')
      return say('Тише, я ловлю сигнал. Поговори с Маяком у костра на том берегу. Он знает, кого мы ищем.')
    if (save.stage === 'complete') return say('Слышишь? Три коротких. Теперь они знают, что мы их ждём.')
    if (save.stage === 'return' && answer !== 'listen')
      return say('Копия уже в твоём КПК. Маяк ждёт на западном берегу.', listen)
    if (answer === 'signal')
      return say(
        'Повторяется каждые семь минут, всегда с одной и той же паузой. Сперва я решила, что лента заела. Только в последний раз на заднем плане ударил колокол. На старой пристани до сих пор висит корабельный колокол. Если это они, у нас есть шанс.',
        listen,
      )
    if (answer === 'listen') {
      save.stage = 'return'
      return say(
        '«…Маяк, это Первый. Увидели твой огонь. Выходим к старой пристани. Не гаси его…» Запись у тебя в КПК. Отнеси её Маяку.',
      )
    }
    return say(
      'Я уж думала, кабель опять залило. А потом в шуме услышала его голос. Между позывными всего несколько секунд. Я записала последний сеанс.',
      { id: 'signal', text: 'Как ты поняла, что они ещё живы?' },
      listen,
    )
  }
  if (save.stage === 'return') {
    if (answer === 'deliver') {
      save.stage = 'complete'
      return say(
        'Первый… Живой! Значит, они видят нас с пристани. Подкину дров. Спасибо, ' +
          save.name +
          '. Твой позывной я запомнил. Держи триста пятьдесят, ампулы и мой «Огонёк». Только не носи его в кармане. Найди ему место на поясе.',
      )
    }
    return say('Ну что, Ива поймала их частоту?', { id: 'deliver', text: 'Вот запись. Они видят огонь.' })
  }
  if (save.stage === 'transmitter')
    return say('За мостом сверни налево, на север. Ива дежурит у подножия вышки.')
  const fire = { id: 'fire', text: 'Почему ты не можешь отойти от костра?' } as const
  if (answer === 'fire')
    return say(
      'По ту сторону реки туман. Оттуда мост виден как на ладони, только мостов три. Два ведут прямиком в воду. Мы договорились, что я буду жечь костёр у настоящего. Уйду на полчаса, а потом всю жизнь буду гадать, не тогда ли они вышли к реке.',
      accept,
    )
  if (answer === 'story')
    return say(
      'Вчера утром я переправил троих. К вечеру обещали вернуться. Первым шёл мой напарник, у него и позывной такой — Первый. Три коротких в эфире означают, что дорога свободна. А вчера вместо третьего сигнала в рации затрещало, будто кто-то ломал лёд. Потом тишина.',
      fire,
      accept,
    )
  if (answer === 'accept') {
    save.stage = 'transmitter'
    return say(
      'Иди по дороге на восток. За мостом сверни на север. Забери у Ивы запись и принеси сюда. Я пока поддержу огонь.',
    )
  }
  const intro = save.visits++ ? 'Снова ты, ' + save.name + '. Решение принял?' : 'Грейся, ' + save.name + '.'
  return say(
    intro +
      ' С тех пор как на болотах ударил большой выброс, на Кордоне не узнать троп. Вчера на том берегу пропал отряд. Сегодня на рассвете Ива поймала обрывок передачи. Она у вышки, за мостом. Мне нельзя бросать костёр, а по общей частоте я её не слышу. Сможешь принести запись?',
    { id: 'story', text: 'Что случилось с отрядом?' },
    fire,
    accept,
  )
}

import type { NpcId, Save, Stage } from '@moc/shared'

export type Answer = 'story' | 'accept' | 'listen' | 'deliver'
export type Conversation = {
  npc: NpcId
  line: string
  replies: { id: Answer; text: string }[]
}

export const tasks: Record<Stage, { text: string; npc?: NpcId }> = {
  arrival: { text: 'Поговорить с Маяком у костра', npc: 'guide' },
  transmitter: { text: 'Найти Иву у вышки за мостом', npc: 'operator' },
  return: { text: 'Передать запись Маяку', npc: 'guide' },
  complete: { text: 'Отряд вышел на связь' },
}

const accept = { id: 'accept', text: 'Схожу к вышке. Жди здесь.' } as const
const listen = { id: 'listen', text: 'Включай запись.' } as const

// Only responses offered in the last conversation are accepted by the server.
export function converse(save: Save, npc: NpcId, answer?: Answer): Conversation {
  const say = (line: string, ...replies: Conversation['replies']) => ({ npc, line, replies })
  if (npc === 'operator') {
    if (save.stage === 'arrival') return say('Тише, я ловлю сигнал. Поговори с Маяком у костра на том берегу. Он знает, кого мы ищем.')
    if (save.stage === 'complete') return say('Слышишь? Три коротких. Теперь они знают, что мы их ждём.')
    if (save.stage === 'return') return say('Копия уже в твоём КПК. Маяк ждёт на западном берегу.', listen)
    if (answer === 'listen') {
      save.stage = 'return'
      return say('«…Маяк, это Первый. Увидели твой огонь. Выходим к старой пристани. Не гаси его…» Запись у тебя в КПК. Отнеси её Маяку.')
    }
    return say('Я уж думала, кабель опять залило. А потом в шуме услышала его голос. Послушай сам.', listen)
  }
  if (save.stage === 'complete') return say('Ребята выбрались, ' + save.name + '. Помнишь, как мы ждали их у огня? Теперь здесь всегда найдётся место для тебя.')
  if (save.stage === 'return') {
    if (answer === 'deliver') {
      save.stage = 'complete'
      return say('Первый… Живой! Значит, они видят нас с пристани. Подкину дров. Спасибо, ' + save.name + '. Твой позывной я запомнил.')
    }
    return say('Ну что, Ива поймала их частоту?', { id: 'deliver', text: 'Вот запись. Они видят огонь.' })
  }
  if (save.stage === 'transmitter') return say('За мостом сверни налево, на север. Ива дежурит у подножия вышки.')
  if (answer === 'story') return say('Мы оставили им свет на берегу. Всю ночь в рации трещало, будто кто-то ломал лёд. На рассвете Ива услышала голос.', accept)
  if (answer === 'accept') {
    save.stage = 'transmitter'
    return say('Иди по дороге на восток. За мостом сверни на север. Забери у Ивы запись и принеси сюда. Я пока поддержу огонь.')
  }
  const intro = save.visits++ ? 'Снова ты, ' + save.name + '. Решение принял?' : 'Грейся, ' + save.name + '.'
  return say(intro + ' Вчера на том берегу пропал отряд. Ива у радиовышки что-то поймала в эфире. Мне нельзя бросать костёр.',
    { id: 'story', text: 'Что случилось с отрядом?' }, accept)
}

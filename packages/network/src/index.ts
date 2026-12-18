import { z } from 'zod'
import type { Conversation } from '@moc/dialogues'
import type { Actor, ChatLine, Point, Profile, Stage } from '@moc/shared'

const axis = z.int().min(-1).max(1)
export const input = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('steer'), x: axis, y: axis }),
  z.strictObject({ type: z.literal('walk'), x: z.number().min(0).max(1536), y: z.number().min(0).max(1024) }),
  z.strictObject({ type: z.literal('talk'), npc: z.enum(['guide', 'operator']), answer: z.enum(['story','accept','listen','deliver']).optional() }),
  z.strictObject({ type: z.literal('say'), text: z.string().trim().min(1).max(160).regex(/^[^\p{Cc}\p{Cf}]+$/u) }),
])
export type Input = z.infer<typeof input>

const credentials = {
  name: z.string().trim().regex(/^[a-zA-Zа-яА-ЯёЁ0-9_-]{3,18}$/u),
  password: z.string().min(8).max(96),
}
export const authorization = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('login'), ...credentials }),
  z.strictObject({ mode: z.literal('register'), ...credentials, portrait: z.literal([0,1,2,5]) }),
  z.strictObject({ mode: z.literal('guest') }),
])
export type Authorization = z.infer<typeof authorization>
export type Session = { player: Profile | null; online: number; capacity: number }
export type Snapshot = { type: 'state'; actors: Actor[]; destination?: Point; stage: Stage }
export type Event =
  | { type: 'hello'; version: number; id: string }
  | Snapshot
  | { type: 'conversation'; dialogue: Conversation; stage: Stage }
  | { type: 'chat'; line: ChatLine }
  | { type: 'error'; message: string }

import type { Authorization, Session } from '@moc/network'
import type { Profile } from '@moc/shared'

async function request<T>(route: string, data?: object): Promise<T> {
  const response = await fetch(
    '/api/' + route,
    data && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    },
  )
  if (response.status === 204) return undefined as T
  if (response.status === 429) throw new Error('Слишком много попыток. Подожди минуту.')
  const body = await response.json()
  if (!response.ok) throw new Error(body.message || 'Ошибка соединения')
  return body
}

export const session = () => request<Session>('session')
export const authorize = (data: Authorization) => request<Profile>('auth', data)
export const logout = () => request<void>('logout', {})
export const message = (error: unknown) =>
  error instanceof Error && !(error instanceof TypeError) && !(error instanceof SyntaxError)
    ? error.message
    : 'Нет связи с сервером. Проверь подключение.'

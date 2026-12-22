import { useEffect, useRef, useState, type FormEvent } from 'react'
import { portraits, type Profile } from '@moc/shared'
import type { Authorization, Session } from '@moc/network'
import * as api from './api.ts'
import { click } from './audio.ts'
import { Help, Dialog, Options, Portrait, type OptionsProps } from './common.tsx'

const items = {
  continue: 'Продолжить',
  register: 'Новая игра',
  login: 'Загрузить игру',
  network: 'Сетевая игра',
  settings: 'Опции',
  help: 'Управление',
  credits: 'Титры',
  logout: 'Выйти из профиля',
}
type MenuKey = keyof typeof items
const names = ['В респираторе', 'В рыжей шапке', 'В синем капюшоне', 'В жёлтом капюшоне']

function Account({
  login,
  submit,
  busy,
}: {
  login: boolean
  submit: (data: Authorization) => void
  busy: boolean
}) {
  const [backup, setBackup] = useState<File>()
  const [portrait, choose] = useState<(typeof portraits)[number]>(0)
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const fields = { name: String(form.get('name')).trim(), password: String(form.get('password')) }
    if (login && backup) {
      if (backup.size > 262144) return
      submit({ mode: 'restore', ...fields, file: await backup.text() })
      return
    }
    submit(login ? { mode: 'login', ...fields } : { mode: 'register', portrait, ...fields })
  }
  return (
    <form className="account" onSubmit={send}>
      {login ? (
        <p>Введи данные персонажа. Продолжишь с места последней связи.</p>
      ) : (
        <fieldset>
          <legend>Портрет</legend>
          <div className="portraits">
            {portraits.map((i, n) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === portrait}
                aria-label={names[n]}
                onClick={() => choose(i)}
              >
                <Portrait index={i} />
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <label>
        Позывной
        <input
          name="name"
          required
          minLength={3}
          maxLength={18}
          autoComplete="username"
          placeholder="От 3 до 18 символов"
          pattern="[а-яА-ЯёЁa-zA-Z0-9_\-]{3,18}"
          title="Буквы, цифры, дефис или подчёркивание"
        />
      </label>
      <label>
        Пароль
        <input
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={96}
          autoComplete={login ? 'current-password' : 'new-password'}
          placeholder="От 8 символов"
        />
      </label>
      <button className="primary" disabled={busy}>
        {busy
          ? 'Соединение…'
          : backup
            ? 'Восстановить персонажа'
            : login
              ? 'Загрузить персонажа'
              : 'Войти в Зону'}
      </button>
      {login && (
        <label className="recovery">
          Восстановить из файла
          <input type="file" accept=".moc" onChange={(e) => setBackup(e.currentTarget.files?.[0])} />
          {backup && (
            <small>
              {backup.size > 262144
                ? 'Файл слишком большой.'
                : 'Введи свободный позывной и новый пароль. Это создаст отдельный профиль с твоим прогрессом.'}
            </small>
          )}
        </label>
      )}
    </form>
  )
}

export function Menu({
  settings,
  change,
  error,
  enter,
}: OptionsProps & {
  error: string
  enter: (p: Profile) => void
}) {
  const [session, sync] = useState<Session>()
  const [screen, show] = useState<MenuKey>()
  const [selected, select] = useState(0)
  const [message, notify] = useState(error)
  const [busy, setBusy] = useState(false)
  const nav = useRef<HTMLElement>(null)
  const player = session?.player
  const list: MenuKey[] = player
    ? ['continue', 'network', 'settings', 'help', 'credits', 'logout']
    : ['register', 'login', 'network', 'settings', 'help', 'credits']

  useEffect(() => {
    let mounted = true
    function update() {
      api
        .session()
        .then((s) => {
          if (mounted) sync(s)
        })
        .catch(() => {
          if (mounted) sync(undefined)
        })
    }
    update()
    const timer = setInterval(update, 5000)
    return () => {
      mounted = false
      clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (screen) return
    const handle = (event: KeyboardEvent) => {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return
      event.preventDefault()
      if (event.key === 'Enter' || event.key === ' ') {
        if (!event.repeat) nav.current?.querySelector<HTMLButtonElement>('.active')?.click()
        return
      }
      const next = (selected + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length
      nav.current?.querySelectorAll('button')[next]?.focus()
      click('hover')
      select(next)
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [screen, selected, list.length])

  async function connect(data: Authorization) {
    if (busy) return
    setBusy(true)
    notify('')
    try {
      enter(await api.authorize(data))
    } catch (e) {
      notify(api.message(e))
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    try {
      await api.logout()
      sync(await api.session())
      show(undefined)
      select(0)
    } catch (e) {
      notify(api.message(e))
    }
  }

  function open(key: MenuKey) {
    notify('')
    if (key === 'continue' && player) enter(player)
    else show(key)
  }
  const creating = screen === 'register' || screen === 'login'
  return (
    <main className={'menu' + (settings.weather ? ' animated' : '') + (creating ? ' creating' : '')}>
      <div className="cabin" aria-hidden />
      <div className="mist" aria-hidden />
      <svg aria-hidden className="filters" width="0" height="0">
        <defs>
          <filter id="lettering" x="-4%" y="-8%" width="108%" height="116%">
            <feTurbulence baseFrequency=".39" numOctaves="3" seed="23" />
            <feColorMatrix type="luminanceToAlpha" />
            <feComponentTransfer result="dust">
              <feFuncA type="linear" slope="2.7" intercept=".36" />
            </feComponentTransfer>
            <feComposite in="SourceGraphic" in2="dust" operator="in" />
          </filter>
          <filter id="wear" x="-4%" y="-8%" width="108%" height="116%">
            <feTurbulence baseFrequency=".41" numOctaves="3" seed="12" result="noise" />
            <feColorMatrix in="noise" type="luminanceToAlpha" result="grey" />
            <feComponentTransfer in="grey" result="dust">
              <feFuncA type="linear" slope="5.6" intercept="-.26" />
            </feComponentTransfer>
            <feComposite in="SourceGraphic" in2="dust" operator="in" />
          </filter>
        </defs>
      </svg>
      <section className="station">
        <h1 className="wordmark">
          <span>STALKER</span>
          <small>MEMORY OF CHERNOBYL</small>
        </h1>
        <nav className="glass" ref={nav} aria-label="Главное меню">
          {list.map((key, i) => (
            <button
              key={key}
              className={selected === i ? 'active' : ''}
              onFocus={() => select(i)}
              onPointerEnter={() => {
                if (selected !== i) click('hover')
                select(i)
              }}
              onClick={() => open(key)}
            >
              <span>{items[key]}</span>
            </button>
          ))}
          {player && <small className="signed">{player.name}</small>}
        </nav>
      </section>
      <small className="version">ver. 0.2.0</small>
      {message && !screen && (
        <div role="alert" className="notice">
          {message}
        </div>
      )}
      {screen && (
        <Dialog
          title={items[screen]}
          close={() => {
            show(undefined)
            notify('')
          }}
          className={creating ? 'profile' : ''}
        >
          {creating && <Account login={screen === 'login'} busy={busy} submit={connect} />}
          {screen === 'network' && (
            <div className="network">
              <h3>Переправа</h3>
              <p>
                {session
                  ? 'Сервер в сети · Игроков ' + session.online + ' / ' + session.capacity
                  : 'Нет связи с сервером'}
              </p>
              <p>
                {player
                  ? 'Твой позывной — ' + player.name
                  : 'Быстрый вход без пароля. Сервер временный. Перед выходом открой меню игры и скачай персонажа.'}
              </p>
              <button
                className="primary"
                disabled={busy || !session || session.online >= session.capacity}
                onClick={() => (player ? enter(player) : connect({ mode: 'guest' }))}
              >
                {player ? 'Подключиться' : 'Войти как гость'}
              </button>
            </div>
          )}
          {screen === 'settings' && <Options value={settings} change={change} />}
          {screen === 'help' && <Help />}
          {screen === 'credits' && (
            <article className="credits">
              <h3>STALKER · Memory of Chernobyl</h3>
              <p>
                Идея и руководство проектом — roxas458.
                <br />
                Программирование и сценарий — с помощью Codex.
                <br />
                Иллюстрации — OpenAI ImageGen.
              </p>
              <p>
                Независимый фанатский проект. Разработчики оригинальной серии не участвуют в создании игры.
              </p>
              <p>
                Шрифты Anton, Oswald и IBM Plex · SIL OFL
                <br />
                Пиктограммы Lucide · ISC
              </p>
            </article>
          )}
          {screen === 'logout' && (
            <>
              <p>
                Выйти из профиля «{player?.name}»? Для повторного входа понадобится пароль. Доступ к гостевому
                персонажу после выхода потеряется.
              </p>
              <a className="secondary save-file" href="/api/backup" download>
                Скачать персонажа
              </a>
              <button className="primary" onClick={signOut}>
                Выйти из профиля
              </button>
            </>
          )}
          {message && <p role="alert">{message}</p>}
        </Dialog>
      )}
    </main>
  )
}

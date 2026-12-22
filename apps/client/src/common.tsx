import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { volume } from './audio.ts'

export function Portrait({ index }: { index: number }) {
  return (
    <span
      aria-hidden
      className="portrait"
      style={{ backgroundPosition: (index % 3) * 50 + '% ' + Math.floor(index / 3) * 100 + '%' }}
    />
  )
}

export function Dialog({
  title,
  close,
  children,
  className = '',
}: {
  title: string
  close: () => void
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={'metal ' + className}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon" type="button" aria-label="Закрыть" onClick={close}>
          <X size={21} />
        </button>
      </header>
      {children}
    </dialog>
  )
}

export type Settings = { sound: number; light: number; weather: boolean }
export const defaults = { sound: 0.35, light: 1, weather: true }
export function preferences(): Settings {
  try {
    const prefs = JSON.parse(localStorage.getItem('moc-settings') || '{}')
    if (
      prefs?.sound >= 0 &&
      prefs.sound <= 1 &&
      prefs.light >= 0.7 &&
      prefs.light <= 1.4 &&
      typeof prefs.weather === 'boolean'
    )
      return prefs
  } catch {
    /* Storage might be disabled in a private window. */
  }
  return defaults
}
export function applySettings(value: Settings) {
  volume(value.sound)
  document.documentElement.style.setProperty('--brightness', String(value.light))
  try {
    localStorage.setItem('moc-settings', JSON.stringify(value))
  } catch {
    /* optional */
  }
}

export function Options({ value, change }: { value: Settings; change: (next: Settings) => void }) {
  return (
    <div className="controls">
      <label>
        Громкость <span>{Math.round(value.sound * 100)}%</span>
        <input
          type="range"
          min="0"
          max="1"
          step=".05"
          value={value.sound}
          onChange={(e) => change({ ...value, sound: e.target.valueAsNumber })}
        />
      </label>
      <label>
        Яркость <span>{Math.round(value.light * 100)}%</span>
        <input
          type="range"
          min=".7"
          max="1.4"
          step=".05"
          value={value.light}
          onChange={(e) => change({ ...value, light: e.target.valueAsNumber })}
        />
      </label>
      <label>
        Атмосферные эффекты
        <input
          type="checkbox"
          checked={value.weather}
          onChange={(e) => change({ ...value, weather: e.target.checked })}
        />
      </label>
      <button className="secondary" onClick={() => change(defaults)}>
        По умолчанию
      </button>
    </div>
  )
}

export type OptionsProps = { settings: Settings; change: (next: Settings) => void }
export function Help() {
  return (
    <div className="help">
      <p>
        Нажми на землю, чтобы проложить путь. Коснись маркера, чтобы открыть профиль. Перетащи карту для
        обзора. Масштаб меняется колесом или двумя пальцами. Радар открывает карту, коробка патронов —
        инвентарь.
      </p>
      <dl>
        {[
          ['WASD / ↑↓←→', 'Передвижение'],
          ['E', 'Разговор'],
          ['Прицел справа', 'К персонажу'],
          ['Две фигуры справа', 'Цвета группировок'],
          ['I', 'Инвентарь'],
          ['F1–F4', 'Быстрые слоты'],
          ['M', 'Карта'],
          ['J', 'Дневник КПК'],
          ['Enter', 'Чат локации'],
          ['Esc', 'Меню / Назад'],
        ].map(([key, title]) => (
          <div key={key}>
            <dt>{title}</dt>
            <dd>{key}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function Overlay({
  label,
  close,
  className,
  children,
}: {
  label: string
  close: () => void
  className: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    node.focus({ preventScroll: true })
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={'overlay ' + className}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      {children}
    </dialog>
  )
}

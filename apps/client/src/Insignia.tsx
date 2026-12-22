import { Radiation, Sunrise, Atom, Feather } from 'lucide-react'
import { factions } from '@moc/characters'
import type { Faction } from '@moc/shared'
export function Insignia({ side }: { side: Faction }) {
  const Icon = { loner: Radiation, science: Atom, freedom: Feather, sky: Sunrise }[side]
  return (
    <span aria-hidden className="insignia" style={{ color: factions[side].color }}>
      <Icon strokeWidth={2.2} fill={side === 'loner' ? 'currentColor' : 'none'} />
    </span>
  )
}

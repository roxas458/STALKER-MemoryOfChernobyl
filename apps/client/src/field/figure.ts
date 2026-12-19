import { Rectangle, Texture, type Sprite } from 'pixi.js'

// Feet alignment is measured individually. The two sheets have different gutters.
function poses(sheet: Texture, xs: number[], rows: number[], feet: number[][], width: number) {
  return rows.map((top, y) =>
    xs.map((center, x) => {
      const bottom = feet[y]![x]!
      return new Texture({
        source: sheet.source,
        frame: new Rectangle(center - width / 2, top, width, bottom - top + 2),
      })
    }),
  )
}

export function figures(field: Texture, walk: Texture) {
  const base = poses(
    field,
    [171, 475, 782, 1088],
    [6, 322, 621, 933],
    [
      [301, 314, 307, 314],
      [609, 605, 606, 606],
      [922, 922, 912, 926],
      [1249, 1249, 1249, 1250],
    ],
    234,
  )
  const travelers = poses(
    walk,
    [152, 401, 655, 897, 1149, 1400],
    [6, 346, 682],
    [
      [331, 336, 320, 330, 331, 335],
      [666, 676, 658, 672, 670, 674],
      [1009, 1013, 1004, 1009, 1009, 1014],
    ],
    238,
  )
  function draw(sprite: Sprite, portrait: number, angle: number, phase: number) {
    const side = Math.abs(Math.cos(angle)) > 0.65
    const facing = side ? 1 : Math.sin(angle) < 0 ? 2 : 0
    const stride = phase % 2 === 1
    const flipped = side ? Math.cos(angle) < 0 : phase === 3
    let texture: Texture
    if (portrait === 3 || portrait === 4) {
      texture = base[3]![portrait - 3]!
    } else if (portrait === 0) {
      texture = base[facing]![phase === 3 && !side ? 1 : phase]!
    } else {
      const row = travelers[portrait === 5 ? 2 : portrait - 1]!
      texture = row[side ? (stride ? 2 : 3) : facing * 2 + Number(stride)]!
    }
    const scale = (facing === 1 && stride ? 41 : 43) / texture.height
    sprite.texture = texture
    sprite.anchor.set(0.5, 0.975)
    sprite.scale.set(flipped ? -scale : scale, scale)
  }
  return {
    draw,
    dispose: () => {
      for (const pose of [...base, ...travelers].flat()) pose.destroy(false)
    },
  }
}

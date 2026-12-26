// IDs are save data. Display order and names can change independently.
export const slots = ['team', 'mask', 'finish'] as const
export type Slot = (typeof slots)[number]
export type Style = Record<Slot, string>
export type Finish = { id: string; name: string; level: number; primary: string; accent: string }
export const styles: Record<Slot, Finish[]> = {
  team: [
    { id: 'raptors', name: 'Riptide', level: 1, primary: '#1268bc', accent: '#00e3df' },
    { id: 'volt', name: 'Voltage', level: 2, primary: '#32485b', accent: '#ccff16' },
    { id: 'sunset', name: 'Sunset', level: 4, primary: '#bd346b', accent: '#ffb048' },
    { id: 'ice', name: 'Glacier', level: 6, primary: '#b6d3e8', accent: '#419cff' },
    { id: 'royal', name: 'Royal', level: 9, primary: '#442496', accent: '#ffcc53' },
    { id: 'gold', name: 'Champion', level: 12, primary: '#c38321', accent: '#fff1ad' },
  ],
  mask: [
    { id: 'classic', name: 'Classic', level: 1, primary: '#242d39', accent: '#ffae45' },
    { id: 'ridge', name: 'Ridgeline', level: 3, primary: '#e8f3fc', accent: '#49dafa' },
    { id: 'ember', name: 'Inferno', level: 5, primary: '#c33125', accent: '#ffb52d' },
    { id: 'stealth', name: 'Phantom', level: 7, primary: '#242130', accent: '#bd77fa' },
    { id: 'crown', name: 'Crown', level: 10, primary: '#eeb853', accent: '#58ffd3' },
  ],
  finish: [
    { id: 'ocean', name: 'Original', level: 1, primary: '#147fae', accent: '#293641' },
    { id: 'arctic', name: 'Polar', level: 2, primary: '#e4f3ff', accent: '#599acc' },
    { id: 'copper', name: 'Copper', level: 4, primary: '#f37935', accent: '#563729' },
    { id: 'toxic', name: 'Venom', level: 6, primary: '#a1f72c', accent: '#214741' },
    { id: 'orchid', name: 'Orchid', level: 8, primary: '#ad55eb', accent: '#4a2861' },
    { id: 'alloy', name: 'Gold rush', level: 11, primary: '#ffc343', accent: '#58472b' },
  ],
}
export const levelSize = 500
export const careerLevel = (xp: number) => 1 + Math.floor(xp / levelSize)
export const item = (slot: Slot, id?: string) => styles[slot].find((v) => v.id === id) ?? styles[slot][0]
export function equipped(value: unknown, xp: number): Style {
  const input = value && typeof value === 'object' ? (value as Partial<Style>) : {}
  const select = (slot: Slot) => {
    const chosen = item(slot, input[slot])
    return (chosen.level <= careerLevel(xp) ? chosen : styles[slot][0]).id
  }
  return { team: select('team'), mask: select('mask'), finish: select('finish') }
}
export function unlocked(before: number, after: number) {
  return slots.flatMap((slot) =>
    styles[slot]
      .filter((v) => v.level > careerLevel(before) && v.level <= careerLevel(after))
      .map((v) => v.name),
  )
}

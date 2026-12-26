// Stock builds have no Vale asset imports or renderer.
import type { Object3D, Texture } from 'three'
import type { Arena } from '../arena/Arena'
import type { Player } from '../sim/player'
import type { Ball } from '../sim/paint'
import type { Match } from '../sim/match'

interface CharacterView {
  show(player: Player, hidden: boolean, seconds: number, alpha: number): boolean
  mount(): void
  project(obj: Object3D, game: Match, ball: Ball, lag: number, firstPerson: number): void
}
export async function prepareCharacter() {}
export function createCharacter(_arena: Arena, _probe: Texture, _game: Match): CharacterView | undefined {
  return undefined
}

type Preview = {
  show(style: import('../sim/styles').Style, slot: import('../sim/styles').Slot): void
  turn(delta: number): void
  dispose(): void
}
export function previewCharacter(
  _canvas: HTMLCanvasElement,
  _player: import('../sim/content').Athlete,
  _gear: import('../sim/content').Gear,
): Preview {
  throw new Error('Vale is disabled')
}

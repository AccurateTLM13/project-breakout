// Default game. Vite resolves this module to the frozen adapter only in Vale builds.
import type { Match } from '../sim/match'
export { launch, advance } from '../sim/paint'
export function sample(_game: Match) {}

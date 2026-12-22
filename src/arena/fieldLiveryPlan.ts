import type { Bunker, Kind } from '../sim/field'

// Pure planning for the field print atlas. No canvas, texture or Three import,
// so the unit suite can verify every layout without a renderer.
export const ATLAS = {
  width: 2048,
  height: 2048,
  columns: 4,
  rows: 16,
  cellWidth: 512,
  cellHeight: 128,
} as const

export type Finish = 'graphite' | 'hazard'

export interface LiveryCell {
  key: string
  name: string
  kind: Kind
  finish: Finish
  unit: string
  series: string
  primary: string
  detail: string
  column: number
  row: number
  u0: number
  v0: number
  u1: number
  v1: number
  wear: number
}

export interface LiveryPlan {
  id: number
  cells: LiveryCell[]
  byKey: Map<string, LiveryCell>
  signature: string
}

const LABEL: Record<Kind, string> = {
  can: 'CAN COVER',
  brick: 'BRICK COVER',
  tower: 'TOWER',
  dorito: 'DORITO',
  beam: 'RAIL',
  tube: 'CULVERT',
}

/** Mirrors the shell batching rule in stadium.ts; the print and vinyl must agree. */
export function isHazard(b: Bunker) {
  return b.kind === 'dorito' || (b.kind === 'tower' && b.x < 3) || (b.kind === 'can' && Math.abs(b.z) < 7)
}

function fnv(value: string) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619)
  return hash >>> 0
}

function words(b: Bunker) {
  const name = b.name.toUpperCase()
  if (name.length <= 10) return { primary: name, detail: LABEL[b.kind] }
  const [first, ...rest] = name.split(/\s+/)
  return { primary: first, detail: rest.join(' ') + ' · ' + LABEL[b.kind] }
}

export function planLivery(field: Bunker[], id = 0): LiveryPlan {
  // Sort by stable key so the atlas does not depend on layout array order.
  const sorted = [...field].sort((a, b) => a.key.localeCompare(b.key))
  if (sorted.length > ATLAS.columns * ATLAS.rows)
    throw Error(`Field needs ${sorted.length} livery cells; atlas holds ${ATLAS.columns * ATLAS.rows}`)
  const cells = sorted.map((b, index): LiveryCell => {
    const column = index % ATLAS.columns
    const row = Math.floor(index / ATLAS.columns)
    const { primary, detail } = words(b)
    const u0 = (column * ATLAS.cellWidth) / ATLAS.width
    const v0 = 1 - ((row + 1) * ATLAS.cellHeight) / ATLAS.height
    return {
      key: b.key,
      name: b.name,
      kind: b.kind,
      finish: isHazard(b) ? 'hazard' : 'graphite',
      unit: String(index + 1).padStart(2, '0'),
      series: `PB/${String(id + 1).padStart(2, '0')}`,
      primary,
      detail,
      column,
      row,
      u0,
      v0,
      u1: u0 + ATLAS.cellWidth / ATLAS.width,
      v1: v0 + ATLAS.cellHeight / ATLAS.height,
      wear: fnv(b.key + ':' + b.kind + ':' + index),
    }
  })
  const byKey = new Map(cells.map(cell => [cell.key, cell]))
  const signature = fnv(cells.map(cell =>
    [cell.key, cell.name, cell.kind, cell.finish, cell.unit, cell.series].join('|')).join('~')).toString(16)
  return { id, cells, byKey, signature }
}

export interface PlatePlacement {
  face: 'x' | 'z'
  kind: Kind
  halfWidth: number
  halfHeight: number
  centerY: number
  bevel: number
  arc: number
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/** Physical print rectangle on the two field-facing sides. */
export function plateFor(b: Bunker): PlatePlacement {
  const bevel = b.kind === 'brick' || b.kind === 'tower' || b.kind === 'beam'
    ? Math.min(0.32, b.h * 0.245) : 0
  const broad = Math.max(b.w, b.d)
  const face: 'x' | 'z' = b.kind === 'can' ? 'z' : b.w >= b.d ? 'z' : 'x'
  const maxWidth = b.kind === 'can' || b.kind === 'dorito'
    ? Math.min(b.w, b.d) * 2
    : 2 * (broad - bevel) - 0.06
  let height = Math.min(0.62, b.h * 0.42, maxWidth / 4)
  let width = height * 4
  let centerY = b.h * 0.56
  let arc = 0

  if (b.kind === 'can') {
    const radius = (b.w + b.d) / 2
    height = Math.min(0.5, b.h * 0.28, radius * 0.8)
    width = height * 4
    arc = width / Math.max(0.35, radius)
    if (arc > 1.85) {
      arc = 1.85
      width = arc * radius
      height = width / 4
    }
    centerY = b.h * 0.54
  } else if (b.kind === 'dorito') {
    // The triangular end caps face the lane, so the plate reads on approach.
    centerY = .6
    height = Math.min(.3, b.h * .16)
    width = Math.min(height * 4, 1.28)
    height = width / 4
  } else if (b.kind === 'tube') {
    const radius = Math.min(b.w, b.d)
    centerY = b.h - radius
    width = Math.min(1.6, maxWidth, radius * 3)
  } else if (b.kind === 'beam') {
    // Long rails read from the side; keep the name large enough to survive.
    height = Math.min(0.42, b.h * 0.44, maxWidth / 4)
    width = height * 4
  }

  if (b.kind !== 'can') width = Math.min(width, maxWidth)
  height = width / 4
  // Keep the plate clear of the shoulder belt on box shells.
  if (b.kind !== 'can' && b.kind !== 'dorito') centerY = Math.min(centerY, b.h - bevel - .1 - height / 2)
  centerY = clamp(centerY, 0.12 + height / 2, b.h - 0.09 - height / 2)
  return { face, kind: b.kind, halfWidth: width / 2, halfHeight: height / 2, centerY, bevel, arc }
}

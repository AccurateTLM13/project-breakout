import type { Object3D } from 'three'
import { baseGear, COBALT, MARKERS, VANGUARD, WNG } from '../../src/sim/content'
import { makeLayout } from '../../src/sim/field'

// This manifest must be readable in Node without WebGL. Load the actual factories
// in the browser only when a selected asset needs to be rendered.
export interface Asset {
  id: string
  name: string
  group: string
  sources: string[]
  front: number // azimuth of the primary face in radians
  create: () => Promise<Object3D>
}

const markers: Asset[] = MARKERS.map(({ name }, marker) => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  name, group: 'markers', front: Math.PI / 2,
  sources: ['src/arena/Marker.tsx', 'src/sim/content.ts', 'src/arena/sculpt.ts', 'src/arena/markerStudio.ts',
    ...(marker === COBALT ? ['src/arena/Cobalt.ts'] : ['src/arena/competitionMarker.ts', 'src/arena/markerDesigns.ts',
      'src/arena/markerLivery.ts', 'src/arena/Mantis.ts']),
    ...(marker === WNG ? ['src/arena/WngSpeed5.ts', 'src/arena/wngHardware.ts'] : []),
    ...(marker === VANGUARD ? ['src/arena/importedMarker.ts', 'src/arena/imported/vanguard-s1.ts'] : [])],
  async create() {
    const visuals = await import('../../src/arena/Marker')
    if (marker === VANGUARD) await (await import('../../src/arena/markerAssets')).prepareVanguard()
    return visuals.marker({ ...baseGear(), marker }, false)
  },
}))

const fields = [makeLayout(0).bunkers, makeLayout(1).bunkers]
const bunkers: Asset[] = [...new Set(fields.flat().map(b => b.kind))].map(kind => ({
  id: 'bunker-' + kind, name: kind[0].toUpperCase() + kind.slice(1), group: 'bunkers',
  front: kind === 'beam' ? -Math.PI / 2 : 0,
  sources: ['src/arena/bunkers.ts', 'src/arena/bunkerShell.ts', 'src/arena/fieldLivery.ts', 'src/arena/fieldLiveryPlan.ts',
    'src/arena/surfaces.ts', 'src/arena/sculpt.ts', 'src/sim/field.ts'],
  async create() {
    const { bunkerModel } = await import('../../src/arena/bunkers')
    const id = fields.findIndex(field => field.some(b => b.kind === kind))
    const field = fields[id]
    const item = field.find(b => b.kind === kind)!
    const model = bunkerModel(item, field, id)
    // The studio centres the asset; the field already carries world positions.
    for (const child of model.children) child.position.set(-item.x, 0, -item.z)
    return model
  },
}))

const players: Asset[] = ['helmet', 'jersey'].map(id => ({
  id, name: id === 'helmet' ? 'Mask' : 'Jersey', group: 'players', front: Math.PI,
  sources: ['src/arena/Runner.ts'],
  async create() {
    const player = await import('../../src/arena/Runner')
    return id === 'helmet' ? player.helmet('#cefa22', true) : player.jersey('#cefa22')
  },
}))

export const catalog: Asset[] = [...markers, ...players, ...bunkers]

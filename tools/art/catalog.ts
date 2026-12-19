import type { Object3D } from 'three'
import { baseGear, COBALT, MANTIS, VANGUARD, MARKERS } from '../../src/sim/content'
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
    ...(marker === COBALT ? ['src/arena/Cobalt.ts']
      : marker === MANTIS ? ['src/arena/Mantis.ts', 'src/arena/markerLivery.ts']
      : marker === VANGUARD ? ['src/arena/importedMarker.ts', 'src/arena/imported/vanguard-s1.ts', 'src/arena/markerLivery.ts']
      : ['src/arena/competitionMarker.ts', 'src/arena/markerLivery.ts'])],
  async create() {
    const visuals = await import('../../src/arena/Marker')
    return visuals.marker({ ...baseGear(), marker }, false)
  },
}))

const field = makeLayout(0).bunkers
const bunkers: Asset[] = [...new Set(field.map(b => b.kind))].map(kind => ({
  id: 'bunker-' + kind, name: kind[0].toUpperCase() + kind.slice(1), group: 'bunkers',
  front: kind === 'beam' ? -Math.PI / 2 : 0,
  sources: ['src/arena/stadium.ts', 'src/sim/field.ts'],
  async create() {
    const { Mesh } = await import('three')
    const { buildBags } = await import('../../src/arena/stadium')
    const item = field.find(b => b.kind === kind)!
    // The first batch is the actual field mesh. Omit the ground contact shadow.
    const [surface] = buildBags([item], 0)
    return new Mesh(surface.geometry.clone().translate(-item.x, 0, -item.z), surface.material)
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

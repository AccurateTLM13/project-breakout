import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { designs, type Design } from '../../src/arena/markerDesigns'

// Reads the shipped marker family as evidence rather than trusting prose.
// Every number below is derived from the authored elevations and recipe source.
const source = ['competitionMarker', 'Mantis'].map(name => readFileSync('src/arena/' + name + '.ts', 'utf8')).join('\n')
const count = (pattern: RegExp) => (source.match(pattern) ?? []).length

const hash = (value: string) => {
  let h = 2166136261
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619)
  return (h >>> 0).toString(16).padStart(8, '0')
}

const round = (value: number, places = 1) => Number(value.toFixed(places))

function silhouette(name: string, design: Design) {
  const shape = design.shell
  const tops = shape.map(([, , top]) => top)
  const bottoms = shape.map(([, bottom]) => bottom)
  const widths = shape.map(([, , , width]) => width)
  let turns = 0
  let previous = 0
  for (let i = 1; i < shape.length; i++) {
    const [x0, , top0] = shape[i - 1]
    const [x1, , top1] = shape[i]
    const slope = (top1 - top0) / Math.max(0.001, x1 - x0)
    const direction = Math.sign(slope)
    if (previous && direction && direction !== previous) turns++
    if (direction) previous = direction
  }
  const reliefPoints = design.relief.reduce((sum, path) => sum + path.length / 2, 0)
  return {
    name,
    stations: shape.length,
    span: round(shape[shape.length - 1][0] - shape[0][0]),
    tip: design.tip,
    tipToSpan: round(design.tip / (shape[shape.length - 1][0] - shape[0][0]), 2),
    topRange: round(Math.max(...tops) - Math.min(...tops)),
    heightRange: round(Math.max(...tops) - Math.min(...bottoms)),
    widthRange: [round(Math.min(...widths)), round(Math.max(...widths))],
    shoulderTurns: turns,
    reliefPaths: design.relief.length,
    reliefPoints: round(reliefPoints, 0),
    longestReliefPoints: round(Math.max(...design.relief.map((path) => path.length / 2)), 0),
    loader: design.loader,
    finish: design.metal,
    signature: hash(JSON.stringify(design.shell)),
  }
}

const rows = Object.entries(designs).map(([name, design]) => silhouette(name, design))
const unique = (values: unknown[]) => new Set(values.map((value) => JSON.stringify(value))).size

const report = {
  evidence: 'Current markerDesigns.ts elevations and their competitionMarker.ts and Mantis.ts recipes',
  measured: new Date().toISOString().slice(0, 10),
  verdict: 'Each design supplies a silhouette, relief and a loader profile to the shared finish and print pipeline.',
  totals: {
    designs: rows.length,
    uniqueShells: unique(rows.map((row) => row.signature)),
    uniqueSpans: unique(rows.map((row) => row.span)),
    uniqueLoaders: unique(rows.map((row) => row.loader)),
    uniqueFinishes: unique(rows.map((row) => row.finish)),
    stationsPerDesign: [Math.min(...rows.map((row) => row.stations)), Math.max(...rows.map((row) => row.stations))],
    reliefPathsPerDesign: [Math.min(...rows.map((row) => row.reliefPaths)), Math.max(...rows.map((row) => row.reliefPaths))],
    profileStations: rows.reduce((sum, row) => sum + row.stations, 0),
    plateCalls: count(/\bplate\(/g),
    cordCalls: count(/\bcord\(/g),
    turnedCalls: count(/\bturned\(/g),
    studCalls: count(/\bstud\(/g),
    gridCalls: count(/\bgrid\(/g),
    loftCalls: count(/\bloft\(/g),
  },
  designs: rows,
  transfer: {
    invariant: 'Silhouette first, then relief, then finish, then identity, then batch cost.',
    candidate: 'arena field furniture (bunkers), untouched by the marker pass',
    acceptance:
      'unique authored identities, one shared print atlas, physically scaled lettering, separated finishes, batched draws and a renderer-side art check',
  },
}

mkdirSync('reports/art', { recursive: true })
writeFileSync('reports/art/marker-method.json', JSON.stringify(report, null, 2) + '\n')
console.log(`${rows.length} designs, ${report.totals.uniqueShells} unique shells, ${report.totals.uniqueLoaders} unique loaders`)
console.log('reports/art/marker-method.json')


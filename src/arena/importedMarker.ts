import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { COLORS, type Gear } from '../sim/content'
import { Builder, share } from './model'
import { loft, turned, type Profile } from './sculpt'
import { batch, hopperScale, markerFinishes, rigSpace, tank } from './markerStudio'
import { graphics, ink, type Identity } from './markerLivery'
import { buildLoader, loaderProfile } from './competitionMarker'

import packet from './imported/vanguard-s1'

const half = Math.PI / 2
const black = '#10141d', steel = '#8b9bac', graphite = '#343d50'

export interface BatchSlices {
  pos: [number, number]
  nrm: [number, number]
  uv: [number, number]
  col: [number, number]
  idx: [number, number]
}

export interface PackedBatch {
  vertexCount: number
  indexCount: number
  triangles: number
  accentStart: number
  min: [number, number, number]
  max: [number, number, number]
  slices: BatchSlices
}

export interface ImportedMarkerPacket {
  id: string
  name: string
  sourceBuild: string
  sourceRecipe: string
  geometryHash: string
  loader: { mount: number; rise: number; length: number; height: number; nose: number }
  attachTank: boolean
  tankScale: number
  liveryIcon: Identity
  metal: PackedBatch
  rubber: PackedBatch
  lod: PackedBatch
  payload: string
}

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

const payloadCache = new WeakMap<ImportedMarkerPacket, ArrayBuffer>()
function getPayload(packet: ImportedMarkerPacket): ArrayBuffer {
  let buf = payloadCache.get(packet)
  if (!buf) {
    buf = decodeBase64(packet.payload).buffer as ArrayBuffer
    payloadCache.set(packet, buf)
  }
  return buf
}

function srgbToLinear(u8: number): number {
  const s = u8 / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

/** Decode a quantized indexed batch into a non-indexed BufferGeometry in game rigSpace. */
function decodeBatch(packet: ImportedMarkerPacket, spec: PackedBatch, accentHex?: string): T.BufferGeometry {
  const buf = getPayload(packet)
  const { pos: [po, pl], nrm: [no, nl], uv: [uo, ul], col: [co, cl], idx: [io, il] } = spec.slices
  const posQ = new Uint16Array(buf, po, pl / 2)
  const nrmQ = new Int8Array(buf, no, nl)
  const uvQ = new Int16Array(buf, uo, ul / 2)
  const colQ = new Uint8Array(buf, co, cl)
  const idx = new Uint16Array(buf, io, il / 2)

  const n = idx.length
  const pos = new Float32Array(n * 3)
  const nrm = new Float32Array(n * 3)
  const uv = new Float32Array(n * 2)
  const col = new Float32Array(n * 3)

  const [loX, loY, loZ] = spec.min
  const sx = Math.max(spec.max[0] - loX, 1e-6) / 65535
  const sy = Math.max(spec.max[1] - loY, 1e-6) / 65535
  const sz = Math.max(spec.max[2] - loZ, 1e-6) / 65535
  const accent = accentHex ? new T.Color(accentHex) : null

  for (let i = 0; i < n; i++) {
    const v = idx[i]
    const v3 = v * 3, v2 = v * 2, i3 = i * 3, i2 = i * 2
    pos[i3] = loX + posQ[v3] * sx
    pos[i3 + 1] = loY + posQ[v3 + 1] * sy
    pos[i3 + 2] = loZ + posQ[v3 + 2] * sz

    let nx = nrmQ[v3] / 127, ny = nrmQ[v3 + 1] / 127, nz = nrmQ[v3 + 2] / 127
    const len = Math.hypot(nx, ny, nz) || 1
    nrm[i3] = nx / len
    nrm[i3 + 1] = ny / len
    nrm[i3 + 2] = nz / len

    uv[i2] = uvQ[v2] / 1024
    uv[i2 + 1] = uvQ[v2 + 1] / 1024

    if (accent && v >= spec.accentStart) {
      col[i3] = accent.r
      col[i3 + 1] = accent.g
      col[i3 + 2] = accent.b
    } else {
      col[i3] = srgbToLinear(colQ[v3])
      col[i3 + 1] = srgbToLinear(colQ[v3 + 1])
      col[i3 + 2] = srgbToLinear(colQ[v3 + 2])
    }
  }

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nrm, 3))
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  g.setAttribute('color', new T.BufferAttribute(col, 3))
  return g
}

interface BuiltTemplate {
  group: T.Group
  profile: Profile[]
}

const templates = new Map<string, BuiltTemplate>()

function buildTemplate(packet: ImportedMarkerPacket, accent: string): BuiltTemplate {
  const group = new T.Group()
  const { anodized, rubber, smoke } = markerFinishes()

  const metalParts: T.BufferGeometry[] = [decodeBatch(packet, packet.metal, accent)]
  const rubberParts: T.BufferGeometry[] = [decodeBatch(packet, packet.rubber)]

  if (packet.attachTank) {
    const tankMetal = new Builder()
    const tankWrap = new Builder()
    tank(tankMetal, tankWrap, accent, steel)
    metalParts.push(rigSpace(tankMetal.geometry()))
    const wrap = tankWrap.geometry().translate(18, 0, 0).scale(packet.tankScale, 1, 1).translate(-18, 0, 0)
    rubberParts.push(rigSpace(wrap))
  }

  const metalGeo = metalParts.length > 1 ? mergeGeometries(metalParts, false) : metalParts[0]
  const rubberGeo = rubberParts.length > 1 ? mergeGeometries(rubberParts, false) : rubberParts[0]

  const metalMesh = new T.Mesh(share(metalGeo), share(anodized))
  metalMesh.name = 'Anodized ' + packet.id
  group.add(metalMesh)

  const rubberMesh = new T.Mesh(share(rubberGeo), share(rubber))
  rubberMesh.name = 'Rubber and neoprene'
  group.add(rubberMesh)

  const gloss = new Builder()
  const profile = buildLoader(gloss, packet.loader.nose, accent, packet.liveryIcon)
  batch(group, 'Smoke', gloss.geometry(), smoke)

  return { group, profile }
}

/** Build a synchronous, checkMarkers-compliant hero marker from a lab-published packet. */
export function importedMarker(gear: Gear): T.Group {
  const accent = COLORS[gear.color]
  const size = hopperScale(gear.hopper)
  const key = packet.id + '|' + accent
  let template = templates.get(key)
  if (!template) {
    template = buildTemplate(packet, accent)
    templates.set(key, template)
  }
  const model = template.group.clone()
  model.name = packet.name
  const { mount, rise, length, height } = packet.loader
  const top = model.getObjectByName('Smoke')!
  top.scale.set(size, height * size, length * size)
  top.position.set(0, rise * 0.0016, (119 - mount) * 0.0016)
  const decals = graphics(template.profile, size, mount, rise, length, height, packet.tankScale, packet.liveryIcon)
  batch(model, 'livery', decals, ink(packet.liveryIcon, packet.name, accent))
  return model
}

/** Build a <= 500-tri single-batch distant field proxy matching hero bounds for all loader sizes. */
export function importedDistant(gear: Gear): T.BufferGeometry {
  const size = hopperScale(gear.hopper)
  const { mount, rise, length, height, nose } = packet.loader
  const profile = loaderProfile(nose)
  const top = loft([0, 3, 7, 9, 12, 15, 17].map(i => profile[i]), 0.8, 8)
  const dynamic = new Builder()
  dynamic.add(top.translate(-119, 0, 0).scale(size * length, size * height, size), graphite, mount, rise, 0)
  if (packet.attachTank) {
    dynamic.add(
      turned([[-190, 0], [-170, 47], [-145, 56], [-38, 56], [-10, 45], [0, 15], [0, 0]], 8)
        .scale(1, packet.tankScale, 1),
      black, -18, -169, 0, 0, 0, -half,
    )
  }
  const lodStatic = decodeBatch(packet, packet.lod)
  const lodDynamic = rigSpace(dynamic.geometry())
  return mergeGeometries([lodStatic, lodDynamic], false)
}

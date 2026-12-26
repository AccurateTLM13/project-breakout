// Reproducible asset packer for Vale 6F.
// Reads untouched source assets (Vale.glb, close.bin, distance.bin, kinematics.json)
// and emits compact, gzipped, content-hashed-friendly payloads:
//   - kinematics.gz : lossless Float32 (3-component unit quats, w reconstructed) + metadata
//   - distance.gz   : quantized delta+byte-shuffled SoA far-LOD skinned mesh (5,251 tris)
//   - vale.gz       : 21,278-tri Body (close topology), quantized delta+shuffle,
//                     dead Loader/animations/overwritten textures removed,
//                     seamless WebP weave tiles + KHR-equivalent repeat metadata.
//
// Usage: node tools/optimize-vale.mjs --src <dir-with-originals> --out <dir>
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import cp from 'node:child_process'
import zlib from 'node:zlib'

function parseArgs(argv) {
  let src = 'src/vale6f', out = 'src/vale6f'
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--src') src = argv[++i]
    else if (argv[i] === '--out') out = argv[++i]
    else throw new Error('Unknown arg: ' + argv[i])
  }
  return { src, out }
}

const { src, out } = parseArgs(process.argv)
fs.mkdirSync(out, { recursive: true })
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const pad4 = n => (4 - (n & 3)) & 3

function shuffle(buf, stride) {
  const n = buf.length / stride
  const dst = Buffer.alloc(buf.length)
  for (let i = 0; i < n; i++)
    for (let b = 0; b < stride; b++) dst[b * n + i] = buf[i * stride + b]
  return dst
}
function deltaU16(arr) {
  const dst = new Uint16Array(arr.length)
  let prev = 0
  for (let i = 0; i < arr.length; i++) { dst[i] = (arr[i] - prev) & 0xffff; prev = arr[i] }
  return Buffer.from(dst.buffer)
}
function deltaI16(arr) {
  const dst = new Int16Array(arr.length)
  let prev = 0
  for (let i = 0; i < arr.length; i++) { const d = arr[i] - prev; dst[i] = (d << 1) ^ (d >> 31); prev = arr[i] }
  return Buffer.from(dst.buffer)
}
function packJsonAndBin(metaObj, binBuf) {
  const meta = Buffer.from(JSON.stringify(metaObj), 'utf8')
  const hLen = 4 + meta.length + pad4(meta.length)
  const raw = Buffer.alloc(hLen + binBuf.length)
  raw.writeUInt32LE(meta.length, 0)
  meta.copy(raw, 4)
  binBuf.copy(raw, hLen)
  return raw
}

// ---------------------------------------------------------------------------
// 1. kinematics.vpk (lossless 4-component Float32 — exact bit parity with kinematics.json)
// ---------------------------------------------------------------------------
{
  const k = JSON.parse(fs.readFileSync(path.join(src, 'kinematics.json'), 'utf8'))
  const isRot = new Set(), isTime = new Set(), isPos = new Set()
  for (const clip of Object.values(k.clips)) for (const t of clip.tracks) {
    isTime.add(String(t.input))
    if (t.path === 'rotation') isRot.add(String(t.output))
    else if (t.path === 'translation') isPos.add(String(t.output))
    else throw new Error('Unexpected track path: ' + t.path)
  }
  const bind = new Float32Array(k.bind.length * 16)
  k.bind.forEach((m, i) => bind.set(m, i * 16))
  const rotVals = [], posVals = [], timeVals = []
  const dataMap = {}
  for (const [id, arr] of Object.entries(k.data)) {
    if (isRot.has(id)) {
      const start = rotVals.length
      for (let i = 0; i < arr.length; i++) rotVals.push(arr[i])
      dataMap[id] = [0, start, arr.length / 4]
    } else if (isPos.has(id)) {
      const start = posVals.length
      for (let i = 0; i < arr.length; i++) posVals.push(arr[i])
      dataMap[id] = [1, start, arr.length / 3]
    } else if (isTime.has(id)) {
      const start = timeVals.length
      for (let i = 0; i < arr.length; i++) timeVals.push(arr[i])
      dataMap[id] = [2, start, arr.length]
    } else {
      throw new Error('Unclassified kinematics data key: ' + id)
    }
  }
  const rotF = new Float32Array(rotVals)
  const posF = new Float32Array(posVals)
  const timeF = new Float32Array(timeVals)
  const meta = {
    nodes: k.nodes,
    joints: k.joints,
    clips: k.clips,
    dataMap,
    counts: { bind: bind.length, rot: rotF.length, pos: posF.length, time: timeF.length },
  }
  const bin = Buffer.concat([
    shuffle(Buffer.from(bind.buffer), 4),
    shuffle(Buffer.from(rotF.buffer), 4),
    shuffle(Buffer.from(posF.buffer), 4),
    shuffle(Buffer.from(timeF.buffer), 4),
  ])
  const gz = zlib.gzipSync(packJsonAndBin(meta, bin), { level: 9 })
  fs.writeFileSync(path.join(out, 'kinematics.vpk'), gz)
  console.log('kinematics.vpk:', gz.length, 'B (from', fs.statSync(path.join(src, 'kinematics.json')).size, 'B)')
}

// ---------------------------------------------------------------------------
// 2. distance.gz (5,251-tri far-LOD SkinnedMesh, quantized SoA delta+shuffle)
// ---------------------------------------------------------------------------
{
  const dBuf = fs.readFileSync(path.join(src, 'distance.bin'))
  const [dn, dk] = new Uint32Array(dBuf.buffer, dBuf.byteOffset, 2)
  const dv = dn / 19
  if (dv > 65535) throw new Error('distance verts overflow Uint16')
  const df = new Float32Array(dBuf.buffer, dBuf.byteOffset + 8, dn)
  const di = new Uint32Array(dBuf.buffer, dBuf.byteOffset + 8 + dn * 4, dk)
  const pMin = [Infinity, Infinity, Infinity], pMax = [-Infinity, -Infinity, -Infinity]
  const uMin = [Infinity, Infinity], uMax = [-Infinity, -Infinity]
  for (let i = 0; i < dv; i++) {
    for (let c = 0; c < 3; c++) { pMin[c] = Math.min(pMin[c], df[i * 19 + c]); pMax[c] = Math.max(pMax[c], df[i * 19 + c]) }
    for (let c = 0; c < 2; c++) { uMin[c] = Math.min(uMin[c], df[i * 19 + 9 + c]); uMax[c] = Math.max(uMax[c], df[i * 19 + 9 + c]) }
  }
  const pos = [new Uint16Array(dv), new Uint16Array(dv), new Uint16Array(dv)]
  const nrm = [new Int8Array(dv), new Int8Array(dv), new Int8Array(dv)]
  const col = [new Uint8Array(dv), new Uint8Array(dv), new Uint8Array(dv)]
  const uv = [new Uint16Array(dv), new Uint16Array(dv)]
  const jnt = [new Uint8Array(dv), new Uint8Array(dv), new Uint8Array(dv), new Uint8Array(dv)]
  const wgt = [new Uint8Array(dv), new Uint8Array(dv), new Uint8Array(dv), new Uint8Array(dv)]
  for (let i = 0; i < dv; i++) {
    for (let c = 0; c < 3; c++) {
      pos[c][i] = Math.round(clamp((df[i * 19 + c] - pMin[c]) / (pMax[c] - pMin[c] || 1), 0, 1) * 65535)
      nrm[c][i] = Math.round(clamp(df[i * 19 + 3 + c], -1, 1) * 127)
      col[c][i] = Math.round(clamp(df[i * 19 + 6 + c], 0, 1) * 255)
    }
    for (let c = 0; c < 2; c++) uv[c][i] = Math.round(clamp((df[i * 19 + 9 + c] - uMin[c]) / (uMax[c] - uMin[c] || 1), 0, 1) * 65535)
    for (let c = 0; c < 4; c++) {
      jnt[c][i] = Math.round(df[i * 19 + 11 + c])
      wgt[c][i] = Math.round(clamp(df[i * 19 + 15 + c], 0, 1) * 255)
    }
  }
  const idxU16 = new Uint16Array(dk)
  for (let i = 0; i < dk; i++) idxU16[i] = di[i]
  const meta = { verts: dv, idx: dk, pMin, pMax, uMin, uMax }
  const bin = Buffer.concat([
    ...pos.map(a => shuffle(deltaU16(a), 2)),
    ...nrm.map(a => Buffer.from(a.buffer)),
    ...col.map(a => Buffer.from(a.buffer)),
    ...uv.map(a => shuffle(deltaU16(a), 2)),
    ...jnt.map(a => Buffer.from(a.buffer)),
    ...wgt.map(a => Buffer.from(a.buffer)),
    shuffle(deltaU16(idxU16), 2),
  ])
  const gz = zlib.gzipSync(packJsonAndBin(meta, bin), { level: 9 })
  fs.writeFileSync(path.join(out, 'distance.vpk'), gz)
  console.log('distance.vpk:', gz.length, 'B (from', dBuf.length, 'B)')
}

// ---------------------------------------------------------------------------
// 3. vale.gz (21,278-tri Body from close.bin topology + 7 WebP textures + skeleton)
// ---------------------------------------------------------------------------
{
  const origGlb = fs.readFileSync(path.join(src, 'Vale.glb'))
  const jLen = origGlb.readUInt32LE(12)
  const gltf = JSON.parse(origGlb.toString('utf8', 20, 20 + jLen))
  const binStart = 20 + jLen + 8
  const binData = origGlb.subarray(binStart, binStart + origGlb.readUInt32LE(20 + jLen))

  function readAcc(idx) {
    const acc = gltf.accessors[idx], bv = gltf.bufferViews[acc.bufferView]
    const cc = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type]
    const byteOff = (bv.byteOffset || 0) + (acc.byteOffset || 0)
    const count = acc.count * cc
    const bps = acc.componentType === 5126 || acc.componentType === 5125 ? 4 : acc.componentType === 5123 ? 2 : 1
    const slice = binData.buffer.slice(binData.byteOffset + byteOff, binData.byteOffset + byteOff + count * bps)
    if (acc.componentType === 5126) return new Float32Array(slice)
    if (acc.componentType === 5125) return new Uint32Array(slice)
    if (acc.componentType === 5123) return new Uint16Array(slice)
    return new Uint8Array(slice)
  }

  const closeBuf = fs.readFileSync(path.join(src, 'close.bin'))
  const cu = new Uint32Array(closeBuf.buffer, closeBuf.byteOffset, closeBuf.byteLength / 4)
  let cur = 0
  const chunks = []
  let byteOffset = 0
  const push = buf => { const off = byteOffset; chunks.push(buf); byteOffset += buf.length; return { off, len: buf.length } }

  // Inverse bind matrices (lossless Float32)
  const skin = gltf.skins[0]
  const ibmArr = readAcc(skin.inverseBindMatrices)
  const ibmSpan = push(shuffle(Buffer.from(ibmArr.buffer), 4))

  // Compact Body's 14 primitives using close.bin topology
  // Quantization: pos scale=1000 (1mm), normal scale=63, uv scale=2047, weights scale=63 (renormalized at decode)
  const POS_SCALE = 1000, NRM_SCALE = 63, UV_SCALE = 2047, WGT_SCALE = 63
  const prims = []
  for (let pi = 0; pi < 14; pi++) {
    const n = cu[cur++]
    const ix = cu.subarray(cur, cur + n)
    cur += n
    const p = gltf.meshes[0].primitives[pi]
    const remap = new Map(), vs = [], nIx = new Uint16Array(n)
    for (let i = 0; i < n; i++) {
      let v = remap.get(ix[i])
      if (v === undefined) { v = vs.length; remap.set(ix[i], v); vs.push(ix[i]) }
      nIx[i] = v
    }
    const vc = vs.length
    if (vc > 65535) throw new Error('prim overflow Uint16: ' + pi)
    const ps = readAcc(p.attributes.POSITION)
    const nm = readAcc(p.attributes.NORMAL)
    const uv = p.attributes.TEXCOORD_0 !== undefined ? readAcc(p.attributes.TEXCOORD_0) : null
    const jn = readAcc(p.attributes.JOINTS_0)
    const wg = readAcc(p.attributes.WEIGHTS_0)
    const pA = [new Int16Array(vc), new Int16Array(vc), new Int16Array(vc)]
    const nA = [new Int8Array(vc), new Int8Array(vc), new Int8Array(vc)]
    const uA = uv ? [new Uint16Array(vc), new Uint16Array(vc)] : null
    const jA = [new Uint8Array(vc), new Uint8Array(vc), new Uint8Array(vc), new Uint8Array(vc)]
    const wA = [new Uint8Array(vc), new Uint8Array(vc), new Uint8Array(vc), new Uint8Array(vc)]
    for (let i = 0; i < vc; i++) {
      const ov = vs[i]
      for (let c = 0; c < 3; c++) {
        pA[c][i] = Math.round(clamp(ps[ov * 3 + c] * POS_SCALE, -32767, 32767))
        nA[c][i] = Math.round(clamp(nm[ov * 3 + c], -1, 1) * NRM_SCALE)
      }
      if (uA) {
        uA[0][i] = Math.round(clamp(uv[ov * 2], 0, 1) * UV_SCALE)
        uA[1][i] = Math.round(clamp(uv[ov * 2 + 1], 0, 1) * UV_SCALE)
      }
      for (let c = 0; c < 4; c++) {
        jA[c][i] = jn[ov * 4 + c]
        wA[c][i] = Math.round(clamp(wg[ov * 4 + c], 0, 1) * WGT_SCALE)
      }
    }
    const geoBuf = Buffer.concat([
      ...pA.map(a => shuffle(deltaI16(a), 2)),
      ...nA.map(a => Buffer.from(a.buffer)),
      ...(uA ? uA.map(a => shuffle(deltaU16(a), 2)) : []),
      ...jA.map(a => Buffer.from(a.buffer)),
      ...wA.map(a => Buffer.from(a.buffer)),
      shuffle(deltaU16(nIx), 2),
    ])
    const span = push(geoBuf)
    prims.push({ mat: p.material, vc, ic: n, hasUv: !!uA, off: span.off, len: span.len })
  }

  // Deduplicated seamless WebP textures (skip overwritten Transfer/Raglan base maps)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vale-pack-'))
  const imgDefs = [
    { srcIdx: 0, key: 'knitFine', args: ['-crop', '128x128+0+0', '+repage', '-quality', '82'] },
    { srcIdx: 4, key: 'knitCoarse', args: ['-crop', '64x64+0+0', '+repage', '-quality', '82'] },
    { srcIdx: 7, key: 'contactWeave', args: ['-crop', '128x128+0+0', '+repage', '-quality', '82'] },
    { srcIdx: 8, key: 'contactDye', args: ['-resize', '512x512', '-quality', '78'] },
    { srcIdx: 9, key: 'contactRough', args: ['-resize', '256x256', '-quality', '75'] },
    { srcIdx: 10, key: 'ripstopKnit', args: ['-crop', '128x128+0+0', '+repage', '-quality', '82'] },
    { srcIdx: 11, key: 'ripstopWeave', args: ['-crop', '512x1024+512+0', '+repage', '-resize', '256x512', '-quality', '75'] },
  ]
  const texSpans = {}
  let texTotal = 0
  for (const def of imgDefs) {
    const bv = gltf.bufferViews[gltf.images[def.srcIdx].bufferView]
    const jpg = path.join(tmp, def.key + '.jpg')
    const wp = path.join(tmp, def.key + '.webp')
    fs.writeFileSync(jpg, binData.subarray(bv.byteOffset, bv.byteOffset + bv.byteLength))
    cp.execFileSync('magick', [jpg, ...def.args, wp])
    const bytes = fs.readFileSync(wp)
    texSpans[def.key] = push(bytes)
    texTotal += bytes.length
  }
  fs.rmSync(tmp, { recursive: true, force: true })

  // Map original texture index -> { key, repeat: [rx, ry] }
  const texRef = {
    0: ['knitFine', 8, 4],     // Transfer • knit (1024x512 / 128)
    2: ['knitFine', 4, 4],     // Raglan • knit (512x512 / 128)
    4: ['knitCoarse', 4, 4],   // Midnight twill (256x256 / 64)
    5: ['knitCoarse', 2, 4],   // Ballistic weave (128x256 / 64)
    6: ['knitCoarse', 2, 2],   // Neoprene (128x128 / 64)
    7: ['contactWeave', 4, 4], // Contact • weave (512x512 / 128)
    8: ['contactDye', 1, 1],   // Contact • dye
    9: ['contactRough', 1, 1], // Contact • roughness
    10: ['ripstopKnit', 4, 6], // Ripstop • knit (512x768 / 128)
    11: ['ripstopWeave', 1, 1],// Ripstop weave swatch (used only by uniform.js!)
  }

  const materials = gltf.materials.slice(0, 14).map(m => {
    const pbr = m.pbrMetallicRoughness || {}
    const outM = {
      name: m.name,
      color: pbr.baseColorFactor || [1, 1, 1, 1],
      metalness: pbr.metallicFactor ?? 1,
      roughness: pbr.roughnessFactor ?? 1,
      doubleSided: !!m.doubleSided,
    }
    if (m.name === 'Ripstop' && pbr.baseColorTexture) outM.map = texRef[pbr.baseColorTexture.index]
    if (pbr.metallicRoughnessTexture) outM.mrMap = texRef[pbr.metallicRoughnessTexture.index]
    if (m.normalTexture) {
      outM.normMap = texRef[m.normalTexture.index]
      if (m.normalTexture.scale !== undefined) outM.normScale = m.normalTexture.scale
    }
    if (m.extensions?.KHR_materials_clearcoat) {
      const cc = m.extensions.KHR_materials_clearcoat
      outM.clearcoat = cc.clearcoatFactor ?? 0
      outM.clearcoatRoughness = cc.clearcoatRoughnessFactor ?? 0
    }
    return outM
  })

  // Keep all 49 nodes (exact names, transforms, children), strip Loader mesh on node 11 (Marker)
  const nodes = gltf.nodes.map((n, i) => ({
    name: n.name || '',
    t: n.translation || null,
    r: n.rotation || null,
    s: n.scale || null,
    children: n.children || [],
    ...(i === 47 ? { uniform: true } : {}),
  }))
  const meta = {
    quant: { pos: POS_SCALE, nrm: NRM_SCALE, uv: UV_SCALE, wgt: WGT_SCALE },
    roots: gltf.scenes[gltf.scene].nodes,
    nodes,
    joints: skin.joints,
    ibm: ibmSpan,
    prims,
    textures: texSpans,
    materials,
  }
  const gz = zlib.gzipSync(packJsonAndBin(meta, Buffer.concat(chunks)), { level: 9 })
  fs.writeFileSync(path.join(out, 'vale.vpk'), gz)
  console.log('vale.vpk:', gz.length, 'B (tex=', texTotal, 'B, from', origGlb.length, 'B)')
}

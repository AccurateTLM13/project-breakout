// Shared unpacker for gzipped byte-shuffled delta-coded Vale 6F assets.
// Uses native DecompressionStream in browsers and node:zlib only in SSR.
export async function fetchPacked(url) {
  let bytes
  if (import.meta.env.SSR && !url.startsWith('data:')) {
    const [{ readFileSync }, { gunzipSync }, { resolve }] = await Promise.all([
      import('node:fs'),
      import('node:zlib'),
      import('node:path'),
    ])
    const file = url.startsWith('/@fs/') ? url.slice(5) : resolve(process.cwd(), url.replace(/^\//, ''))
    bytes = gunzipSync(readFileSync(file))
  } else {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`)
    const stream = res.body.pipeThrough(new DecompressionStream('gzip'))
    bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const metaLen = view.getUint32(0, true)
  const meta = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + metaLen)))
  const headerLen = 4 + metaLen + ((4 - (metaLen & 3)) & 3)
  return { meta, bin: bytes.subarray(headerLen) }
}

export function unshuffle(src, off, len, stride) {
  const n = len / stride
  const out = new Uint8Array(len)
  for (let i = 0; i < n; i++)
    for (let b = 0; b < stride; b++) out[i * stride + b] = src[off + b * n + i]
  return out
}

export function undeltaU16(bytes) {
  const raw = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2)
  const out = new Uint16Array(raw.length)
  let prev = 0
  for (let i = 0; i < raw.length; i++) out[i] = prev = (prev + raw[i]) & 0xffff
  return out
}

export function undeltaI16(bytes) {
  const raw = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2)
  const out = new Int16Array(raw.length)
  let prev = 0
  for (let i = 0; i < raw.length; i++) {
    const z = raw[i]
    const d = (z >>> 1) ^ -(z & 1)
    out[i] = prev = prev + d
  }
  return out
}

export function unshuffleF32(src, off, count) {
  const b = unshuffle(src, off, count * 4, 4)
  return new Float32Array(b.buffer, b.byteOffset, count)
}

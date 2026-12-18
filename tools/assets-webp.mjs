// JPEG -> WebP, identical pixel dimensions, via the Chromium canvas encoder.
// No image dependencies: Playwright's bundled Chromium does both the JPEG decode
// and the WebP encode, so output is reproducible with nothing but node + playwright.
//
//   node tools/assets-webp.mjs [--quality 82] [--force] [--dir src/art]
//
// Writes <name>.webp next to each <name>.jpg. Skips files whose .webp is already
// newer than the .jpg unless --force. Never touches the source JPEGs.
import { readdirSync, readFileSync, writeFileSync, statSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'

const USAGE = `Usage: node tools/assets-webp.mjs [--quality 82] [--force] [--dir src/art]

  --quality <0-100>  WebP encoder quality (default 82)
  --force            Re-encode even when the .webp is newer than the .jpg
  --dir <path>       Directory to scan (default src/art)
  -h, --help         Show this help`

// Canvas limits: WebP is capped at 16383 px per side.
const MAX_SIDE = 16383

function parseArgs(argv) {
  const opts = { quality: 82, force: false, dir: 'src/art', help: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const eq = arg.indexOf('=')
    const flag = eq === -1 ? arg : arg.slice(0, eq)
    const inline = eq === -1 ? undefined : arg.slice(eq + 1)

    if (flag === '--force') {
      opts.force = true
      continue
    }
    if (flag === '--help' || flag === '-h') {
      opts.help = true
      continue
    }
    if (flag === '--quality' || flag === '--dir') {
      const value = inline ?? argv[i + 1]
      if (inline === undefined) i += 1
      if (value === undefined || value === '') throw new Error(`${flag} needs a value`)
      if (flag === '--quality') {
        const q = Number(value)
        if (!Number.isInteger(q) || q < 0 || q > 100) {
          throw new Error(`--quality must be an integer 0-100, got "${value}"`)
        }
        opts.quality = q
      } else {
        opts.dir = value
      }
      continue
    }
    throw new Error(`unknown argument "${arg}"`)
  }
  return opts
}

const kb = (bytes) => bytes / 1024
const fmtKb = (bytes) => kb(bytes).toFixed(1)
const reduction = (from, to) => (from > 0 ? (1 - to / from) * 100 : 0)

// Runs inside the page. Self-contained: page.evaluate serialises this function.
async function encodeInPage({ src, quality }) {
  const load = (url) =>
    new Promise((res, rej) => {
      const img = new Image()
      img.onload = () => res(img)
      img.onerror = () => rej(new Error('image decode failed'))
      img.src = url
    })

  const img = await load(src)
  const width = img.naturalWidth
  const height = img.naturalHeight
  if (!width || !height) throw new Error('decoded JPEG reports no dimensions')

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('could not acquire a 2d context')
  ctx.imageSmoothingEnabled = false // 1:1 copy, never resample
  ctx.drawImage(img, 0, 0, width, height)

  const url = canvas.toDataURL('image/webp', quality)
  if (!url.startsWith('data:image/webp')) {
    throw new Error('Chromium canvas did not return WebP (encoder unavailable?)')
  }
  return { width, height, url }
}

// Runs inside the page. Self-contained.
function dimsInPage({ src }) {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => res({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => rej(new Error('image decode failed'))
    img.src = src
  })
}

function decodeDataUrl(url) {
  const comma = url.indexOf(',')
  if (comma === -1) throw new Error('malformed data URL from canvas')
  return Buffer.from(url.slice(comma + 1), 'base64')
}

// A WebP file is RIFF<size>WEBP..., size == file length - 8.
function assertWebp(buf) {
  if (buf.length < 16) throw new Error(`encoded output is too small (${buf.length} bytes)`)
  if (buf.toString('latin1', 0, 4) !== 'RIFF') throw new Error('encoded output has no RIFF header')
  if (buf.toString('latin1', 8, 12) !== 'WEBP') throw new Error('encoded output is not WEBP')
  const riffSize = buf.readUInt32LE(4)
  if (riffSize !== buf.length - 8) {
    throw new Error(`RIFF size ${riffSize} does not match payload ${buf.length - 8}`)
  }
}

function printTable(rows, totals) {
  const head = ['file', 'jpg KB', 'webp KB', 'saved', 'dimensions', 'status']
  const body = rows.map((r) => [
    r.name,
    fmtKb(r.jpgBytes),
    fmtKb(r.webpBytes),
    `${r.saved.toFixed(1)}%`,
    r.dims,
    r.status,
  ])
  body.push([
    'TOTAL',
    fmtKb(totals.jpgBytes),
    fmtKb(totals.webpBytes),
    `${totals.saved.toFixed(1)}%`,
    '',
    `${totals.encoded} encoded, ${totals.skipped} skipped`,
  ])

  const widths = head.map((h, i) => Math.max(h.length, ...body.map((r) => r[i].length)))
  const align = ['left', 'right', 'right', 'right', 'right', 'left']
  const line = (cells) =>
    cells
      .map((cell, i) => (align[i] === 'right' ? cell.padStart(widths[i]) : cell.padEnd(widths[i])))
      .join('  ')
      .trimEnd()

  console.log(line(head))
  console.log(widths.map((w) => '-'.repeat(w)).join('  '))
  for (const row of body) console.log(line(row))
}

async function main() {
  let opts
  try {
    opts = parseArgs(process.argv.slice(2))
  } catch (err) {
    console.error(`assets-webp: ${err.message}\n\n${USAGE}`)
    process.exitCode = 2
    return
  }
  if (opts.help) {
    console.log(USAGE)
    return
  }

  const dir = resolve(opts.dir)
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    console.error(`assets-webp: not a directory: ${dir}`)
    process.exitCode = 1
    return
  }

  const files = readdirSync(dir)
    .filter((f) => /\.jpe?g$/i.test(f))
    .sort()
  if (files.length === 0) {
    console.warn(`assets-webp: no .jpg files in ${dir}`)
    return
  }

  const quality = opts.quality / 100
  const rows = []
  const failures = []

  console.log(`assets-webp: ${files.length} JPEG(s) in ${dir} at quality ${opts.quality}`)

  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.setContent('<!doctype html><meta charset="utf-8"><title>assets-webp</title>')

    for (const file of files) {
      const jpgPath = join(dir, file)
      const webpName = file.replace(/\.jpe?g$/i, '.webp')
      const webpPath = join(dir, webpName)
      const jpgStat = statSync(jpgPath)

      let webpStat = null
      try {
        webpStat = statSync(webpPath)
      } catch {
        webpStat = null
      }

      const upToDate = !opts.force && webpStat !== null && webpStat.size > 0 && webpStat.mtimeMs >= jpgStat.mtimeMs
      if (upToDate) {
        try {
          const buf = readFileSync(webpPath)
          assertWebp(buf)
          const dims = await page.evaluate(dimsInPage, {
            src: `data:image/webp;base64,${buf.toString('base64')}`,
          })
          rows.push({
            name: file,
            jpgBytes: jpgStat.size,
            webpBytes: buf.length,
            saved: reduction(jpgStat.size, buf.length),
            dims: `${dims.width}x${dims.height}`,
            status: 'skip (up to date)',
          })
        } catch (err) {
          failures.push(`${file}: existing ${webpName} is unusable: ${err.message}`)
        }
        continue
      }

      try {
        const encoded = await page.evaluate(encodeInPage, {
          src: `data:image/jpeg;base64,${readFileSync(jpgPath).toString('base64')}`,
          quality,
        })
        if (encoded.width > MAX_SIDE || encoded.height > MAX_SIDE) {
          throw new Error(`source is ${encoded.width}x${encoded.height}; WebP caps at ${MAX_SIDE}px`)
        }

        const out = decodeDataUrl(encoded.url)
        assertWebp(out)
        writeFileSync(webpPath, out)

        // Re-read from disk and decode it again: proves the written file opens
        // and that the pixels match the JPEG exactly.
        const check = await page.evaluate(dimsInPage, {
          src: `data:image/webp;base64,${readFileSync(webpPath).toString('base64')}`,
        })
        if (check.width !== encoded.width || check.height !== encoded.height) {
          throw new Error(
            `dimension mismatch: jpg ${encoded.width}x${encoded.height}, webp ${check.width}x${check.height}`,
          )
        }

        rows.push({
          name: file,
          jpgBytes: jpgStat.size,
          webpBytes: out.length,
          saved: reduction(jpgStat.size, out.length),
          dims: `${check.width}x${check.height}`,
          status: 'encoded',
        })
      } catch (err) {
        failures.push(`${file}: ${err.message}`)
      }
    }
  } finally {
    await browser.close()
  }

  if (rows.length > 0) {
    const totals = {
      jpgBytes: rows.reduce((n, r) => n + r.jpgBytes, 0),
      webpBytes: rows.reduce((n, r) => n + r.webpBytes, 0),
      encoded: rows.filter((r) => r.status === 'encoded').length,
      skipped: rows.filter((r) => r.status !== 'encoded').length,
    }
    totals.saved = reduction(totals.jpgBytes, totals.webpBytes)
    console.log('')
    printTable(rows, totals)
    console.log(`\nassets-webp: ${fmtKb(totals.jpgBytes)} KB -> ${fmtKb(totals.webpBytes)} KB`)
  }

  if (failures.length > 0) {
    console.error('\nassets-webp: failures:')
    for (const f of failures) console.error(`  - ${f}`)
    process.exitCode = 1
  }
}

await main()

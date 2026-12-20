// Generate the branded public game served at playprojectbreakout.com/play from
// the modular web build (dist-web/). Copies the HTML shell plus content-hashed
// assets, and rewrites only the absolute metadata URLs and favicon path for the
// /play subpath. The GitHub Pages copy keeps its own canonical; game code is
// identical in both.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, cpSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const srcDir = 'dist-web'
const src = join(srcDir, 'index.html')
if (!existsSync(src)) {
  console.error(`Missing ${src}. Run: npm run build:web`)
  process.exit(1)
}
let html = readFileSync(src, 'utf8')

const gh = 'https://accuratetlm13.github.io/project-breakout/'
const branded = 'https://playprojectbreakout.com/play'

const swaps = [
  [`href="${gh}"`, `href="${branded}"`],
  [`content="${gh}"`, `content="${branded}"`],
  [`content="${gh}og.jpg"`, `content="https://playprojectbreakout.com/og.jpg"`],
  [`href="./mark.svg"`, `href="/mark.svg"`],
]
for (const [from, to] of swaps) {
  if (!html.includes(from)) console.warn(`site-play: pattern not found: ${from}`)
  html = html.split(from).join(to)
}

if (html.includes('accuratetlm13.github.io')) {
  console.error('site-play: github.io URL still present after rewrite')
  process.exit(1)
}
if (/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html)) {
  console.error('site-play: public /play shell must not carry a noindex robots meta')
  process.exit(1)
}
const webVersion = JSON.parse(readFileSync(join(srcDir, 'version.json'), 'utf8'))
if (!html.includes(`<meta name="pb-build" content="${webVersion.build}" />`)) {
  console.error('site-play: public shell is missing the matching pb-build meta')
  process.exit(1)
}
if (/data:image\/(jpeg|webp|avif|png)/.test(html)) {
  console.error('site-play: web build must not inline raster art into the HTML shell')
  process.exit(1)
}
if (Buffer.byteLength(html) > 32 * 1024) {
  console.error(`site-play: HTML shell is ${Buffer.byteLength(html)} bytes (budget 32 KiB)`)
  process.exit(1)
}

const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((u) => u.startsWith('assets/') || u.startsWith('./assets/'))
for (const ref of refs) {
  if (!existsSync(join(srcDir, ref.replace(/^\.\//, '')))) {
    console.error(`site-play: referenced asset missing from build: ${ref}`)
    process.exit(1)
  }
}

// Replace the directory so old deploy hashes never linger in site/play.
rmSync('site/play', { recursive: true, force: true })
mkdirSync('site/play', { recursive: true })
for (const entry of ['assets', 'version.json']) {
  const from = join(srcDir, entry)
  if (!existsSync(from)) {
    console.error(`site-play: missing ${from} in web build`)
    process.exit(1)
  }
  cpSync(from, join('site/play', entry), { recursive: true })
}
writeFileSync('site/play/index.html', html)

const bytes = (dir) =>
  readdirSync(dir).reduce((total, entry) => {
    const p = join(dir, entry)
    return total + (statSync(p).isDirectory() ? bytes(p) : statSync(p).size)
  }, 0)
console.log(
  `site-play: wrote site/play/index.html (${Buffer.byteLength(html)} B) + assets ` +
    `(${readdirSync(join('site/play', 'assets')).length} files, ${Math.round(bytes(join('site/play', 'assets')) / 1024)} KiB) from ${srcDir}`,
)

// Deliberately no capture harness here: public/capture.html was removed from the
// public build. The harness ships only in the Access-gated alpha build
// (alpha/capture.html, copied by tools/alpha-capture.mjs).

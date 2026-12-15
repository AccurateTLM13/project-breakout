// Generate the branded public game copy served at playprojectbreakout.com/play.
// Reads the public single-file build (dist/index.html) and rewrites only the
// absolute metadata URLs and the favicon path for the /play subpath. The
// GitHub Pages copy keeps its own canonical; nothing here changes game code.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'

const src = 'dist/index.html'
if (!existsSync(src)) {
  console.error(`Missing ${src}. Run: npm run build`)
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
const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((u) => !u.startsWith('data:'))
console.log('site-play: non-inline refs:', [...new Set(refs)])

mkdirSync('site/play', { recursive: true })
writeFileSync('site/play/index.html', html)
console.log(`site-play: wrote site/play/index.html (${html.length} bytes) from ${src}`)

// The capture harness must sit next to the game it fetches (same origin).
if (existsSync('public/capture.html')) {
  writeFileSync('site/play/capture.html', readFileSync('public/capture.html'))
  console.log('site-play: wrote site/play/capture.html from public/capture.html')
} else {
  console.warn('site-play: public/capture.html missing — /play/capture.html will 404')
}

// Copy the capture harness into the alpha build root (Access-gated host only).
// The public build must NOT ship it: it auto-plays and records the game, which is
// a dev tool, not a public page. build:alpha runs this after the Vite build.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { loadEnv } from 'vite'

if (!existsSync('alpha/capture.html')) {
  console.error('alpha-capture: alpha/capture.html missing')
  process.exit(1)
}
if (!existsSync('dist-alpha/index.html')) {
  console.error('alpha-capture: dist-alpha/index.html missing — run the Vite alpha build first')
  process.exit(1)
}
// Keep the build input available when the test runs in a separate CI step.
const manifest = 'dist-alpha/version.json'
const version = JSON.parse(readFileSync(manifest, 'utf8'))
version.buildId = loadEnv('alpha', process.cwd()).VITE_BUILD_ID || 'dev'
writeFileSync(manifest, JSON.stringify(version) + '\n')
writeFileSync('dist-alpha/capture.html', readFileSync('alpha/capture.html'))
console.log('alpha-capture: wrote dist-alpha/capture.html')

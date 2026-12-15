// Drive the actual rig through a full-speed run and committed transitions.
// The test server is loopback-only, starts on a spare port, and stops on exit.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const server = await createServer({ server: { host: '127.0.0.1', port: 5187 }, logLevel: 'error' })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage()
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('.front')
  const report = await page.evaluate(async () => {
    const [{ Runner }, { Player }, { squad, baseGear, DT }] = await Promise.all([
      import('/src/arena/Runner.ts'), import('/src/sim/player.ts'), import('/src/sim/content.ts'),
    ])
    const player = new Player(0, squad(0)[0], baseGear())
    const rig = new Runner({ add() {} }, player, true)
    const stance = new Set()
    const bones = rig.legs.skeleton.bones
    const previous = [null, null]
    const frames = 274
    let contacts = 0, maxDrift = 0, maxLift = 0, minAnkle = Infinity, badMatrices = 0
    for (let frame = 0; frame < frames; frame++) {
      player.move({ forward: 1, sprint: frame < 128, crouch: frame >= 126 && frame < 170, dive: frame === 214 }, [])
      stance.add(player.pose)
      for (const alpha of [.5, 1]) {
        rig.update(player, false, frame * DT, alpha, true)
        rig.root.updateMatrixWorld(true)
        for (const b of bones) if (!b.matrixWorld.elements.every(Number.isFinite)) badMatrices++
        for (let i = 0; i < 2; i++) {
          const ankle = bones[3*i + 2]
          const x = ankle.matrixWorld.elements[12], height = ankle.matrixWorld.elements[13], z = ankle.matrixWorld.elements[14]
          minAnkle = Math.min(minAnkle, height)
          maxLift = Math.max(maxLift, height - .099)
          const planted = frame > 26 && frame < 125 && height === .099
          const prior = previous[i]
          if (planted && prior) {
            contacts++
            maxDrift = Math.max(maxDrift, Math.hypot(x - prior.x, z - prior.z))
          }
          previous[i] = planted ? {x, z} : null
        }
      }
    }
    return { frames, poses: [...stance], contacts, maxDrift, minAnkle, maxLift, badMatrices }
  })
  console.log(report)
  assert.equal(report.badMatrices, 0)
  assert.ok(report.contacts > 50 && report.maxDrift < .001)
  assert.ok(report.minAnkle >= .098 && report.maxLift > .18)
  assert.deepEqual(new Set(report.poses), new Set(['Sprint', 'Slide', 'Crouch', 'Stand', 'Dive']))
  const markers = await page.evaluate(async () => (await import('/tests/markerRig.ts')).sampleMarkers())
  console.log('Synchronized marker poses', markers)
  mkdirSync('reports/studio', { recursive: true })
  writeFileSync('reports/studio/animation.json', JSON.stringify({ ...report, markers }, null, 2))
} finally {
  await browser?.close()
  await server.close()
}

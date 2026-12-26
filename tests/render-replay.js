import { fixture } from './variant-fixture.js'
import { defaultSettings } from '../src/sim/career'
import { DT } from '../src/sim/content'
import { loadArena } from '../src/arena/lazy'

// Exercise the same Arena instance that switches from a live point to Replay.
// Compare the framebuffer immediately after each draw, before WebGL discards it.
export async function compare(vale) {
  const Arena = await loadArena()
  const { game, tape, play } = fixture()
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'width:640px;height:360px;position:absolute;left:-1000px'
  document.body.appendChild(canvas)
  const settings = { ...defaultSettings(), quality: 0 }
  const arena = new Arena(canvas, game, settings)
  const gl = canvas.getContext('webgl2')
  const frames = {}, results = [], live = new Map()
  const cases = [[1, 0], [5, 1], [17, 0], [17, 1], [31, 0], [40, 2], [54, 0], [54, 1]]
  function draw(g, angle) {
    const continuous = g === game && g.ticks === 5
    if (!continuous) arena.reset()
    const camera = g === game && angle === 1 ? -1 : angle
    arena.draw(g, settings, 0, angle === 2, continuous ? DT : 1, g.seconds, 1, camera)
    if (document.pointerLockElement || Element.prototype.requestPointerLock) throw Error('Pointer isolation')
    const rgba = new Uint8Array(canvas.width * canvas.height * 4)
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
    if (gl.getError() || new Set(rgba).size < 32) throw Error('Invalid framebuffer')
    const actors = arena.scene.children.filter(o => o.getObjectByName('Uniform'))
    if (actors.length !== (vale ? 10 : 0)) throw Error('Unexpected renderer')
    const matrices = Array.from(arena.balls.instanceMatrix.array.slice(0, arena.balls.count * 16))
    if (!vale && angle !== 1) matrices.push(...arena.crew[0].root.matrixWorld.elements)
    if (angle === 1) matrices.push(...arena.model.matrixWorld.elements)
    if (vale && angle === 0) {
      const actor = actors[0]
      for (const name of ['head', 'handL', 'handR', 'Marker'])
        matrices.push(...actor.getObjectByName(name).matrixWorld.elements)
      matrices.push(...actor.getObjectByName('Marker').children[0].matrixWorld.elements)
    }
    return { rgba, matrices, fitted: g.players.filter(p => p.fitted).length, visible: actors.filter(a => a.visible).length }
  }
  try {
    play(t => {
      // Follow the switch from the right shoulder in real time, then seek
      // straight into it from the opposite side on the replay pass.
      if (t >= 2 && t <= 4) arena.draw(game, settings, 0, false, DT, game.seconds)
      for (const [tick, angle] of cases) if (t === tick) {
        const shot = draw(game, angle)
        if (shot.fitted !== (vale ? 10 : 0) || shot.visible !== (vale ? (angle === 1 ? 9 : 10) : 0)) throw Error('Missing live actors')
        live.set(t + '-' + angle, shot)
        if (t === 17 && angle === 0) frames.live = canvas.toDataURL()
      }
    })
    for (const [t, angle] of [...cases.reverse(), [54, 1], [17, 0]]) {
      const label = t + '-' + angle
      const ref = live.get(label), shot = draw(tape.seek(t * DT), angle)
      if (label === '17-0') frames.replay = canvas.toDataURL()
      let changedPixels = 0
      for (let i = 0; i < ref.rgba.length; i += 4)
        if ([0, 1, 2].some(k => Math.abs(ref.rgba[i+k] - shot.rgba[i+k]) > 3)) changedPixels++
      if (ref.matrices.length !== shot.matrices.length) throw Error('Missing transforms')
      const maxTransformError = Math.max(...shot.matrices.map((v, i) => Math.abs(v - ref.matrices[i])))
      if (!Number.isFinite(maxTransformError)) throw Error(JSON.stringify({label, actual: shot.matrices, expected: ref.matrices}))
      results.push({ label, fitted: shot.fitted, visible: shot.visible, expected: ref.visible, changedPixels, pixels: ref.rgba.length / 4, maxTransformError })
    }
    return { frames, results }
  } finally {
    arena.dispose()
    canvas.remove()
  }
}

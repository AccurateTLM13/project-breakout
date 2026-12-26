import { prepareVanguard } from '../src/arena/markerAssets'
import * as T from 'three'
import { Arena, prepareCharacter } from '../src/arena/Arena'
import { Runner } from '../src/arena/Runner'
import { feedback } from '../src/markerFeedback'
import { defaultSettings } from '../src/sim/career'
import { DT, exhibition, MANTIS, MARKERS } from '../src/sim/content'
import { Match } from '../src/sim/match'

// Measure rendered poses at specific simulation ticks. Wall-clock screenshots
// alone cannot guarantee a frame lands inside a short pulse on a slow device.
export async function sampleMarkers() {
  await Promise.all([prepareVanguard(), prepareCharacter()])
  const game = new Match({ ...exhibition(8119), mode: 'range' })
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:absolute;left:-1000px;width:480px;height:270px'
  document.body.appendChild(canvas)
  const settings = { ...defaultSettings(), quality: 0 }
  const arena = new Arena(canvas, game, settings)
  const player = game.players[0]
  const ray = new T.Raycaster()
  const draw = (dt = DT) => arena.draw(game, settings, 0, false, dt, game.seconds)
  const reach = () => arena.model.getObjectByName('support glove')!.position.length()
  const samples = []
  try {
    for (const [i, { name, pump }] of MARKERS.entries()) {
      const check = (ok: boolean, msg: string) => { if (!ok) throw Error(name + ' • ' + msg) }
      const response = feedback[i]
      game.setMarker(i)
      game.step()
      draw(1)
      const rest = arena.model.position.z
      const actor = new Runner(new T.Scene(), player, true)
      actor.update(player, false, game.seconds, 1, true)
      const arm = actor.arms.position.z
      game.step({ fire: true })
      draw()
      actor.update(player, false, game.seconds, 1, true)
      const travel = arena.model.position.z - rest
      check(Math.abs(travel - response.travel) < 1e-6, 'wrong shot displacement')
      check(Math.abs(actor.arms.position.z - arm - travel) < 1e-6, 'avatar impulse disagrees')
      check(actor.equipment.kit?.name === name && actor.equipment.kit.visible, 'near kit mismatch')
      const blade = (kit: T.Object3D) => {
        const body = kit.getObjectByName('Anodized silver') as T.Mesh
        const slot = body.morphTargetDictionary?.trigger
        if (slot === undefined) throw Error('Missing trigger morph')
        const attr = body.geometry.morphAttributes.position?.[slot]
        check(!!attr && attr.array.some(v => Math.abs(v) > .0001), 'empty trigger morph')
        return body.morphTargetInfluences![slot]
      }
      if (i === MANTIS) check(blade(arena.model) === 1 && blade(actor.equipment.kit!) === 1, 'trigger pull')
      settings.motion = false
      draw()
      check(Math.abs(arena.model.position.z - rest) < 1e-6, 'motion-off displacement')
      check(Math.abs(arena.cam.rotation.x - player.pitch) < 1e-6, 'motion-off camera kick')
      if (i === MANTIS) check(blade(arena.model) === 0 && blade(actor.equipment.kit!) === 1, 'shared trigger pose')
      settings.motion = true
      if (pump) {
        game.step({ pump: true })
        for (let j = 0; j < Math.round(player.marker.interval / 2); j++) game.step()
        draw()
        actor.update(player, false, game.seconds, 1, true)
        const slide = arena.model.getObjectByName('stroke')!
        check(slide.position.z > .082 && slide.position.z === actor.equipment.action?.position.z,
          'pump stroke missing or out of sync')
        for (let j = 0; player.cooldown && j <= player.marker.interval; j++) game.step()
        check(!player.cooldown, 'pump stalled')
      }
      game.step({ reload: true })
      for (let j = 0; j < 42; j++) game.step()
      draw(.5)
      check(reach() > .15, 'support glove never released')
      for (let j = 0; player.reload && j <= Math.ceil(player.loader.seconds / DT); j++) game.step()
      check(!player.reload, 'reload stalled')
      draw(1)
      if (i === MANTIS) {
        actor.update(player, false, game.seconds, 1, true)
        check(blade(arena.model) === 0 && blade(actor.equipment.kit!) === 0, 'trigger return')
      }
      check(reach() === 0, 'support glove failed to return')
      for (const hand of [-1, 1]) {
        game.step({ swap: true, focus: true })
        draw(1)
        check(player.hand === hand && arena.model.scale.x === hand &&
          arena.model.getObjectByName('livery')!.scale.x === hand, 'mirroring')
        ray.setFromCamera(new T.Vector2(), arena.view)
        check(!ray.intersectObject(arena.model, true).length, 'focused kit obscures center')
      }
      if (i === MANTIS) {
        game.step({ fire: true, focus: true })
        draw()
        check(blade(arena.model) === 1, 'incomplete focused trigger pull')
      }
      actor.update(player, false, game.seconds, 1, false)
      check(!actor.equipment.kit?.visible && !!actor.equipment.proxy?.visible, 'distant kit mismatch')
      check(arena.renderer.getContext().getError() === 0, 'WebGL error')
      samples.push({ name, travel: +travel.toFixed(4) })
    }
    return samples
  } finally {
    arena.dispose()
    canvas.remove()
  }
}

import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { item } from '../sim/styles'
import { competitionMarker } from './competitionMarker'
import { Builder, disposeScene, share } from './model'
import { equipment } from './surfaces'
import { film, lightProbe, rigLighting } from './daylight'
import { recordRendererFailure } from './glprobe'
import { vanguard } from './markerAssets'
import { COBALT, VANGUARD, WNG, COLORS, type Gear } from '../sim/content'
import { hopperScale } from './markerStudio'
import { wngSpeed5 } from './WngSpeed5'
import { cobalt } from './Cobalt'

const dark = '#252c31',
  black = '#15181d',
  grey = '#394149',
  steel = '#606a76'

const markerCache = new Map<string, T.Group>()

function buildMarker(gear: Gear) {
  const size = hopperScale(gear.hopper)
  if (gear.marker === COBALT) return cobalt(size)
  if (gear.marker === VANGUARD) return vanguard().importedMarker(gear)
  if (gear.marker === WNG) return wngSpeed5(gear.color, size)
  return competitionMarker(gear, size)
}

const gloveCache = new Map<string, { hands: T.Mesh; front: T.Mesh }>()
function addGloves(model: T.Group, color: string) {
  const stroke = model.getObjectByName('stroke')
  const pump = !!stroke
  const key = color + pump
  let pair = gloveCache.get(key)
  if (!pair) {
    const hands = new Builder(), support = new Builder()
    support
      .oval(black, -0.066, -0.138, -0.126, 0.077, 0.079, 0.076, 18)
      .oval(grey, -0.045, -0.092, -0.084, 0.033, 0.039, 0.068, 15, -0.32)
    hands.oval(dark, 0.05, -0.125, 0.09, 0.072, 0.078, 0.088, 18)
      .oval(black, -0.045, -0.111, 0.082, 0.042, 0.048, 0.063, 15, -0.4)
    for (let j = 0; j < 4; j++) {
      support
        .box(j % 2 ? dark : grey, -0.096, -0.09 - 0.029 * j, -0.154, 0.078, 0.029, 0.085, 0.012, 0.04, -0.32)
        .box(
          j === 0 ? color : steel,
          -0.112,
          -0.08 - j * 0.028,
          -0.137,
          0.017,
          0.014,
          0.022,
          0.005,
          0.2,
          -0.56,
        )
    }
    for (let j = 0; j < 4; j++)
      hands.box(grey, -0.037, -0.089 - 0.028 * j, 0.104, 0.045, 0.025, 0.058, 0.011)
    support
      .box(dark, -0.117, -0.143, -0.102, 0.103, 0.129, 0.074, 0.019, 0.28, -0.49, -0.33)
      .box(steel, -0.129, -0.136, -0.077, 0.091, 0.064, 0.022, 0.009, 0, -0.5, -0.33)
    for (let i = 0; i < 3; i++)
      support.box(
        color,
        -0.152 + 0.016 * i,
        -0.138 - 0.004 * i,
        -0.081 + 0.008 * i,
        0.008,
        0.04,
        0.01,
        0.002,
        0,
        -0.56,
        -0.55,
      )
    support
      .oval(dark, -0.237, -0.297, -0.028, 0.107, 0.22, 0.099, 20, -0.43, -0.31, -0.8)
    hands.oval(grey, 0.145, -0.286, 0.18, 0.12, 0.19, 0.115, 20, -0.34, 0, 0.44)
    for (let i = 0; i < 4; i++)
      support.tube(
        i === 0 || i === 2 ? color : black,
        -0.145 - i * 0.017,
        -0.21 - i * 0.018,
        -0.069 + i * 0.009,
        0.1,
        0.026,
        -0.44,
        -0.78,
        0.102,
        22,
      )
    const cloth = share(equipment('cloth'))
    const front = support.geometry()
    if (pump) front.translate(0, .039, -.132)
    pair = {
      hands: new T.Mesh(share(hands.geometry()), cloth),
      front: new T.Mesh(share(front), cloth),
    }
    pair.front.name = 'support glove'
    gloveCache.set(key, pair)
  }
  model.add(pair.hands.clone())
  const parent = stroke ?? model
  parent.add(pair.front.clone())
}

// Catalog meshes share geometry. Refinish a private color buffer so that choosing
// a finish cannot alter a teammate's weapon or a later stock preview.
function refinish(model: T.Group, id: string) {
  const finish = item('finish', id)
  if (finish.level === 1) return
  for (const child of model.children) {
    if (!(child instanceof T.Mesh)) continue
    const loader = child.name === 'Smoke'
    if (!loader && !child.name.startsWith('Anodized ')) continue
    const tint = new T.Color(loader ? finish.accent : finish.primary)
    const g = child.geometry.clone()
    g.userData = { ...g.userData, shared: false }
    const c = g.getAttribute('color')
    if (!c) continue
    for (let i = 0; i < c.count; i++) {
      const r = c.getX(i), green = c.getY(i), b = c.getZ(i)
      const peak = Math.max(r, green, b)
      if (peak < .006 || peak > .78) continue
      const k = .4 + .6 * Math.sqrt(peak)
      c.setXYZ(i, tint.r*k, tint.g*k, tint.b*k)
    }
    child.geometry = g
  }
}

export function marker(gear: Gear, withGloves: boolean, finish?: string) {
  const key = `${gear.marker}|${gear.hopper}|${gear.marker === COBALT ? 0 : gear.color}`
  let template = markerCache.get(key)
  if (!template) {
    template = buildMarker(gear)
    markerCache.set(key, template)
  }
  const model = template.clone()
  if (__VALE6F__ && finish) refinish(model, finish)
  if (withGloves) addGloves(model, COLORS[gear.color])
  return model
}

// Bind once per clone. Only rigs with a named morph need per-frame updates.
export function triggerPose(model: T.Group) {
  for (const child of model.children) {
    if (!(child instanceof T.Mesh)) continue
    const i = child.morphTargetDictionary?.trigger
    const weights = child.morphTargetInfluences
    if (i !== undefined && weights)
      return (pulse: number) => { weights[i] = Math.max(0, pulse) }
  }
}

export function KitPreview({ gear, finish }: { gear: Gear; finish?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const selected = useRef(gear)
  const [error, setError] = useState(false)
  useEffect(() => { selected.current = gear }, [gear])
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let renderer: T.WebGLRenderer
    try {
      renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
    } catch (first) {
      recordRendererFailure('kit-preview', first)
      try {
        renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'default' })
      } catch (second) {
        recordRendererFailure('kit-preview', second)
        setError(true)
        return
      }
    }
    // One renderer per canvas. Reinitializing GL on every selection inherits
    // pixel unpack state from the previous kit's texture uploads.
    const scene = new T.Scene()
    const cam = new T.PerspectiveCamera(32, 1, 0.01, 8)
    let current = selected.current
    let model = marker(current, false, finish)
    let slide = model.getObjectByName('stroke')
    film(renderer)
    const probe = lightProbe()
    rigLighting(scene, probe)
    scene.add(model)
    let rotation = -1.36,
      prev = 0,
      drag = false,
      raf = 0,
      last = 0
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      prev = e.clientX
      drag = true
    }
    canvas.onpointerup = canvas.onlostpointercapture = () => {
      drag = false
    }
    canvas.onpointermove = (e) => {
      if (drag) {
        rotation += (e.clientX - prev) * 0.013
        prev = e.clientX
      }
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
    function draw(t: number) {
      raf = requestAnimationFrame(draw)
      if (!drag && t - last < 32) return
      last = t
      if (current !== selected.current) {
        const next = selected.current
        if (current.marker !== next.marker) rotation = -1.36
        current = next
        scene.remove(model)
        disposeScene(model)
        model = marker(current, false, finish)
        slide = model.getObjectByName('stroke')
        scene.add(model)
      }
      const w = canvas!.clientWidth,
        h = canvas!.clientHeight
      if (!w || !h) return
      if (w !== renderer.getSize(new T.Vector2()).x || cam.aspect !== w / h) {
        renderer.setSize(w, h, false)
        cam.aspect = w / h
        cam.updateProjectionMatrix()
      }
      cam.position.set(0, 0.13, Math.max(1.4, 2.54 / cam.aspect))
      cam.lookAt(0, 0, 0)
      model.rotation.set(0.08, rotation + Math.sin(t * 0.0005) * 0.16, -.07, 'ZXY')
      if (slide) slide.position.z = .084 * Math.max(0, Math.sin(t * .002)) ** 6
      renderer.render(scene, cam)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      disposeScene(scene)
      probe.dispose()
      renderer.dispose()
      try {
        renderer.forceContextLoss()
      } catch {
        /* already lost */
      }
      canvas.onpointerdown = canvas.onpointerup = canvas.onpointermove = canvas.onlostpointercapture = null
    }
  }, [])
  return error ? (
    <span>3D preview requires WebGL 2.</span>
  ) : (
    <canvas ref={ref} aria-label="3D kit preview. Drag to rotate." />
  )
}

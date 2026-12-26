import * as T from 'three'
import { createCharacter } from '../vale6f/view'
export { prepareCharacter } from '../vale6f/view'
import { MOBILE_PIXEL_BUDGET, recordRendererFailure, rendererPlan } from './glprobe'
import { canvasMap, disposeScene, releaseShared } from './model'
import { normals, randomSource, softwareMaterials } from './surfaces'
import { film, lightProbe, rigLighting, sunlight } from './daylight'
import { stadium } from './stadium'
import { marker, triggerPose } from './Marker'
import { feedback, reloadPose, reloadReach, shotPulse } from '../markerFeedback'
import { Runner } from './Runner'
import { clear } from '../sim/field'
import { clamp, DT } from '../sim/content'
import { type Impact } from '../sim/paint'
import { type Settings } from '../sim/career'
import { type Match } from '../sim/match'
import { advanceHand } from '../sim/player'

const acid = new T.Color(0xeaff24),
  pink = new T.Color(0xff4876)
const forward = new T.Vector3(0, 0, 1)
interface Fleck {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  time: number
  color: T.Color
}
function splatter() {
  const rand = randomSource(4906)
  const map = canvasMap(256, 256, c => {
    c.translate(128, 128)
    const puddle = (x: number, y: number, radius: number, stretch: number) => {
      c.save()
      c.translate(x, y)
      c.scale(1, stretch)
      const pigment = c.createRadialGradient(-radius * .18, -radius * .21, 0, 0, 0, radius)
      pigment.addColorStop(0, '#fff')
      pigment.addColorStop(.74, '#ececec')
      pigment.addColorStop(.93, '#bcbcbc')
      pigment.addColorStop(1, '#888')
      c.fillStyle = pigment
      c.beginPath()
      c.arc(0, 0, radius, 0, Math.PI * 2)
      c.fill()
      c.restore()
    }
    for (let i = 0; i < 64; i++) {
      c.rotate(rand() * 6.28)
      const r = 48 + rand() * 67
      puddle(0, -r, 1 + rand() ** 3 * 5.8, 1.25)
      if (i % 3 === 0) puddle(0, -39, 2 + rand() * 7, 1 + rand() * 4)
      puddle(0, -37, 5 + rand() * 16, 1.07)
    }
    puddle(0, 0, 43, .96)
  })
  const relief = normals(map, .89, 4)
  // A low roughness and a raised meniscus leave a wet highlight at grazing angles.
  return new T.MeshStandardMaterial({
    map, normalMap: relief, roughness: .19, alphaTest: .42, envMapIntensity: .94,
    polygonOffset: true, polygonOffsetFactor: -2,
  })
}

export interface Tag {
  id: number
  x: number
  y: number
  text: string
  side: number
}
export class Arena {
  scene = new T.Scene()
  cam = new T.PerspectiveCamera(72, 1, 0.032, 190)
  rigScene = new T.Scene()
  view = new T.PerspectiveCamera(60, 1, 0.02, 5)
  renderer: T.WebGLRenderer
  private venue: ReturnType<typeof stadium>
  private fallback?: ReturnType<typeof softwareMaterials>
  private kitFallback?: ReturnType<typeof softwareMaterials>
  private kitOwner = 0
  private kitMarker = -1
  private rangeTargets: { group: T.Group; head: T.Object3D }[] = []
  private trigger: ReturnType<typeof triggerPose>
  private slide?: T.Object3D
  private support: T.Object3D
  private lastShot = -100
  private sprintBlend = 0
  private probe = lightProbe()
  private lightView: ReturnType<typeof rigLighting>
  private sunPoint = new T.Vector3()
  private keyVisibility = 1
  private actor = -1
  private lastYaw = 0
  private lastPitch = 0
  private driftX = 0
  private driftY = 0
  private rail = 1
  private railHeight = 3.25
  private lastSpeed = 0
  private loadShift = 0
  private shiftRate = 0
  crew: Runner[] = []
  private readonly vale: ReturnType<typeof createCharacter>
  model: T.Group
  balls = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial(), 250)
  marks = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    splatter(),
    320,
  )
  debris = new T.InstancedMesh(this.balls.geometry, this.balls.material, 192)
  flecks: Fleck[] = []
  count = 0
  tags: Tag[] = []
  moving = new T.Object3D()
  axis = new T.Vector3()
  w = 0
  h = 0
  quality = -1
  ratio = 1
  software = false
  // Dynamic resolution: frame-time EMA steps the render scale between 0.6 and 1
  // (of the already-capped ratio). Render-only; the sim is unaffected.
  private dynScale = 1
  private appliedScale = 1
  private dynEma = 0
  private dynAt = 0
  private qualityCap = 2
  private mobileGPU = false
  planReason = ''
  flip = 1
  zoom = 0
  bob = 0
  tilt = 0
  calls = 0
  triangles = 0
  buildMs = 0
  hand = 1
  /** Capture mode (filming): vertical stage, free/orbit cameras, clean frame. */
  capture = false
  captureHud = true
  captureCam = {
    mode: 'fp' as 'fp' | 'free' | 'orbit',
    x: 0, y: 2.4, z: 24, yaw: 0, pitch: -0.08, fov: 55,
    orbitAngle: 2.4, orbitRadius: 7, orbitHeight: 2.6, autoOrbit: true,
  }
  private cw = 0
  private ch = 0
  private sizedCapture = false
  private ro: ResizeObserver | null = null
  private paintSig = ''
  constructor(
    public canvas: HTMLCanvasElement,
    g: Match,
    settings: Settings,
  ) {
    const t0 = performance.now()
    // Adaptive plan BEFORE any scene work: probe the GPU class first, then pick
    // attributes the device can actually satisfy. Creation retries with weaker
    // attribute sets (a context rejected for MSAA/powerPreference usually
    // succeeds plain), recording the real failure reason for diagnostics.
    const plan = rendererPlan(settings.quality)
    this.qualityCap = plan.quality
    this.mobileGPU = plan.mobileGPU
    this.planReason = plan.reason
    const attempts: T.WebGLRendererParameters[] = [
      { canvas, antialias: plan.antialias, alpha: false, powerPreference: plan.powerPreference },
      { canvas, antialias: false, alpha: false, powerPreference: 'default', stencil: false },
      { canvas, antialias: false, alpha: false, failIfMajorPerformanceCaveat: false },
    ]
    let lastError: unknown = null
    this.renderer = undefined as unknown as T.WebGLRenderer
    for (const params of attempts) {
      try {
        this.renderer = new T.WebGLRenderer(params)
        if (this.renderer.getContext().isContextLost()) {
          recordRendererFailure('create', 'WebGL context newly created but already lost')
          this.renderer.dispose()
          this.renderer = undefined as unknown as T.WebGLRenderer
          continue
        }
        break
      } catch (error) {
        lastError = error
        recordRendererFailure('create', error)
      }
    }
    if (!this.renderer) throw lastError instanceof Error ? lastError : new Error('WebGL renderer creation failed')
    const gl = this.renderer.getContext(),
      info = gl.getExtension('WEBGL_debug_renderer_info')
    this.software = !!(
      info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
    )
    film(this.renderer)
    this.renderer.autoClear = false
    this.renderer.info.autoReset = false
    this.venue = stadium(this.scene, g.field, g.spec.field, !this.software && !this.mobileGPU)
    for (const p of g.players) this.crew.push(new Runner(this.scene, p, !this.software))
    if (g.range) this.buildTargets(g)
    this.marks.receiveShadow = true
    for (const pool of [this.balls, this.debris, this.marks]) {
      pool.count = 0
      pool.frustumCulled = false
      // Allocate instance colors before the first render. Adding the attribute on first
      // impact changes the shader variant and can stall the first live volley.
      pool.setColorAt(0, acid)
      pool.instanceColor!.setUsage(T.DynamicDrawUsage)
      pool.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.scene.add(pool)
    }
    this.lightView = rigLighting(this.rigScene, this.probe)
    this.model = marker(g.spec.gear, true, g.spec.style?.finish)
    this.kitMarker = g.spec.gear.marker
    this.rigScene.add(this.model)
    this.slide = this.model.getObjectByName('stroke')
    this.trigger = triggerPose(this.model)
    this.support = this.model.getObjectByName('support glove')!
    if (this.software) {
      this.fallback = softwareMaterials(this.scene)
      this.kitFallback = softwareMaterials(this.rigScene)
    }
    this.vale = createCharacter(this, this.probe, g)
    this.flip = g.spec.gear.hand
    this.cw = this.canvas.clientWidth
    this.ch = this.canvas.clientHeight
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => {
        const w = this.canvas.clientWidth,
          h = this.canvas.clientHeight
        if (w && h) {
          this.cw = w
          this.ch = h
        }
      })
      this.ro.observe(this.canvas)
    }
    this.resize(settings)
    this.buildMs = Math.round(performance.now() - t0)
  }
  reset() {
    this.count = this.marks.count = this.flecks.length = 0
    this.zoom = this.bob = this.tilt = this.sprintBlend = 0
    this.actor = -1
    this.paintSig = ''
  }
  resize(s: Settings) {
    const w = this.cw || this.canvas.clientWidth,
      h = this.ch || this.canvas.clientHeight
    if (!this.cw && w && h) {
      this.cw = w
      this.ch = h
    }
    // Effective quality never exceeds the adaptive cap chosen at construction.
    // (Guard compares effective q: resize() runs every frame.)
    const q = Math.min(s.quality, this.qualityCap)
    if (
      !w ||
      !h ||
      (w === this.w && h === this.h && q === this.quality && this.dynScale === this.appliedScale && this.capture === this.sizedCapture)
    )
      return
    this.w = w
    this.h = h
    this.quality = q
    this.sizedCapture = this.capture
    this.ratio = Math.min(
      window.devicePixelRatio,
      [0.75, 1, 1.5][q],
      (this.software ? [480, 760, 1200] : [1120, 1920, 2560])[q] / w,
    )
    if (this.mobileGPU) {
      // Cap total backing pixels on mobile GPUs (iOS memory pressure is the
      // usual trigger for context creation/loss failures at DPR 2 + MSAA).
      const budget = MOBILE_PIXEL_BUDGET[q]
      this.ratio = Math.min(this.ratio, Math.sqrt(budget / Math.max(1, w * h)))
    }
    this.ratio *= this.dynScale
    this.appliedScale = this.dynScale
    // Capture stage is 9:16 CSS; back it at a true 1080 wide for recording.
    // Filming wins over adaptive scaling so takes stay full resolution.
    if (this.capture && !this.software) this.ratio = clamp(1080 / w, 1, 2)
    const high = q === 2
    const fast = this.software && !high
    this.fallback?.useFast(fast)
    this.kitFallback?.useFast(fast)
    this.renderer.shadowMap.type = fast ? T.BasicShadowMap : T.PCFSoftShadowMap
    this.scene.environment = this.rigScene.environment = q && !fast ? this.probe : null
    this.scene.environmentIntensity = 0.55
    this.renderer.shadowMap.enabled = q !== 0
    this.renderer.shadowMap.autoUpdate = high
    for (const runner of this.crew) runner.setShadows(high)
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.setSize(Math.round(w * this.ratio), Math.round(h * this.ratio), false)
    this.cam.aspect = this.view.aspect = w / h
    this.cam.updateProjectionMatrix()
    this.view.updateProjectionMatrix()
  }
  private buildTargets(g: Match) {
    const face = (moving: boolean) => {
      const map = canvasMap(256, 256, (c) => {
        c.fillStyle = '#181e24'
        c.fillRect(0, 0, 256, 256)
        const rings: [number, string][] = [
          [122, '#e8ecee'],
          [94, '#1b222a'],
          [66, '#e8ecee'],
          [38, moving ? '#ff6a3c' : '#cef928'],
          [14, '#12161b'],
        ]
        for (const [r, fill] of rings) {
          c.fillStyle = fill
          c.beginPath()
          c.arc(128, 128, r, 0, Math.PI * 2)
          c.fill()
        }
      })
      return new T.MeshStandardMaterial({ map, roughness: 0.45, metalness: 0.1 })
    }
    const staticMat = face(false)
    const movingMat = face(true)
    const steelMat = new T.MeshStandardMaterial({ color: 0x2c333b, roughness: 0.55, metalness: 0.65 })
    const backMat = new T.MeshStandardMaterial({ color: 0x1c2127, roughness: 0.65, metalness: 0.4 })
    for (const rt of g.targets) {
      const group = new T.Group()
      group.position.set(rt.x, 0, rt.z)
      const pole = new T.Mesh(new T.CylinderGeometry(0.038, 0.044, rt.y, 8), steelMat)
      pole.position.y = rt.y * 0.5
      pole.castShadow = true
      group.add(pole)
      const base = new T.Mesh(new T.BoxGeometry(0.56, 0.06, 0.42), steelMat)
      base.position.y = 0.03
      group.add(base)
      if (rt.moving) {
        const rail = new T.Mesh(new T.BoxGeometry(rt.range * 2 + 0.8, 0.045, 0.16), steelMat)
        rail.position.set(rt.baseX, 0.022, rt.z)
        this.scene.add(rail)
      }
      const head = new T.Group()
      head.position.y = rt.y
      const disc = new T.Mesh(new T.CylinderGeometry(rt.r, rt.r, 0.055, 24), [
        backMat,
        rt.moving ? movingMat : staticMat,
        backMat,
      ])
      disc.rotation.x = Math.PI / 2
      disc.castShadow = true
      head.add(disc)
      group.add(head)
      this.scene.add(group)
      this.rangeTargets.push({ group, head })
    }
  }
  impact(hit: Impact, time: number, debris = true) {
    const { x, y, z, nx, ny, nz, target, by } = hit,
      color = by >= 5 ? pink : acid
    const obj = this.moving
    const rng = randomSource((time * 60000 + x * 177 + z * 507 + by * 17) | 0)
    if (target < 0 && hit.rangeTarget === undefined) {
      const idx = this.count++ % 320
      this.marks.count = Math.min(320, this.count)
      const n = this.axis.set(nx, ny, nz).normalize()
      obj.position.set(x, y, z).addScaledVector(n, ny === 1 ? -.01 : .004)
      obj.quaternion.setFromUnitVectors(forward, n)
      obj.rotateZ(rng() * 6)
      obj.scale.setScalar(0.19 + rng() * 0.19)
      obj.updateMatrix()
      this.marks.setMatrixAt(idx, obj.matrix)
      this.marks.setColorAt(idx, color)
      this.marks.instanceColor!.needsUpdate = true
      this.marks.instanceMatrix.needsUpdate = true
    }
    if (!debris) return
    for (let i = 0; i < (target < 0 ? 8 : 24) && this.flecks.length < 190; i++) {
      this.flecks.push({
        x,
        y,
        z,
        time,
        color,
        vx: rng() * 3 - 1.5 + nx,
        vy: rng() * 2.6 - 0.35 + ny,
        vz: rng() * 3 - 1.5 + nz,
      })
    }
  }
  private paint(g: Match, lag: number, firstPerson = -1) {
    const sig = `${g.seconds - lag}|${g.balls.length}|${this.flecks.length}`
    if (sig === this.paintSig && !this.vale) return
    this.paintSig = sig
    const obj = this.moving
    let count = 0
    for (const b of g.balls) {
      if (count >= 250) break
      const dt = Math.min(b.age, lag)
      obj.position.set(b.x - b.vx * dt, b.y - b.vy * dt, b.z - b.vz * dt)
      const length = 0.038 + Math.min(0.05, b.age * 0.07)
      obj.scale.set(length, length, 0.134)
      obj.quaternion.setFromUnitVectors(forward, this.axis.set(b.vx, b.vy, b.vz).normalize())
      this.vale?.project(obj, g, b, lag, firstPerson)
      obj.updateMatrix()
      this.balls.setMatrixAt(count, obj.matrix)
      this.balls.setColorAt(count++, b.by >= 5 ? pink : acid)
    }
    this.balls.count = count
    count = 0
    for (const f of this.flecks) {
      const t = g.seconds - f.time
      if (t > 0.27 || t < 0) continue
      obj.position.set(f.x + f.vx * t, f.y + f.vy * t - 5.8 * t * t, f.z + f.vz * t)
      const drop = .019 * (1 - t / .27)
      obj.quaternion.setFromUnitVectors(forward, this.axis.set(f.vx, f.vy - 11.6 * t, f.vz).normalize())
      obj.scale.set(drop, drop, drop * (1.3 + 2.5 * Math.exp(-t * 24)))
      obj.updateMatrix()
      this.debris.setMatrixAt(count, obj.matrix)
      this.debris.setColorAt(count, f.color)
      this.flecks[count++] = f
    }
    this.debris.count = this.flecks.length = count
    for (const pool of [this.balls, this.debris])
      if (pool.count) {
        pool.instanceMatrix.needsUpdate = true
        pool.instanceColor!.needsUpdate = true
      }
  }
  draw(g: Match, s: Settings, id: number, top: boolean, dt: number, total: number, alpha = 1, replayAngle = -1) {
    this.resize(s)
    // Dynamic resolution: step render scale from a frame-time EMA (1.5s checks,
    // hard hysteresis so it settles instead of oscillating). Hardware GPUs only;
    // the software path already renders at a capped size.
    if (!this.software && dt > 0 && dt < 0.1) {
      const ms = dt * 1000
      this.dynEma = this.dynEma === 0 ? ms : this.dynEma * 0.95 + ms * 0.05
      if (total > 3 && total - this.dynAt >= 1.5) {
        this.dynAt = total
        if (this.dynEma > 19 && this.dynScale > 0.6)
          this.dynScale = Math.max(0.6, Math.round((this.dynScale - 0.1) * 100) / 100)
        else if (this.dynEma < 12.5 && this.dynScale < 1)
          this.dynScale = Math.min(1, Math.round((this.dynScale + 0.1) * 100) / 100)
      }
    }
    const p = g.players[id],
      camera = this.cam
    const cap = this.capture ? this.captureCam : null
    const capFree = !!cap && cap.mode !== 'fp'
    const sideline = !capFree && (replayAngle === 0 || (replayAngle === 1 && !p.alive))
    const motion = s.motion ? 1 : 0,
      blend = 1 - Math.exp(-dt * 15)
    this.zoom += ((p.focus ? 1 : 0) - this.zoom) * blend
    this.bob += (Math.min(1, p.speed * 0.21) - this.bob) * blend
    this.sprintBlend += ((p.mobile ? Math.min(p.speed / 6.5, 1) : 0) - this.sprintBlend) * blend
    const profile = feedback[p.gear.marker]
    const age = g.seconds - p.fired
    // Preserve the existing camera response. Only the secondary rig varies by kit.
    const recoil = clamp(1 - age / .095, 0, 1)
    const t = T.MathUtils.lerp(p.previousStride, p.stride, p.alive ? alpha : 1) * 2.64,
      run = this.sprintBlend,
      r = motion * this.bob
    const roll =
      -p.lean * 0.105 +
      motion * ((p.pose === 'Slide' ? -0.095 : p.pose === 'Dive' ? 0.11 : 0) + r * Math.sin(t) * 0.009)
    let fov: number
    if (cap && cap.mode === 'free') {
      camera.up.set(0, 1, 0)
      camera.position.set(cap.x, cap.y, cap.z)
      camera.rotation.set(cap.pitch, -cap.yaw, 0, 'YXZ')
      fov = cap.fov
    } else if (cap && cap.mode === 'orbit') {
      camera.up.set(0, 1, 0)
      if (cap.autoOrbit) cap.orbitAngle += dt * 0.12
      camera.position.set(
        clamp(p.x + Math.sin(cap.orbitAngle) * cap.orbitRadius, -17, 17),
        cap.orbitHeight,
        clamp(p.z + Math.cos(cap.orbitAngle) * cap.orbitRadius, -25, 25),
      )
      // Rise above intervening cover instead of filming from inside a bunker.
      while (camera.position.y < 11 && !clear(g.field, camera.position, p.eye, .05))
        camera.position.y += .5
      camera.lookAt(p.x, 1.0, p.z)
      fov = cap.fov
    } else if (sideline) {
      camera.up.set(0, 1, 0)
      if (this.actor !== id) this.rail = p.x > 0 ? -1 : 1
      if (p.x * this.rail > 12) this.rail *= -1
      camera.position.set(p.x + this.rail * 4.8, 3.25, clamp(p.z + 3.7 * p.dir, -24, 24))
      // Rise above an intervening bag instead of tracking through its fabric.
      while (camera.position.y < 9 && !clear(g.field, camera.position, p.eye, .05))
        camera.position.y += .5
      this.railHeight += (camera.position.y - this.railHeight) * (this.actor !== id ? 1 : blend)
      camera.position.y = this.railHeight
      camera.lookAt(p.x, .72, p.z - .86 * p.dir)
      fov = 40
    } else if (top) {
      fov = 62
      const review = replayAngle === 2
      const offset = review ? 5.35 : 0
      camera.position.set(0, Math.max(review ? 62 : 56, 40 / camera.aspect), offset + .01)
      camera.up.set(0, 0, -1)
      camera.lookAt(0, 0, offset)
    } else {
      camera.up.set(0, 1, 0)
      // Vertical stage narrows the horizontal view; widen vertical FOV to compensate.
      const baseFov = cap ? Math.min(98, s.fov + 16) : s.fov
      fov = baseFov - this.zoom * 18 + run * 4 * motion + Math.max(0, 1.33 - camera.aspect) * 10
      const prev = p.previousCenters[0]
      camera.position.set(p.eye.x, p.eye.y, p.eye.z)
      if (p.alive && alpha < 1)
        camera.position.lerp(this.axis.set(prev.x, prev.y, prev.z), 1 - alpha)
      camera.position.y += Math.sin(t * 2) * .014 * r
      camera.rotation.set(p.pitch + 0.002 * recoil * motion, -p.yaw, roll, 'YXZ')
    }
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    let cheer = 0
    for (const out of g.players) if (!out.alive && g.seconds >= out.outTime)
      cheer = Math.max(cheer, Math.exp(-1.7 * (g.seconds - out.outTime)))
    this.venue(camera, top, s.quality, motion * total, cheer)
    this.tags = []
    const fpView = !top && !sideline && !capFree
    for (const runner of g.players) {
      const near = s.quality === 2 && !top && (runner.x - camera.position.x) ** 2 +
        (runner.z - camera.position.z) ** 2 < 60
      const hidden = fpView && runner === p
      if (!this.vale?.show(runner, hidden, g.seconds, alpha))
        this.crew[runner.id].update(runner, hidden, g.seconds, runner.alive ? alpha : 1, near)
      if (cap && !this.captureHud) continue
      if (!runner.alive || (!top && !capFree && (runner === p || runner.side !== p.side))) continue
      const { x, y, z } = runner.eye
      if (!top && !clear(g.field, p.eye, runner.eye)) continue
      const v = this.axis.set(x, y + 0.37, z).project(camera)
      if (v.z >= 1 || v.z < 0 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue
      this.tags.push({
        id: runner.id,
        text: runner.athlete.name,
        x: (v.x + 1) * 50,
        y: (1 - v.y) * 50,
        side: runner.side,
      })
    }
    // A short-lived waypoint connects the drawn route to the same bunker in 3D.
    if (!g.spec.watch && id === g.control && p.alive && !g.practice && !g.range && g.seconds < 3.5 && !(cap && !this.captureHud)) {
      const b = g.field[g.spec.routes[0]]
      const v = this.axis.set(b.x, b.h + 0.28, b.z).project(camera)
      if (v.z < 1 && v.z > 0 && Math.abs(v.x) < 1 && (Math.abs(v.x) > 0.2 || Math.abs(v.y) > 0.19)) {
        this.tags.push({ id: -1, text: b.name, x: (v.x + 1) * 50, y: (1 - v.y) * 50, side: 2 })
      }
    }
    const call = g.orders[0]
    if (call && !g.spec.watch && id === g.control && p.alive && call.type !== 'hold' && g.seconds - call.at < 2.8 && !(cap && !this.captureHud)) {
      const v = this.axis.set(call.x, 1.5, call.z).project(camera)
      if (v.z < 1 && v.z > 0 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1)
        this.tags.push({ id: -2, text: call.type === 'push' ? 'Push' : 'Watch', side: 3,
          x: (v.x + 1) * 50, y: Math.min(39, (1 - v.y) * 50) })
    }
    if (g.range && this.rangeTargets.length) {
      for (let i = 0; i < g.targets.length; i++) {
        const rt = g.targets[i],
          mesh = this.rangeTargets[i]
        if (!mesh) continue
        mesh.group.position.x = rt.x
        const kick = clamp(1 - (g.seconds - rt.hitAt) / 0.28, 0, 1)
        mesh.head.rotation.x = -kick * kick * 0.45
      }
    }
    // The first-person barrel depends on the finished recoil and hand transforms.
    const deferWorld = this.vale && fpView && p.alive
    if (!deferWorld) this.paint(g, (1 - alpha) * DT)
    const gfx = this.renderer
    gfx.info.reset()
    gfx.clear()
    if (!deferWorld) gfx.render(this.scene, camera)
    if (!top && !sideline && !capFree && p.alive) {
      // Spectators and range hot-swaps see the kit belonging to this player, including its cycle animation.
      if (this.kitOwner !== id || this.kitMarker !== p.gear.marker) {
        this.kitFallback?.dispose()
        this.rigScene.remove(this.model)
        disposeScene(this.model)
        this.model = marker(p.gear, true, id === 0 ? g.spec.style?.finish : undefined)
        this.rigScene.add(this.model)
        this.slide = this.model.getObjectByName('stroke')
        this.trigger = triggerPose(this.model)
        this.support = this.model.getObjectByName('support glove')!
        this.kitOwner = id
        this.kitMarker = p.gear.marker
        this.flip = p.hand
        this.hand = 0
        if (this.software) {
          this.kitFallback = softwareMaterials(this.rigScene)
          this.kitFallback.useFast(this.quality !== 2)
        }
      }
      const stroke = p.stroke
      // A slow frame can contain several ticks. Show the latest impulse once
      // even if that whole pulse fell between visible frames. Seeking is absolute.
      const fresh = replayAngle < 0 && this.actor === id && p.fired !== this.lastShot && age <= dt + DT
      this.lastShot = p.fired
      const sample = fresh && age > profile.recovery * .55 ? profile.recovery * .24 : age
      // Focus reduces view travel. The articulated part still completes its pose.
      const action = motion * shotPulse(profile, sample)
      const pulse = action * (1 - this.zoom * .31)
      const weight = profile.weight
      this.trigger?.(action)
      if (this.slide) this.slide.position.z = stroke * .084
      // Ease the kit into shade beneath cover. Only the secondary camera's model lags a turn.
      const lit = clear(g.field, p.eye, this.sunPoint.copy(camera.position).addScaledVector(sunlight, 9)) ? 1 : .08
      const changed = this.actor !== id || this.hand === 0
      this.keyVisibility += (lit - this.keyVisibility) * (changed ? 1 : blend)
      const gain = motion && !changed ? Math.exp(-dt * 12 / weight) : 0
      this.driftX = gain * clamp(this.driftX + (p.yaw - this.lastYaw) * .11, -.026, .026)
      this.driftY = gain * clamp(this.driftY + (p.pitch - this.lastPitch) * .09, -.021, .021)
      // Critically damped response to starting, braking and the weight transfer at foot contact.
      if (changed || !motion) this.shiftRate = this.loadShift = 0
      else {
        const spring = 18 / weight, decay = Math.exp(-spring * dt)
        this.shiftRate += (p.speed - this.lastSpeed) * .1
        const v = this.shiftRate + spring * this.loadShift
        this.loadShift = (this.loadShift + v * dt) * decay
        this.shiftRate = (this.shiftRate - spring * v * dt) * decay
      }
      this.lastSpeed = p.speed
      this.lastYaw = p.yaw
      this.lastPitch = p.pitch
      this.actor = id
      const progress = 1 - p.reload / p.loader.seconds
      const reload = reloadPose(progress)
      const reach = reloadReach(progress) * motion
      this.support.position.set(-.075 * reach, -.19 * reach, .084 * reach)
      this.support.rotation.set(.24 * reach, 0, -.18 * reach)
      this.flip = p.replayHand ?? advanceHand(this.flip, p.hand, dt)
      this.tilt += (run + reload + (g.phase === 'ready' ? 0.58 : 0) - this.tilt) * blend
      const side = Math.sign(this.flip) || p.hand
      if (this.hand !== side) {
        this.hand = side
        this.model.getObjectByName('livery')!.scale.x = side
      }
      const switchDrop = 1 - this.flip * this.flip,
        rest = motion * Math.sin(total * 2.18) * 0.003
      const x = (0.328 - 0.104 * this.zoom) * Math.min(1, 0.66 * this.view.aspect) + Math.sin(t) * 0.016 * r
      this.model.scale.x = side
      this.model.position.set(
        x * side - this.driftX,
        -0.278 - this.driftY - .024 * stroke * motion +
          rest +
          (Math.cos(t * 2 - .54) * .009 - Math.max(0, Math.cos(t * 2)) ** 5 * .008) * r -
          this.loadShift +
          0.07 * this.zoom -
          0.075 * this.tilt -
          0.22 * switchDrop,
        -0.619 + this.loadShift * 1.7 + profile.travel * pulse + 0.017 * r * Math.cos(t),
      )
      this.model.rotation.set(
        0.176 - this.loadShift * 2.3 - .047 * stroke * motion + profile.lift * pulse - 0.24 * this.tilt + reload * 0.45,
        (0.339 - 0.107 * this.zoom + this.tilt * 0.49) * side,
        (-0.245 - this.zoom * 0.09 + Math.sin(t) * r * 0.048 - p.lean * side * 0.12 + reload * .84 + .009 * pulse + .085 * motion * switchDrop) * side,
        'YXZ',
      )
      this.lightView(camera, this.keyVisibility)
      if (this.vale) {
        this.vale.mount()
        this.paint(g, (1 - alpha) * DT, id)
        gfx.render(this.scene, camera)
      }
      gfx.clearDepth()
      gfx.render(this.rigScene, this.view)
    } else this.actor = sideline ? id : -1
    this.calls = gfx.info.render.calls
    this.triangles = gfx.info.render.triangles
  }
  dispose() {
    this.ro?.disconnect()
    this.fallback?.dispose()
    this.kitFallback?.dispose()
    releaseShared(this.scene)
    releaseShared(this.rigScene)
    disposeScene(this.scene)
    disposeScene(this.rigScene)
    this.probe.dispose()
    this.renderer.dispose()
    // Free the GL context slot immediately; iOS caps live contexts and a
    // lingering disposed-but-not-lost context starves the next match.
    try {
      this.renderer.forceContextLoss()
    } catch {
      /* already lost */
    }
  }
}

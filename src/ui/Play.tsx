import { useEffect, useRef, useState } from 'react'
import { RefreshCcw } from 'lucide-react'
import type { Arena } from '../arena/Arena'
import { VANGUARD } from '../sim/content'
import { loadArena, loadReplay } from '../arena/lazy'
import { pulse } from '../pulse'
import { recordRendererFailure, rendererFailure } from '../arena/glprobe'
import { alphaEnabled, copyDiagnostics, track, trackError, trackPerf } from '../alpha/telemetry'
import { FeedbackPanel } from '../alpha/FeedbackPanel'
import { unlocked } from '../sim/styles'
import { applyResult, CupResolution, reward, type Save } from '../sim/career'
import { recordDaily } from '../sim/daily'
import { loadDaily, saveDaily } from './dailyStore'
import { DT, FIELD, FIRE_MODE_LABELS, MARKERS, ROUTES, TEAM, VARIANTS, wrap, type MatchSpec } from '../sim/content'
import { keyLabel } from '../sim/controls'
import { Match } from '../sim/match'
import { Input } from '../input'
import { sound } from '../sound'
import { Action, Guide, Overlay, SettingsPanel, Title, useNavigation } from './Menu'
import {
  HUD,
  Result,
  TAG_POOL,
  clock,
  createFastHud,
  type Back,
  type BoardSide,
  type FastHud,
  type HudSnap,
  type ResultSnap,
} from './Hud'
import { PointTape } from '../sim/replay'
import { SCENARIOS, stageScenario, type CaptureCamMode, type CaptureConfig, type CaptureScenario } from '../capture'
import './play.css'

// Replay drags in Three for its camera maths and is only used after a point, so
// it loads on demand instead of sitting in the menu's startup budget. Keep the
// retry local so a transient replay-chunk failure never replaces the match UI.
function ReplayView({
  tape,
  arena,
  settings,
  close,
  point,
}: {
  tape: PointTape
  arena: Arena
  settings: Save['settings']
  close: () => void
  point: number
}) {
  const [state, setState] = useState<{
    Comp: Awaited<ReturnType<typeof loadReplay>> | null
    error: string | null
    attempt: number
  }>({ Comp: null, error: null, attempt: 0 })
  useEffect(() => {
    let cancelled = false
    setState((current) => ({ ...current, error: null }))
    loadReplay().then(
      (Comp) => {
        if (!cancelled) setState((current) => ({ ...current, Comp, error: null }))
      },
      (error) => {
        if (!cancelled) {
          setState((current) => ({
            ...current,
            error: error instanceof Error ? error.message : String(error),
          }))
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [state.attempt])
  if (state.Comp) {
    const Replay = state.Comp
    return <Replay tape={tape} arena={arena} settings={settings} close={close} point={point} />
  }
  if (state.error) {
    return (
      <div className="loading" role="alert" style={{ flexDirection: 'column', padding: 24, textAlign: 'center' }}>
        <span>Could not load the replay: {state.error}</span>
        <button
          className="action"
          data-nav
          autoFocus
          onClick={() => setState((current) => ({ ...current, error: null, attempt: current.attempt + 1 }))}
        >
          Retry
        </button>
        <button className="text-button" data-nav onClick={close}>
          Back
        </button>
      </div>
    )
  }
  return (
    <div className="loading">
      <RefreshCcw />
      Loading replay
    </div>
  )
}

type Layer = '' | 'pause' | 'quit' | 'settings' | 'guide' | 'point' | 'final' | 'error' | 'replay' | 'feedback'
interface Props {
  save: Save
  update: (s: Save) => void
  spec: MatchSpec
  exit: (page: Back) => void
  capture?: CaptureConfig | null
}
export function Play({ save, update, spec, exit, capture }: Props) {
  const cap = capture ?? null
  const canvas = useRef<HTMLCanvasElement>(null)
  const arena = useRef<Arena | undefined>(undefined),
    input = useRef<Input | undefined>(undefined)
  const suppressLost = useRef(false)
  const [diagCopied, setDiagCopied] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [game] = useState(() => new Match({ ...spec }))
  const [tape] = useState(() => (game.practice || game.range ? null : new PointTape(spec)))
  const [layer, setLayer] = useState<Layer>(''),
    layerRef = useRef<Layer>('')
  const [plan, setPlan] = useState(spec.routes.join() === ROUTES[spec.plan].join() ? spec.plan : 4)
  const view = useRef(0)
  const [snap, setSnap] = useState<HudSnap | null>(null)
  const [result, setResult] = useState<ResultSnap | null>(null)
  const snapSig = useRef('')
  const [cup] = useState(() => CupResolution.schedule(save, game))
  const fastRef = useRef<FastHud | null>(null)
  if (!fastRef.current) fastRef.current = createFastHud()
  const saved = useRef(save)
  saved.current = save
  const matchStarted = useRef(false)
  // Capture-mode filming state (only used when ?capture=1; see src/capture.ts).
  const capState = useRef({
    hud: cap?.hud ?? false,
    panel: true,
    cam: (cap?.cam ?? 'fp') as CaptureCamMode,
    scale: 1,
    frozen: false,
    scenario: (cap?.scenario ?? 'breakout') as CaptureScenario,
    seed: cap?.seed ?? 0,
    free: { x: 0, y: 2.4, z: 24, yaw: 0, pitch: -0.08, fov: 55 },
    vel: { x: 0, y: 0, z: 0 },
    orbit: { angle: 2.4, radius: 7, height: 2.6, auto: true },
    announced: false,
  })
  const [, bumpCapUi] = useState(0)
  const staged = useRef(false)
  if (cap && !staged.current) {
    staged.current = true
    capState.current.seed = stageScenario(game, cap.scenario, cap.seed)
  }
  function show(m: Layer) {
    if (m === 'replay') track('replay_open', { point: game.number, camera: view.current })
    layerRef.current = m
    setLayer(m)
    input.current?.reset()
    if (m && document.pointerLockElement) document.exitPointerLock()
    if (!m && !spec.watch && game.players[game.control].alive) input.current?.capture()
    sound.mode(!!m && !['final', 'point', 'replay'].includes(m))
  }
  function next() {
    game.setRoutes(plan === 4 ? spec.routes : [...ROUTES[plan]])
    tape?.reset()
    game.prepare()
    view.current = 0
    arena.current?.reset()
    show('')
  }
  function cycle(delta: number) {
    const list = game.players.filter((p) => p.alive && (spec.watch || !p.side)).map((p) => p.id)
    if (spec.watch) list.push(10)
    if (!list.length) return
    const index = list.indexOf(view.current)
    view.current = list[index === -1 ? 0 : wrap(index + delta, list.length)]
  }
  function takeover() {
    if (game.takeover(view.current)) {
      input.current?.capture()
    }
  }
  function rangeMarkerStep(delta: number) {
    if (!game.range) return
    game.setMarker(game.players[0].gear.marker + delta)
  }
  function rangeReset() {
    if (!game.range) return
    game.resetRange()
    arena.current?.reset()
  }
  function back() {
    if (layer === 'pause') show('')
    else if (layer === 'replay') show(game.phase === 'final' ? 'final' : 'point')
    else if (layer === 'point') next()
    else if (layer === 'final' || layer === 'error') exit(spec.mode === 'cup' ? 'cup' : 'home')
    else if (layer) show('pause')
  }
  useNavigation(layer, back, () => {
    if (layer === 'pause' || layer === 'settings') show('guide')
  })
  function boardSides(): BoardSide[] {
    return [0, 1].map((side) => ({
      team: side ? game.spec.away : game.spec.home,
      name: TEAM[side ? game.spec.away : game.spec.home],
      score: game.score[side],
      rows: game.players
        .filter((p) => p.side === side)
        .map((p) => ({
          id: p.id,
          name: p.athlete.name,
          alive: p.alive,
          tags: game.stats[p.id].tags,
          outs: game.stats[p.id].outs,
          shots: game.stats[p.id].shots,
          hl: p.id === game.control,
        })),
    }))
  }
  function buildSnap(boardOpen: boolean): HudSnap {
    const overhead = view.current === 10,
      viewId = overhead ? 0 : view.current
    const actor = game.players[game.control],
      p = game.players[viewId],
      t = game.seconds,
      spec = game.spec,
      ready = game.phase === 'ready'
    const watching = spec.watch || !actor.alive
    const tagged = !spec.watch && !actor.alive && t - actor.outTime < 1.2
    const hit = !spec.watch && game.lastTag >= 0 && t - game.lastTag < 0.32
    const b = saved.current.settings.binds
    const canTakeover =
      !spec.watch &&
      !game.practice &&
      !game.range &&
      !actor.alive &&
      !overhead &&
      p.side === 0 &&
      p.alive
    return {
      focus: p.focus,
      showPause: !document.pointerLockElement,
      ready,
      count: Math.max(1, Math.ceil(game.countdown)),
      countKey: Math.ceil(game.countdown),
      countText: spec.watch
        ? 'Broadcast'
        : game.practice
          ? 'Tag the moving targets'
          : `Your route: ${game.field[spec.routes[0]].name}`,
      go: !ready && !game.range && t < 0.76,
      fieldName: [FIELD[spec.field], spec.variant && VARIANTS[spec.variant].name].filter(Boolean).join(' / '),
      practice: game.practice,
      range: game.range,
      rangeHits: game.rangeHits,
      rangeShots: game.stats[0].shots,
      rangeDist: game.lastRangeDist,
      rangeMarker: MARKERS[game.players[0].gear.marker].name,
      bannerClock: clock(Math.ceil(game.remaining)),
      bannerPoint: game.number,
      bannerTags: game.stats[game.control].tags,
      bannerTeams: [0, 1].map((side) => ({
        team: side ? spec.away : spec.home,
        name: TEAM[side ? spec.away : spec.home],
        score: game.score[side],
        live: game.live[side],
      })),
      hit,
      tagged,
      hitBy: game.players[actor.taggedBy]?.athlete.name ?? null,
      feed: game.feed
        .filter((e) => t - e.at < 4.2)
        .map((e) => ({
          key: `${e.out}-${e.at}`,
          byName: game.players[e.by].athlete.name,
          bySide: game.players[e.by].side,
          outName: game.players[e.out].athlete.name,
          outSide: game.players[e.out].side,
        })),
      radio: game.radio
        .filter((r) => t - r.at < 3.25)
        .map((r, i) => ({ key: `${r.at}-${i}`, speaker: r.speaker, message: r.message })),
      watching,
      canTakeover,
      takeoverKey: keyLabel(b.takeover),
      fireModeKey: keyLabel(b.fireMode),
      controlledName: !spec.watch && actor.alive && game.control !== 0 ? actor.athlete.name : null,
      viewedName: overhead ? 'Field view' : p.athlete.name,
      tip: !watching && !ready && !game.range && t < 6 && !game.stats[game.control].shots,
      tipText: `${keyLabel(b.sprint)} Sprint / ${keyLabel(b.leanLeft)} ${keyLabel(b.leanRight)} Snap / ${keyLabel(b.fireMode)} Fire mode / ${keyLabel(b.callMark)} Call lane`,
      overhead,
      board: boardOpen && !game.practice && !game.range ? boardSides() : null,
    }
  }
  function buildResult(): ResultSnap {
    const g = game,
      final = g.phase === 'final',
      cup = g.spec.mode === 'cup',
      watching = g.spec.watch
    const outcome = watching
      ? `${TEAM[g.winner ? g.spec.away : 0]} ${final ? 'win' : 'score'}`
      : final
        ? g.winner === 0
          ? 'Victory'
          : 'Defeat'
        : g.winner === 0
          ? 'Point won'
          : 'Point lost'
    const stat = g.stats[0]
    return {
      final,
      cup,
      watching,
      practice: g.practice,
      over: g.practice
        ? 'Practice'
        : g.spec.mode === 'daily'
          ? `Daily Breakout / ${final ? 'Full time' : `Point ${g.number}`}`
          : `${g.reason} / ${final ? 'Full time' : `Point ${g.number}`}`,
      title: g.practice ? 'Drill complete' : outcome,
      board: g.practice ? null : boardSides(),
      tags: stat.tags,
      shots: stat.shots,
      accuracy: stat.shots ? Math.round((stat.tags * 100) / stat.shots) : 0,
      rewardXp: reward(g.outcome(), 0),
      duration: clock(g.duration),
    }
  }
  function writeFast() {
    const f = fastRef.current
    if (!f) return
    const overhead = view.current === 10,
      viewId = overhead ? 0 : view.current
    const p = game.players[viewId]
    if (!p) return
    const tags = arena.current?.tags ?? []
    for (let i = 0; i < TAG_POOL; i++) {
      const node = f.tags[i]
      if (!node) continue
      const tag = tags[i]
      if (!tag) {
        if (node.style.display !== 'none') node.style.display = 'none'
        continue
      }
      const text = overhead
        ? game.phase === 'ready' || game.seconds < 1 || tag.id < 0
          ? ''
          : String(game.players[tag.id]?.athlete.number ?? '')
        : tag.text
      const cls = `field-label side-${tag.side}${overhead ? ' aerial' : ''}`
      if (node.className !== cls) node.className = cls
      const span = f.tagText[i]
      if (span && span.textContent !== text) span.textContent = text
      const left = `${tag.x}%`,
        top = `${tag.y}%`
      if (node.style.left !== left) node.style.left = left
      if (node.style.top !== top) node.style.top = top
      if (node.style.display !== 'flex') node.style.display = 'flex'
    }
    const text = (el: HTMLElement | null, v: string) => {
      if (el && el.textContent !== v) el.textContent = v
    }
    const width = (el: HTMLElement | null, v: string) => {
      if (el && el.style.width !== v) el.style.width = v
    }
    if (f.incoming) {
      const o = !overhead && p.danger > 0.4 ? String(p.danger * 0.65) : '0'
      if (f.incoming.style.opacity !== o) f.incoming.style.opacity = o
    }
    if (f.cross) {
      const gap = Math.round(4 + p.scatter * 615 + p.stroke * 5)
      f.cross.style.setProperty('--gap', gap + 'px')
      f.cross.dataset.busy = String(!p.balls || p.needsPump || !!p.reload || !!(p.marker.pump && p.cooldown))
    }
    text(f.pose, p.pose)
    text(f.hand, p.hand === 1 ? 'RH' : 'LH')
    width(f.stamina, `${100 * p.stamina}%`)
    text(f.marker, MARKERS[p.gear.marker].name)
    text(f.fireMode, p.marker.pump ? 'Pump' : FIRE_MODE_LABELS[p.fireMode])
    text(f.balls, String(p.balls))
    if (f.balls) {
      const c = p.balls <= Math.min(23, p.capacity * .2) ? 'low' : ''
      if (f.balls.className !== c) f.balls.className = c
    }
    text(f.loader, ` / ${p.capacity}`)
    f.pods.forEach((el, i) => {
      if (el) {
        el.style.display = p.limit ? 'none' : ''
        const v = String(i < p.pods)
        if (el.dataset.full !== v) el.dataset.full = v
      }
    })
    text(
      f.podsText,
      game.practice || game.range ? 'Unlimited' : p.limit ? VARIANTS[game.spec.variant].name : `${p.pods} pods`,
    )
    if (f.reloadBox) {
      const b = saved.current.settings.binds
      const cycling = !!p.marker.pump && !!p.cooldown
      const prompt = p.reload
        ? 'Reloading'
        : !p.balls
          ? p.pods
            ? `${keyLabel(b.reload)} / X   Reload`
            : 'Out of paint'
          : cycling
            ? 'Cycling'
            : p.needsPump
              ? `Pump  ·  ${keyLabel(b.pump)} / Middle click / D-pad right`
              : p.marker.pump && p.triggerDown
                ? 'Release fire'
                : ''
      const showR = !!prompt && ((!game.spec.watch && p.id === game.control) || !!p.reload || cycling)
      const d = showR ? 'block' : 'none'
      if (f.reloadBox.style.display !== d) f.reloadBox.style.display = d
      if (showR) {
        text(f.reloadText, prompt)
        if (f.reloadMeter) {
          const md = p.reload || cycling ? 'block' : 'none'
          if (f.reloadMeter.style.display !== md) f.reloadMeter.style.display = md
        }
        if (cycling) width(f.reloadBar, `${100 * (1 - p.cooldown / p.marker.interval)}%`)
        else if (p.reload) width(f.reloadBar, `${100 * (1 - p.reload / p.loader.seconds)}%`)
      }
    }
  }
  useEffect(() => {
    if (cap || layer !== 'point' || !spec.watch) return
    const timer = window.setTimeout(next, 4300)
    return () => clearTimeout(timer)
  }, [layer])
  useEffect(() => {
    const surface = canvas.current!,
      controller = new Input(surface)
    surface.dataset.seed = String(game.spec.seed)
    input.current = controller
    let cancelled = false,
      frame = 0,
      prev = 0,
      accumulator = 0,
      total = 0,
      lastHud = -1,
      lastPanel = -1,
      soundAt = cap ? 0 : 4,
      locked = false,
      perfAt = 30,
      frameTimes: number[] = []
    const pause = () => {
      if (cap) return // filming: blur / pointer-lock loss must not pause a take
      if (!layerRef.current) show('pause')
    }
    const lock = () => {
      const now = document.pointerLockElement === surface
      if (locked && !now && game.players[game.control].alive && !spec.watch) pause()
      locked = now
    }
    const stop = (e: Event) => {
      e.preventDefault()
      if (suppressLost.current) {
        suppressLost.current = false
        return
      }
      recordRendererFailure('contextlost', 'WebGL context lost (OS/GPU memory pressure)')
      trackError(new Error('WebGL context lost'), 'play')
      show('error')
    }
    const restored = () => {
      // Automatic recovery: rebuild the arena from scratch on the restored context.
      if (layerRef.current !== 'error') return
      suppressLost.current = true
      try {
        arena.current?.dispose()
      } catch {
        /* already gone */
      }
      arena.current = undefined
      show('')
    }
    window.addEventListener('blur', pause)
    document.addEventListener('pointerlockchange', lock)
    surface.addEventListener('webglcontextlost', stop)
    surface.addEventListener('webglcontextrestored', restored)
    const tick = (now: number) => {
      if (!arena.current) {
        try {
          arena.current = new ArenaClass!(surface, game, saved.current.settings)
        } catch (error) {
          recordRendererFailure('arena-construction', error)
          trackError(error, 'play.arena-create')
          show('error')
          return
        }
      }
      const world = arena.current
      const dt = prev ? Math.min(0.15, (now - prev) * 0.001) : 0
      prev = now
      frame = requestAnimationFrame(tick)
      if (dt > 0 && !layerRef.current) {
        frameTimes.push(dt * 1000)
        if (frameTimes.length > 240) frameTimes.shift()
      }
      if (!layerRef.current && total >= perfAt && frameTimes.length > 20) {
        perfAt = total + 30
        const sorted = [...frameTimes].sort((a, b) => a - b)
        const avg = sorted.reduce((sum, value) => sum + value, 0) / sorted.length
        trackPerf({
          fps: Math.round(1000 / avg),
          p50: Math.round(sorted[Math.floor(sorted.length * 0.5)] * 10) / 10,
          p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] * 10) / 10,
          drawCalls: world.calls,
          triangles: world.triangles,
          buildMs: Math.round(world.buildMs),
          mode: spec.mode,
        })
      }
      if (layerRef.current) {
        controller.reset()
        return
      }
      // Simulate the other fixture during this one. A single save at the whistle
      // includes both scores even when the results screen is dismissed immediately.
      if (cup && !cup.done) cup.step(game.phase === 'ready' ? 1.5 : .7)
      const actor = game.players[game.control]
      controller.allowCapture = cap ? true : !spec.watch && actor.alive
      controller.poll()
      const keys = controller.tapped
      if (cap) {
        const cs = capState.current
        const stage = (id: CaptureScenario) => {
          cs.scenario = id
          cs.announced = false
          cs.seed = stageScenario(game, id, cap.seed)
          tape?.reset()
          world.reset()
          view.current = 0
          accumulator = 0
          soundAt = 0
          if (layerRef.current) show('')
          bumpCapUi((n) => n + 1)
        }
        for (const sc of SCENARIOS)
          if (keys.has(`Digit${sc.key}`)) { stage(sc.id); keys.delete(`Digit${sc.key}`) }
        if (keys.has('KeyN')) {
          keys.delete('KeyN')
          if (game.phase === 'final') stage(cs.scenario)
          else { cs.announced = false; game.prepare(); tape?.reset(); world.reset(); view.current = 0; accumulator = 0; soundAt = 4 }
          bumpCapUi((n) => n + 1)
        }
        if (keys.has('KeyH')) { cs.hud = !cs.hud; keys.delete('KeyH'); bumpCapUi((n) => n + 1) }
        if (keys.has('Backquote')) { cs.panel = !cs.panel; keys.delete('Backquote'); bumpCapUi((n) => n + 1) }
        if (keys.has('KeyT')) {
          cs.scale = cs.scale === 1 ? 0.5 : cs.scale === 0.5 ? 0.25 : 1
          keys.delete('KeyT'); bumpCapUi((n) => n + 1)
        }
        if (keys.has('Space')) { cs.frozen = !cs.frozen; keys.delete('Space'); bumpCapUi((n) => n + 1) }
        if (keys.has('KeyF')) {
          keys.delete('KeyF')
          if (cs.cam === 'free') cs.cam = 'fp'
          else {
            const p = game.players[view.current === 10 ? 0 : view.current]
            cs.free = { ...cs.free, x: p.eye.x, y: p.eye.y + 0.4, z: p.eye.z, yaw: p.yaw, pitch: p.pitch }
            cs.vel = { x: 0, y: 0, z: 0 }
            cs.cam = 'free'
          }
          bumpCapUi((n) => n + 1)
        }
        if (keys.has('KeyO')) { cs.cam = cs.cam === 'orbit' ? 'fp' : 'orbit'; keys.delete('KeyO'); bumpCapUi((n) => n + 1) }
        if (keys.has('KeyR')) { cs.orbit.auto = !cs.orbit.auto; keys.delete('KeyR'); bumpCapUi((n) => n + 1) }
        if (keys.has('BracketLeft')) { cs.orbit.radius = Math.max(2.5, cs.orbit.radius - 1); keys.delete('BracketLeft') }
        if (keys.has('BracketRight')) { cs.orbit.radius = Math.min(20, cs.orbit.radius + 1); keys.delete('BracketRight') }
        if (keys.has('Semicolon')) { cs.orbit.height = Math.max(0.6, cs.orbit.height - 0.5); keys.delete('Semicolon') }
        if (keys.has('Quote')) { cs.orbit.height = Math.min(14, cs.orbit.height + 0.5); keys.delete('Quote') }
        if (keys.has('Comma')) { cs.free.fov = Math.max(30, cs.free.fov - 2); keys.delete('Comma') }
        if (keys.has('Period')) { cs.free.fov = Math.min(100, cs.free.fov + 2); keys.delete('Period') }
        if (cs.cam === 'free') {
          cs.free.yaw += controller.mx * 0.0022
          cs.free.pitch = Math.max(-1.45, Math.min(1.45, cs.free.pitch - controller.my * 0.0022))
          controller.mx = controller.my = 0
          const held = controller.held
          const speed = held.has('ShiftLeft') || held.has('ShiftRight') ? 14 : 5
          const f = (+held.has('KeyW') - +held.has('KeyS')) * speed
          const r = (+held.has('KeyD') - +held.has('KeyA')) * speed
          const u = (+held.has('KeyE') - +held.has('KeyQ')) * speed
          const sn = Math.sin(cs.free.yaw), cn = Math.cos(cs.free.yaw)
          const k = 1 - Math.exp(-dt * 6)
          cs.vel.x += (f * sn + r * cn - cs.vel.x) * k
          cs.vel.z += (-f * cn + r * sn - cs.vel.z) * k
          cs.vel.y += (u - cs.vel.y) * k
          cs.free.x += cs.vel.x * dt
          cs.free.y = Math.max(0.25, cs.free.y + cs.vel.y * dt)
          cs.free.z += cs.vel.z * dt
        }
        world.capture = true
        world.captureHud = cs.hud
        world.captureCam.mode = cs.cam
        Object.assign(world.captureCam, cs.free)
        world.captureCam.orbitRadius = cs.orbit.radius
        world.captureCam.orbitHeight = cs.orbit.height
        world.captureCam.autoOrbit = cs.orbit.auto
        if (cs.panel && total - lastPanel > 0.25) { lastPanel = total; bumpCapUi((n) => n + 1) }
      }
      if (keys.has('Escape') || keys.has('KeyP')) {
        pause()
        return
      }
      const s = saved.current.settings
      if (game.range) {
        if (keys.has('BracketLeft')) {
          game.setMarker(game.players[0].gear.marker - 1)
          keys.delete('BracketLeft')
        }
        if (keys.has('BracketRight')) {
          game.setMarker(game.players[0].gear.marker + 1)
          keys.delete('BracketRight')
        }
        if (keys.has('KeyN')) {
          game.resetRange()
          world.reset()
          keys.delete('KeyN')
        }
      }
      if (spec.watch || !actor.alive) {
        const takeKey = s.binds.takeover
        if (!spec.watch && !game.practice && !game.range && (keys.has(takeKey) || controller.padTapped.has('Space'))) {
          if (game.takeover(view.current)) {
            controller.capture()
            keys.delete(takeKey)
            keys.delete('Space')
            controller.padTapped.delete('Space')
          }
        }
        if (keys.has('ArrowLeft')) cycle(-1)
        if (keys.has('ArrowRight') || keys.has('PadRight') || (spec.watch && keys.has('Space'))) cycle(1)
        keys.delete('ArrowLeft')
        keys.delete('ArrowRight')
        keys.delete('PadRight')
        keys.delete('Space')
        const current = game.players[view.current]
        if (current && !current.alive && game.seconds - current.outTime > 1.12) cycle(1)
      }
      const overhead = view.current === 10,
        id = overhead ? 0 : view.current
      total += dt
      accumulator = cap && capState.current.frozen ? 0 : accumulator + dt * (cap ? capState.current.scale : 1)
      if (game.phase === 'ready' && game.countdown > 2.8 && soundAt < 2) soundAt = 4
      while (accumulator >= DT) {
        const currentActor = game.players[game.control]
        const fresh = currentActor.alive
        game.step(cap && capState.current.cam !== 'fp' ? {} : controller.sample(s, DT))
        tape?.record(game)
        accumulator -= DT
        const competitive = !spec.watch && !game.practice && !game.range
        if (!matchStarted.current && competitive && game.phase === 'live') {
          matchStarted.current = true
          pulse('match_start')
          track('match_start', {
            mode: spec.mode,
            field: FIELD[spec.field],
            away: TEAM[spec.away],
            variant: spec.variant ? VARIANTS[spec.variant].name : 'standard',
            difficulty: spec.skill,
            race: spec.race,
            seed: spec.seed,
            daily: spec.daily ?? '',
          })
        }
        if (fresh && !currentActor.alive && document.pointerLockElement) document.exitPointerLock()
        const beat = Math.ceil(game.countdown)
        if (!game.range && beat !== soundAt) {
          soundAt = beat
          sound.horn(!beat)
        }
        for (const event of game.effects) {
          if (event.kind === 'paint') world.impact(event.hit, game.seconds)
          sound.effect(event, game.players, game.players[id].eye, game.players[id].yaw, id, game.field)
        }
        if (game.phase === 'point' || game.phase === 'final') {
          if (cap) {
            // Hold the moment for the camera; N or a scenario key moves on.
            if (!capState.current.announced) {
              capState.current.announced = true
              sound.point(game.winner === 0 || game.practice)
              bumpCapUi((n) => n + 1)
            }
            accumulator = 0
            break
          }
          sound.point(game.winner === 0 || game.practice)
          const outcome = game.outcome()
          if (!game.practice && !game.range) {
            track('point_end', {
              point: game.number,
              winner: outcome.winner,
              score: `${outcome.score[0]}-${outcome.score[1]}`,
              tags: outcome.stats[0].tags,
              shots: outcome.stats[0].shots,
              duration: Math.round(game.seconds * 10) / 10,
              reason: game.reason,
            })
          }
          const resultSnap = buildResult()
          setResult(resultSnap)
          show(game.phase)
          if (game.phase === 'final' && !game.practice && !spec.watch) {
            if (!game.range && matchStarted.current) {
              pulse('match_end')
              track('match_end', {
                mode: spec.mode,
                result: outcome.winner === 0 ? 'win' : 'loss',
                score: `${outcome.score[0]}-${outcome.score[1]}`,
                tags: outcome.stats[0].tags,
                shots: outcome.stats[0].shots,
                points: game.number,
                duration: Math.round(game.duration),
              })
            }
            const applied = applyResult(saved.current, game)
            if (__VALE6F__) {
              const names = unlocked(saved.current.xp[0], applied.xp[0])
              if (names.length) setResult({ ...resultSnap, unlocks: names })
            }
            if (cup && !cup.done) cup.step(Infinity)
            update(cup ? cup.finish(applied) : applied)
            if (spec.mode === 'cup') {
              track('cup_result', {
                away: TEAM[spec.away],
                result: outcome.winner === 0 ? 'win' : 'loss',
                score: `${outcome.score[0]}-${outcome.score[1]}`,
              })
            }
            if (game.spec.mode === 'daily' && game.spec.daily) {
              const o = outcome
              const nextDay = recordDaily(loadDaily(), {
                day: game.spec.daily,
                win: o.winner === 0,
                score: [o.score[0], o.score[1]],
                tags: o.stats[0].tags,
                shots: o.stats[0].shots,
                attempts: 1,
              })
              saveDaily(nextDay)
              track('daily_result', {
                day: game.spec.daily,
                win: o.winner === 0,
                score: `${o.score[0]}-${o.score[1]}`,
                tags: o.stats[0].tags,
                streak: nextDay.streak,
              })
            }
          }
          accumulator = 0
          break
        }
      }
      world.draw(game, s, id, overhead, dt, total, game.phase === 'live' && game.ticks ? accumulator / DT : 1)
      writeFast()
      if (total - lastHud > 0.024) {
        lastHud = total
        const next = buildSnap(!!controller.boardFor(s))
        const sig = JSON.stringify(next)
        if (sig !== snapSig.current) {
          snapSig.current = sig
          setSnap(next)
        }
        surface.dataset.phase = game.phase
        surface.dataset.time = String(game.seconds)
        surface.dataset.build = String(world.buildMs)
        surface.dataset.calls = String(world.calls)
        surface.dataset.triangles = String(world.triangles)
      }
    }
    // Load the 3D engine on demand (modular web build): the match screen shows
    // "Entering …" until the chunk resolves. A transient failure keeps Retry in
    // place; a confirmed deploy mismatch reloads once into the new HTML shell.
    let ArenaClass: typeof Arena | null = null
    setLoadError(null)
    loadArena(game.range || game.spec.gear.marker === VANGUARD)
      .then((Ctor) => {
        if (cancelled) return
        ArenaClass = Ctor
        sound.mode(false)
        if (!spec.watch) controller.capture()
        frame = requestAnimationFrame(tick)
      })
      .catch((error) => {
        if (cancelled) return
        trackError(error, 'play.arena-load')
        setLoadError(error instanceof Error ? error.message : String(error))
      })
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      window.removeEventListener('blur', pause)
      document.removeEventListener('pointerlockchange', lock)
      surface.removeEventListener('webglcontextlost', stop)
      surface.removeEventListener('webglcontextrestored', restored)
      if (document.pointerLockElement === surface) document.exitPointerLock()
      controller.destroy()
      arena.current?.dispose()
      arena.current = undefined
      sound.mode(true)
    }
  }, [game, spec, update, attempt])
  const leave = () => {
    if (game.range)
      track('range_end', { hits: game.rangeHits, shots: game.stats[0].shots })
    exit(spec.mode === 'cup' ? 'cup' : 'home')
  }
  function retryRenderer() {
    suppressLost.current = true
    try {
      arena.current?.dispose()
    } catch {
      /* already gone */
    }
    arena.current = undefined
    show('')
  }
  async function copyDiag() {
    setDiagCopied(await copyDiagnostics())
    setTimeout(() => setDiagCopied(false), 2500)
  }
  const cs = capState.current
  return (
    <div className={cap ? 'match-root capture' : 'match-root'}>
      <canvas ref={canvas} aria-label="First person speedball arena" />
      {cap && cs.panel && !layer && (
        <div className="capture-panel">
          <strong>Capture mode</strong>
          <span>
            {FIELD[spec.field]} · seed {cs.seed} · {SCENARIOS.find((x) => x.id === cs.scenario)?.label}
          </span>
          <span>
            {game.phase} · score {game.score[0]}-{game.score[1]} · live {game.live[0]}v{game.live[1]} ·{' '}
            {game.seconds.toFixed(1)}s
          </span>
          <span>
            Camera {cs.cam} · speed {cs.frozen ? 'FROZEN' : `${cs.scale}x`} · HUD {cs.hud ? 'on' : 'off'}
          </span>
          <span>1 Breakout · 2 Snap · 3 Run-through · 4 Point won · N Next point</span>
          <span>F Free cam (WASD + Q/E, mouse look) · O Orbit · R Auto-orbit</span>
          <span>[ ] Orbit distance · ; &apos; Orbit height · , . Lens</span>
          <span>T Slow motion · Space Freeze · H HUD · ` Hide panel</span>
          <span>Arrows switch player · Click field for mouse look · Esc Pause</span>
        </div>
      )}
      {!snap && (
        <div
          className="loading"
          role={loadError ? 'alert' : undefined}
          style={
            loadError
              ? { flexDirection: 'column', padding: 24, textAlign: 'center' }
              : undefined
          }
        >
          {loadError ? (
            <>
              <span>Could not load the field: {loadError}</span>
              <button
                className="action"
                data-nav
                autoFocus
                onClick={() => setAttempt((n) => n + 1)}
              >
                Retry
              </button>
            </>
          ) : (
            <>
              <RefreshCcw />
              Entering {FIELD[spec.field]}
            </>
          )}
        </div>
      )}
      {!layer && snap && (!cap || cs.hud) && (
        <HUD
          snap={snap}
          fast={fastRef.current!}
          commit={writeFast}
          cycle={cycle}
          takeover={takeover}
          rangeMarkerStep={rangeMarkerStep}
          rangeReset={rangeReset}
          pause={() => show('pause')}
        />
      )}
      {layer === 'replay' && tape && arena.current ? (
        <ReplayView
          tape={tape}
          arena={arena.current}
          settings={save.settings}
          close={back}
          point={game.number}
        />
      ) : layer === 'point' || layer === 'final' ? (
        result && <Result snap={result} leave={exit} next={next} plan={plan} setPlan={setPlan}
          replay={tape ? () => show('replay') : undefined} />
      ) : (
        layer && (
          <Overlay close={back} wide={layer === 'guide' || layer === 'feedback'}>
            {layer === 'feedback' ? (
              <FeedbackPanel close={back} />
            ) : layer === 'settings' ? (
              <SettingsPanel
                close={back}
                value={save.settings}
                update={(settings) => update({ ...save, settings })}
                help={() => show('guide')}
                save={save}
                replace={update}
              />
            ) : layer === 'guide' ? (
              <Guide
                close={back}
                value={save.settings}
                update={(settings) => update({ ...save, settings })}
              />
            ) : layer === 'pause' ? (
              <div className="pause-options stack">
                <Title over={game.range ? 'Target practice' : FIELD[spec.field]}>Paused</Title>
                <Action primary onClick={() => show('')}>
                  Resume
                </Action>
                <button className="text-button" data-nav onClick={() => show('guide')}>
                  Controls
                </button>
                <button className="text-button" data-nav onClick={() => show('settings')}>
                  Settings
                </button>
                {alphaEnabled() && (
                  <button
                    className="text-button"
                    data-nav
                    onClick={() => {
                      track('feedback_open', { from: 'pause' })
                      show('feedback')
                    }}
                  >
                    Send feedback
                  </button>
                )}
                <button
                  className="text-button"
                  data-nav
                  onClick={() => (game.range ? leave() : show('quit'))}
                >
                  {game.range ? 'Leave range' : 'Leave match'}
                </button>
              </div>
            ) : layer === 'error' ? (
              <>
                <Title over="Renderer">Field offline</Title>
                <p className="copy">
                  {(() => {
                    const f = rendererFailure()
                    if (f?.stage === 'contextlost')
                      return 'The graphics context was lost — usually memory pressure, or the system reclaiming the GPU. Retry rebuilds the field; your saved progress is kept.'
                    if (f?.stage === 'probe' || f?.stage === 'create')
                      return 'This browser or device could not create a WebGL 2 graphics context. Try a recent desktop browser with hardware acceleration enabled.'
                    return 'The 3D field could not start. Retry to try again, or copy the diagnostics below so we can see exactly what failed on your device.'
                  })()}
                </p>
                {rendererFailure() && <p className="copy hint">{rendererFailure()!.message}</p>}
                <div className="flex items-center gap-5">
                  <Action primary onClick={retryRenderer}>
                    Retry field
                  </Action>
                  <button className="text-button" data-nav onClick={copyDiag}>
                    {diagCopied ? 'Diagnostics copied' : 'Copy diagnostics'}
                  </button>
                  <button className="text-button" data-nav onClick={leave}>
                    Back
                  </button>
                </div>
                <p className="copy hint">
                  Diagnostics include browser, GPU and the failure reason above — no personal data.
                </p>
              </>
            ) : (
              <>
                <Title over="Confirm">Leave match?</Title>
                <p className="copy">This match will not count toward your record.</p>
                <div className="flex items-center gap-5">
                  <Action primary onClick={back}>
                    Stay
                  </Action>
                  <button className="text-button" data-nav onClick={leave}>
                    Leave
                  </button>
                </div>
              </>
            )}
          </Overlay>
        )
      )}
    </div>
  )
}

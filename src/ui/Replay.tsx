import { useEffect, useRef, useState } from 'react'
import { Vector3 } from 'three'
import { Camera, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react'
import type { Arena } from '../arena/Arena'
import type { Settings } from '../sim/career'
import { clamp, FIELD, wrap } from '../sim/content'
import type { PointTape } from '../sim/replay'
import { sound } from '../sound'
import './replay.css'

const angles = ['Sideline', 'Player view', 'Overhead']
const rates = [1, .5, .25]
const stamp = (s: number) => {
  const tenth = Math.round(s * 10)
  return Math.floor(tenth / 600) + ':' + ((tenth % 600) / 10).toFixed(1).padStart(4, '0')
}

// Keep the ten pick targets separate at the start box. Trails stay on the turf,
// with a short leader connecting a displaced number to its true position.
function callouts(arena: Arena) {
  const labels = arena.tags.map(tag => ({ ...tag, px: tag.x * arena.w / 100, py: tag.y * arena.h / 100 }))
  const separation = clamp(arena.w * .012, 14, 21) * 1.45
  for (let pass = 0; pass < 10; pass++) {
    let settled = true
    for (let j = 1; j < labels.length; j++) for (let i = 0; i < j; i++) {
      const a = labels[i], b = labels[j]
      const dx = b.px - a.px || .0001, dy = b.py - a.py
      const len = Math.hypot(dx, dy)
      if (len >= separation) continue
      const shift = (separation - len) / (2 * len)
      a.px -= dx * shift
      b.px += dx * shift
      a.py -= dy * shift
      b.py += dy * shift
      settled = false
    }
    if (settled) break
  }
  return labels
}

type Props = {
  tape: PointTape
  settings: Settings
  arena: Arena
  point: number
  close: () => void
}

export function Replay({ tape, settings, arena, point, close }: Props) {
  const { moments, duration, view } = tape
  const last = moments[moments.length - 1]
  const control = useRef({
    highlight: moments.length - 1,
    time: Math.max(0, (last?.time ?? duration) - 4), running: true,
    actor: last?.actor ?? 0, angle: 0, speed: 1, cut: true,
  })
  const c = control.current
  const [display, setDisplay] = useState({ ...c })
  function jump(time: number, running = false) {
    c.time = clamp(time, 0, duration)
    c.running = running
    c.cut = true
    setDisplay({ ...c })
  }
  function tag(i: number) {
    c.highlight = wrap(i, moments.length)
    const moment = moments[c.highlight]
    c.actor = moment.actor
    jump(moment.time - 1.8, true)
  }
  useEffect(() => {
    let raf = 0, prev = 0, lastUI = -100, hit = 0
    const render = (now: number) => {
      const dt = prev ? Math.min(.12, (now - prev) / 1000) : 0
      prev = now
      const cut = c.cut
      if (!cut && !c.running && arena.w === arena.canvas.clientWidth && arena.h === arena.canvas.clientHeight) {
        raf = requestAnimationFrame(render)
        return
      }
      if (cut) {
        arena.reset()
        hit = 0
        c.cut = false
      } else if (c.running) {
        c.time = Math.min(duration, c.time + dt * rates[c.speed])
        if (c.time === duration) c.running = false
      }
      const g = tape.seek(c.time)
      while (hit < tape.hits.length && tape.hits[hit].time <= c.time) {
        const event = tape.hits[hit++]
        arena.impact(event.hit, event.time, c.time - event.time < .27)
        if (!cut && event.hit.target >= 0) sound.tag()
      }
      arena.draw(g, settings, c.actor, c.angle === 2, cut ? 1 : dt * rates[c.speed], c.time, 1, c.angle)
      if (cut || (c.running ? now - lastUI >= 34 : c.time === duration && lastUI !== Infinity)) {
        lastUI = c.running ? now : Infinity
        setDisplay({ ...c })
      }
      raf = requestAnimationFrame(render)
    }
    raf = requestAnimationFrame(render)
    return () => cancelAnimationFrame(raf)
  }, [arena, tape, c, settings, duration])
  const { actor, angle, time, running, speed } = display
  const upcoming = moments.findIndex(m => m.time >= time - .3)
  const chosen = moments[display.highlight]
  const index = chosen && time <= chosen.time + .3 && time >= chosen.time - 1.81 ? display.highlight :
    upcoming < 0 ? moments.length - 1 : upcoming
  const moment = moments[index]
  const p = view.players[actor]
  const labels = angle === 2 ? callouts(arena) : []
  return <div className="overlay replay-console">
    {angle === 2 && <svg className="review-routes" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
      {labels.map(tag => {
        const p = view.players[tag.id]
        if (!p) return null
        const trail = tape.trail(tag.id, time)
        const pos = new Vector3()
        const line = trail.map(({x,z}) => {
          pos.set(x, .1, z).project(arena.cam)
          return [(pos.x + 1) * 500, (1 - pos.y) * 500].join(',')
        }).join(' ')
        return <g key={tag.id} stroke={p.side ? '#ff674e' : '#c4fa1b'}>
          <line x1={tag.x * 10} y1={tag.y * 10} x2={tag.px * 1000 / arena.w} y2={tag.py * 1000 / arena.h}
            vectorEffect="non-scaling-stroke" strokeWidth={2}/>
          <polyline points={line} fill="none" strokeWidth={tag.id === actor ? 4 : 2}
            vectorEffect="non-scaling-stroke"/>
        </g>
      })}
    </svg>}
    {labels.map(tag => <button key={tag.id}
      aria-label={'Follow ' + tag.text}
      className={'replay-dot' + (tag.side ? ' away' : '')} data-follow={tag.id === actor}
      style={{left: tag.px, top: tag.py}} onClick={() => {
        c.actor = tag.id
        c.angle = 1
        jump(c.time, c.running)
      }}>{view.players[tag.id]?.athlete.number}</button>)}
    <header>
      <div><b>Replay</b> {FIELD[view.spec.field]} &nbsp; / &nbsp; Point {point}</div>
      <button data-nav onClick={close}><X size={17}/> Close replay</button>
    </header>
    <section aria-label="Replay controls">
      <div className="replay-caption">
        <strong className={p.side ? 'away' : ''}>#{p.athlete.number} &nbsp; {p.athlete.name}</strong>
        {moment && <span>{stamp(moment.time)} &nbsp; {moment.label}</span>}
      </div>
      <div className="replay-track">
        <time>{stamp(time)}</time>
        <div>
          <div className="rail" style={{ width: time / duration * 100 + '%' }}/>
          {moments.map((m, i) => <i key={i} className={m.actor >= 5 ? 'away' : ''}
            style={{left: m.time / duration * 100 + '%'}}/>)}
          <input aria-label="Replay timeline" data-nav type="range" min="0" max={duration} step={.05}
            value={time} onInput={e => jump(+e.currentTarget.value)} />
        </div>
        <time>{stamp(duration)}</time>
      </div>
      <footer>
        <button aria-label="Previous highlight" data-nav onClick={() => tag(index - 1)}><SkipBack size={17}/></button>
        <button aria-label={running ? 'Pause replay' : 'Play replay'} data-primary data-nav
          onClick={() => jump(c.time >= duration ? 0 : c.time, !c.running)}>
          {running ? <Pause size={19}/> : <Play size={19}/>}
        </button>
        <button aria-label="Next highlight" data-nav onClick={() => tag(index + 1)}><SkipForward size={17}/></button>
        <button data-nav aria-label="Replay speed" onClick={() => {
          c.speed = wrap(c.speed + 1, rates.length)
          setDisplay({ ...c })
        }}>{rates[speed]}×</button>
        <button data-nav aria-label="Replay camera" onClick={() => {
          c.angle = wrap(angle + 1, angles.length)
          if (c.angle === 1 && !p.alive) jump(p.outTime - 1.8, true)
          else jump(c.time, c.running)
        }}><Camera size={18}/>{angles[angle]}</button>
        <button data-nav onClick={() => {
          for (let i = 1; i <= view.players.length; i++) {
            const next = wrap(actor + i, view.players.length)
            if (view.players[next].alive) {
              c.actor = next
              break
            }
          }
          if (angle === 2) c.angle = 0
          jump(c.time, c.running)
        }}>Switch player</button>
      </footer>
    </section>
  </div>
}

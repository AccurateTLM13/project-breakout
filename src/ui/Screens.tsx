import { useMemo, useState, type ReactNode } from 'react'
import { Check, ChevronRight, Eye, FlipHorizontal2, Pencil, Target, Trophy } from 'lucide-react'
import {
  COBALT,
  COLORS,
  DIFFICULTY,
  FIELD,
  FIRE_MODE_LABELS,
  FIRE_MODES,
  LOADERS,
  MARKERS,
  matchGear,
  PUMPS,
  VARIANTS,
  ROLES,
  ROUTES,
  squad,
  STRATEGY,
  TEAM,
  type Gear,
  type MatchSpec,
} from '../sim/content'
import { fixture, type Save } from '../sim/career'
import { dailyPlan, dayKey } from '../sim/daily'
import { loadDaily } from './dailyStore'
import { type Bunker, type Kind, makeLayout, navigation, SELECTABLE_HOME, spawnOf, stance } from '../sim/field'
import { Action, Cycle, Title } from './Menu'
import { StyleLocker } from './StyleLocker'
import { Crest, level } from './Brand'
import { venues, horizon } from 'virtual:media'

type Store = { save: Save; update: (s: Save) => void }
const boxGlyph = (b: Bunker) => <rect x={-b.w} y={-b.d} width={2 * b.w} height={2 * b.d} rx=".27" />
const tubeGlyph = (b: Bunker) => {
  const along = b.w >= b.d,
    len = along ? b.w : b.d
  const n = Math.max(2, Math.round(len / 0.55))
  const ribs = Array.from({ length: n - 1 }, (_, i) => {
    const t = -len + (2 * len * (i + 1)) / n
    return along ? <line key={i} x1={t} y1={-b.d} x2={t} y2={b.d} /> : <line key={i} x1={-b.w} y1={t} x2={b.w} y2={t} />
  })
  return (
    <>
      <rect x={-b.w} y={-b.d} width={2 * b.w} height={2 * b.d} rx={Math.min(b.w, b.d)} />
      <g fill="none" stroke="#0d1112" strokeOpacity=".4" strokeWidth=".05">
        {ribs}
      </g>
    </>
  )
}
/** Per-kind 2D diagram glyph. Add an entry here when introducing a kind. */
const GLYPH: Record<Kind, (b: Bunker) => ReactNode> = {
  can: (b) => <ellipse rx={b.w} ry={b.d} />,
  dorito: (b) => <path d={`M0 ${-b.d}L${b.w} ${b.d}H${-b.w}Z`} />,
  brick: boxGlyph,
  beam: boxGlyph,
  tower: boxGlyph,
  tube: tubeGlyph,
}
function FieldBoard({
  spec,
  slot,
  select,
  assign,
}: {
  spec: MatchSpec
  slot: number
  select: (n: number) => void
  assign: (n: number) => void
}) {
  const nav = useMemo(() => navigation(spec.field, spec.flip), [spec.field, spec.flip])
  const { bunkers } = nav.layout
  const enabled = spec.mode !== 'practice'
  const path = (slot: number) => {
    const spawn = spawnOf(slot)
    const start = { x: spawn.x, z: spawn.zAbs },
      b = bunkers[spec.routes[slot]]
    return [start, ...nav.path(start, stance(b, 1, 0, 0.5))]
      .map((p) => [p.x, p.z].join(','))
      .join(' ')
  }
  return (
    <svg
      viewBox="-20 -25 40 50"
      className="field-map"
      role="img"
      aria-label={`${FIELD[spec.field]} field, your team starts at the bottom`}
    >
      <defs>
        <linearGradient id="playingSurface" x2="0" y2="1">
          <stop stopColor="#3f3333"/>
          <stop offset=".48" stopColor="#1c2728"/>
          <stop offset="1" stopColor="#253c33"/>
        </linearGradient>
        <pattern id="mesh" width="3" height="3" patternUnits="userSpaceOnUse">
          <path stroke="#a6bfb9" strokeWidth=".057" opacity=".23" fill="none" d="M0 3V0H3" />
        </pattern>
        <pattern id="green" width="36" height="9.2" patternUnits="userSpaceOnUse">
          <path fill="#64776c" fillOpacity=".09" d="M0 0H36V4.6H0Z" />
        </pattern>
      </defs>
      <rect x="-18" y="-23" width="36" height="46" fill="url(#playingSurface)" />
      <rect x="-18" y="-23" width="36" height="46" fill="url(#green)" />
      <rect x="-18" y="-23" width="36" height="46" fill="url(#mesh)" stroke="#77827a" strokeWidth=".12" />
      <path d="M-18 0H18M0 -23V23" fill="none" stroke="#75887b" strokeWidth=".085" strokeDasharray=".5 .35" />
      <path d="M-3 -23H3" stroke="#ff6946" strokeWidth=".38" />
      <path d="M-3 23H3" stroke="var(--lime)" strokeWidth=".38" />
      {[-1, 1].map(side => <g key={side} fill="#a4b5b7" fontSize=".84" textAnchor="middle">
        {[0,1,2,3,4,5,6,7,8].map(i => <text key={i} x={19 * side} y={(i-4)*4.6+.32}>
          {50 - 10 * Math.abs(4-i)}
        </text>)}
      </g>)}
      {bunkers.map((b, i) => {
        const active = enabled && i < SELECTABLE_HOME,
          chosen = active && spec.routes[slot] === i
        return (
          <g
            key={i}
            transform={`translate(${b.x} ${b.z})`}
            fill={chosen ? 'var(--lime)' : b.z < 0 ? '#755855' : '#859495'}
            stroke={b.z < 0 ? '#d19485' : '#bcc6bc'}
            strokeWidth=".08" style={{ filter: 'drop-shadow(.16px .23px .08px #07090bc9)' }}
            className={active ? 'node' : ''}
            onClick={() => active && assign(i)}
          >
            <title>{b.name}</title>
            {GLYPH[b.kind](b)}
            <circle r="1.53" fill="transparent" stroke="none" />
          </g>
        )
      })}
      {enabled &&
        spec.routes.map((_, i) => (
          <polyline
            key={i}
            points={path(i)}
            fill="none"
            stroke={i === slot ? 'white' : 'var(--lime)'}
            opacity={i === slot ? 1 : 0.78}
            strokeWidth=".16"
            strokeDasharray=".48 .25"
            pointerEvents="none"
          />
        ))}
      {enabled &&
        spec.routes.map((v, i) => {
          const b = bunkers[v]
          return (
            <g
              key={i}
              className="node"
              transform={`translate(${b.x} ${b.z + b.d + 1.13})`}
              onClick={() => select(i)}
            >
              <title>{spec.squad[i].name}</title>
              <circle r="1.19" fill={slot === i ? 'white' : 'var(--lime)'} />
              <text y=".52" fontWeight="800" textAnchor="middle" fill="#101208" fontSize="1.55">
                {i + 1}
              </text>
            </g>
          )
        })}
      <g fill="#bfcaba" textAnchor="middle" fontSize=".92" fontWeight="600" letterSpacing=".22">
        <text y="-23.7">{TEAM[spec.away].toUpperCase()}</text>
        <text y="24.6">RAPTORS</text>
      </g>
    </svg>
  )
}

const fieldNotes = [
  'Short center lanes and a sheltered snake rail',
  'Corrugated pipe walls around a split center gate',
  'A tall right post guards the center',
  'Twin gates divide the center lane',
  'Low islands leave long sightlines',
  'A crowded center with two fast outside rails',
]

export function Setup({
  spec,
  update,
  start,
}: {
  spec: MatchSpec
  update: (s: MatchSpec) => void
  start: (watch: boolean) => void
}) {
  const cup = spec.mode === 'cup',
    daily = spec.mode === 'daily',
    drill = spec.mode === 'practice',
    fixed = cup || daily
  const plan = daily ? dailyPlan(spec.daily ?? dayKey()) : null
  const best = daily ? loadDaily().days[plan!.day] : undefined
  const [slot, setSlot] = useState(0)
  const fields = useMemo(
    () => makeLayout(spec.field, spec.flip).bunkers.slice(0, SELECTABLE_HOME).map((b) => b.name),
    [spec.field, spec.flip],
  )
  function assign(next: number) {
    const routes = [...spec.routes],
      prev = routes.indexOf(next)
    if (prev !== -1) routes[prev] = routes[slot]
    routes[slot] = next
    update({ ...spec, routes })
  }
  const rules = VARIANTS[spec.variant]
  const gear = matchGear(spec.gear, spec.variant)
  const options = rules.pump ? PUMPS : MARKERS.map((_, i) => i)
  const pump = MARKERS[gear.marker].pump
  const custom = spec.routes.join() !== ROUTES[spec.plan].join()
  return (
    <main className="interior setup-grid split">
      <section className="stack">
        <Title over={drill ? '90-second drill' : daily ? `Daily Breakout / ${plan!.day}` : cup ? 'Breakout Cup / 5v5' : '5v5 speedball'}>
          {drill ? 'Practice' : daily ? 'Daily Breakout' : cup ? 'Match plan' : 'Quick Match'}
        </Title>
        <div className="setup-controls">
          {fixed ? (
            <>
              <div className="rivals flex items-center">
                <Crest />
                <b>Raptors</b>
                <i>vs</i>
                <Crest team={spec.away} />
                <b>{TEAM[spec.away]}</b>
              </div>
              <div className="rowline">
                <span>Field</span>
                <strong>{FIELD[spec.field]}</strong>
              </div>
              <div className="rowline">
                <span>Format</span>
                <strong>{daily ? VARIANTS[spec.variant].name : 'Open'} / Race to {spec.race}</strong>
              </div>
              {daily && (
                <div className="rowline">
                  <span>Today's best</span>
                  <strong>{best ? `${best.score.join(' : ')} · ${best.tags} tags` : 'First run'}</strong>
                </div>
              )}
            </>
          ) : (
            <>
              <Cycle
                label="Field"
                choices={FIELD}
                index={spec.field}
                onChange={(field) => update({ ...spec, field })}
              />
              {!drill && (
                <Cycle
                  label="Game"
                  choices={VARIANTS.map((v) => v.name)}
                  index={spec.variant}
                  onChange={(variant) => update({ ...spec, variant })}
                />
              )}
              <Cycle
                label="Marker"
                choices={options.map((i) => MARKERS[i].name)}
                index={options.indexOf(gear.marker)}
                onChange={(i) => update({ ...spec, gear: { ...spec.gear, marker: options[i] } })}
              />
              {!drill && (
                <>
                  <Cycle
                    label="Opponent"
                    choices={TEAM.slice(1)}
                    index={spec.away - 1}
                    onChange={(n) => update({ ...spec, away: n + 1 })}
                  />
                  <Cycle
                    label="Difficulty"
                    choices={DIFFICULTY}
                    index={spec.skill}
                    onChange={(skill) => update({ ...spec, skill })}
                  />
                  <Cycle
                    label="Format"
                    choices={['Single point', 'Race to 2', 'Race to 3']}
                    index={spec.race - 1}
                    onChange={(n) => update({ ...spec, race: n + 1 })}
                  />
                </>
              )}
            </>
          )}
          {!drill && (
            <Cycle
              label="Breakout"
              choices={custom ? STRATEGY.map((s, i) => (i === spec.plan ? 'Custom' : s)) : STRATEGY}
              index={spec.plan}
              onChange={(plan) => update({ ...spec, plan, routes: [...ROUTES[plan]] })}
            />
          )}
        </div>
        <p className="copy game-rules">
          {drill ? 'Five moving targets. No return fire. Unlimited pods. ' :
            rules.paint ? `${rules.pump ? 'All pumps. ' : ''}${rules.paint} balls per player each point. No refills. Win by tags or buzzer. ` :
            rules.pump ? 'All ten players use pumps. Tag all five or hit the buzzer. ' :
            'Reach their buzzer or tag all five. Friendly paint counts. '}
          {daily && 'One fixed fixture per day. Replay it to beat your best. '}
          {pump && <strong className="highlight">Pump after each shot with V, middle click or D-pad right.</strong>}
        </p>
        <div className="action-row flex items-center gap-5">
          <Action primary onClick={() => start(false)}>
            {drill ? 'Start drill' : daily ? "Play today's match" : 'Start match'}
          </Action>
          {spec.mode === 'quick' && (
            <button className="text-button" data-nav onClick={() => start(true)}>
              <Eye />
              Spectate
            </button>
          )}
        </div>
      </section>
      <section className="board">
        <div className="venue-strip" style={{
          backgroundImage: 'linear-gradient(90deg, #0e151bfa, #0e151ba1 51%, #0e151b05), ' +
            (spec.field >= 3 ? 'url(' + venues + '), ' : '') + 'url(' + horizon + ')',
          backgroundPosition: 'center, ' + (spec.field >= 3 ? 'center ' + (spec.field - 3) * 50 + '%, ' : '') + 'center 65%',
        }}>
          <div>
            <h3>{FIELD[spec.field]}</h3>
            <p className="field-note">{fieldNotes[spec.field]}</p>
          </div>
          {!cup && !daily && (
            <button
              className="flip"
              data-nav
              aria-pressed={spec.flip}
              onClick={() => update({ ...spec, flip: !spec.flip })}
            >
              <FlipHorizontal2 /> Flip layout
            </button>
          )}
        </div>
        <FieldBoard spec={spec} slot={slot} select={setSlot} assign={assign} />
        {!drill && (
          <div className="route-controls">
            <Cycle
              label="Player"
              choices={spec.squad.map((p, i) => `${i + 1} / ${i === 0 ? 'You' : p.name}`)}
              index={slot}
              onChange={setSlot}
            />
            <Cycle label="Route to" choices={fields} index={spec.routes[slot]} onChange={assign} />
          </div>
        )}
      </section>
    </main>
  )
}

export function Cup({ save, update, play }: Store & { play: () => void }) {
  const f = fixture(save),
    over = f.round === 4
  return (
    <main className="interior split">
      <section className="stack">
        <Title over={`Season ${String(save.season).padStart(2, '0')} / Tournament`}>Breakout Cup</Title>
        <div>
          <div className="eyebrow">{f.name}</div>
          {over ? (
            <h3 className="finish">
              <Trophy />
              {f.rank === 1 ? 'Champions' : `Placed ${f.rank} / 4`}
            </h3>
          ) : (
            <div className="rivals flex items-center">
              <Crest />
              <b>Raptors</b>
              <i>vs</i>
              <Crest team={f.away} />
              <b>{TEAM[f.away]}</b>
            </div>
          )}
          {!over && <p className="subtitle">{FIELD[f.field]} &nbsp; / &nbsp; Race to 2</p>}
        </div>
        <p className="copy">
          Three qualifiers. The top two play for the cup, the rest for third. Ties go to point differential,
          then points scored and entry order.
        </p>
        {over ? (
          <Action primary onClick={() => update({ ...save, season: save.season + 1, results: [] })}>
            Next season
          </Action>
        ) : (
          <Action primary onClick={play}>
            Plan match
          </Action>
        )}
      </section>
      <section className="stack league">
        <div className="section-label">{over ? 'Final rankings' : 'Standings'}</div>
        <div className="league-table">
          <div>
            <span>#</span>
            <span>Team</span>
            <span>W</span>
            <span>L</span>
            <span>+/-</span>
          </div>
          {f.table.map((team, i) => (
            <div key={team.id} className={!team.id ? 'highlight' : ''}>
              <span>{i + 1}</span>
              <b>
                <Crest team={team.id} />
                {TEAM[team.id]}
              </b>
              <span>{team.won}</span>
              <span>{team.lost}</span>
              <span>
                {team.diff > 0 ? '+' : ''}
                {team.diff}
              </span>
            </div>
          ))}
        </div>
        <div className="schedule">
          <div className="section-label">{over ? 'Results' : 'Fixtures'}</div>
          {[0, 1, 2, 3].map((i) => {
            const r = save.results[i * 2]
            return (
              <div key={i} className={`rowline ${f.round === i ? 'highlight' : ''}`}>
                <span>{i < 3 ? FIELD[i] : 'Playoff'}</span>
                <b>{r ? TEAM[r.b] : i === 3 ? (f.round < 3 ? 'TBD' : TEAM[f.away]) : TEAM[i + 1]}</b>
                <strong>{r ? r.score.join(' : ') : i === f.round ? 'Next' : '-'}</strong>
              </div>
            )
          })}
        </div>
      </section>
    </main>
  )
}

export function Team({ save, update, kit }: Store & { kit: () => void }) {
  const [slot, setSlot] = useState(0),
    [rename, setRename] = useState(false),
    [name, setName] = useState(save.name)
  const roster = squad(0, save.xp, save.name),
    player = roster[slot]
  function confirm() {
    const value = name.trim() || save.name
    update({ ...save, name: value })
    setRename(false)
    setName(value)
  }
  return (
    <main className="interior split">
      <section className="stack">
        <Title over="My team">Raptors</Title>
        <div className="roster">
          {roster.map((player, i) => (
            <button
              key={i}
              data-nav
              data-primary={slot === i || undefined}
              className={slot === i ? 'chosen' : ''}
              onClick={() => {
                setSlot(i)
                setRename(false)
              }}
            >
              <small>{String(player.number).padStart(2, '0')}</small>
              <b>
                {player.name}
                {!i && <em>You</em>}
              </b>
              <span>{ROLES[i]}</span>
              <ChevronRight />
            </button>
          ))}
        </div>
        <p className="subtitle">
          {save.games} matches &nbsp; / &nbsp; {save.wins} wins &nbsp; / &nbsp; {save.trophies} cups
        </p>
      </section>
      <section className="stack profile">
        <div className="profile-head flex items-center">
          <Crest />
          <div>
            <div className="eyebrow">
              #{player.number} / {ROLES[slot]}
            </div>
            {rename ? (
              <form
                className="flex items-center"
                onSubmit={(e) => {
                  e.preventDefault()
                  confirm()
                }}
              >
                <input
                  autoFocus
                  type="text"
                  aria-label="Callsign"
                  value={name}
                  onChange={(e) => setName(e.currentTarget.value)}
                  maxLength={11}
                />
                <button data-nav aria-label="Save callsign" type="submit">
                  <Check />
                </button>
              </form>
            ) : (
              <h3>
                {player.name}
                {!slot && (
                  <button data-nav title="Edit callsign" onClick={() => setRename(true)}>
                    <Pencil />
                  </button>
                )}
              </h3>
            )}
          </div>
        </div>
        <div className="attributes">
          {(['pace', 'aim', 'read'] as const).map((key, i) => (
            <div key={key}>
              <b>{['Speed', 'Accuracy', 'Awareness'][i]}</b>
              <i>
                <i style={{ width: player[key] + '%' }} />
              </i>
              <strong>{player[key]}</strong>
            </div>
          ))}
        </div>
        <p className="subtitle">
          Lvl {level(save.xp[slot])} &nbsp; / &nbsp; {save.xp[slot]} XP &nbsp; / &nbsp; {save.tags[slot]} tags
        </p>
        <p className="copy">
          Finish matches to train the squad. Each 320 XP improves attributes, up to 14 upgrades.
        </p>
        <Action onClick={kit}>Loadout</Action>
      </section>
    </main>
  )
}
export function Loadout({
  save,
  update,
  children,
  done,
  range,
}: Store & { children: React.ReactNode; done: () => void; range: () => void }) {
  const [styling,setStyling] = useState(false)
  if (__VALE6F__ && styling) return <StyleLocker save={save} update={update} close={()=>setStyling(false)} />
  const g = save.gear,
    set = (edits: Partial<Gear>) => update({ ...save, gear: { ...g, ...edits } })
  const fireIdx = Math.max(0, FIRE_MODES.indexOf(g.fireMode ?? 'auto'))
  return (
    <main className="interior split">
      <section className="stack">
        <div className="flex items-center justify-between">
          <Title over="Player equipment">Loadout</Title>
          {__VALE6F__ && <button className="text-button" data-nav onClick={()=>setStyling(true)}>Style <ChevronRight /></button>}
        </div>
        <div>
          <Cycle
            label="Marker"
            choices={MARKERS.map((m) => m.name)}
            index={g.marker}
            onChange={(marker) => set({ marker })}
          />
          {!MARKERS[g.marker].pump && (
            <Cycle
              label="Fire mode"
              choices={FIRE_MODES.map((m) => FIRE_MODE_LABELS[m])}
              index={fireIdx}
              onChange={(i) => set({ fireMode: FIRE_MODES[i] })}
            />
          )}
          <Cycle
            label="Hopper"
            choices={LOADERS.map((m) => m.name)}
            index={g.hopper}
            onChange={(hopper) => set({ hopper })}
          />
          <Cycle
            label="Start hand"
            choices={['Left', 'Right']}
            index={+(g.hand > 0)}
            onChange={(n) => set({ hand: n ? 1 : -1 })}
          />
          <div className="rowline">
            <span>{g.marker === COBALT ? 'Glove trim' : 'Finish'}</span>
            <div className="flex gap-4">
              {COLORS.map((color, i) => (
                <button
                  className="paint-chip"
                  title={['Acid', 'Ice', 'Ember', 'Frost'][i]}
                  key={i}
                  data-nav
                  onClick={() => set({ color: i })}
                  style={{ backgroundColor: color }}
                >
                  {i === g.color && <Check />}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="copy">
          {MARKERS[g.marker].feel}. {MARKERS[g.marker].pump ? 'V / middle click / D-pad right after each shot. ' : 'Switch Semi, 3-Burst, or Auto anytime in-match. '}{LOADERS[g.hopper].size} paintballs, three pods,{' '}
          {LOADERS[g.hopper].seconds}s reload.
        </p>
        <div className="action-row flex items-center gap-5">
          <Action primary onClick={done}>
            Equip
          </Action>
          <button className="text-button" data-nav onClick={range}>
            <Target />
            Test at range
          </button>
        </div>
      </section>
      <section className="kit-preview">
        {children}
        <b>{MARKERS[g.marker].name}</b>
      </section>
    </main>
  )
}

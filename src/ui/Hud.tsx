import { useLayoutEffect } from 'react'
import { ArrowLeft, ArrowRight, ChevronsUp, CircleDot, Eye, Pause, Radio } from 'lucide-react'
import { STRATEGY } from '../sim/content'
import { Crest } from './Brand'
import { Action, Cycle, Title } from './Menu'

export type Back = 'home' | 'setup' | 'cup'

export function clock(time: number) {
  return `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(Math.floor(time % 60)).padStart(2, '0')}`
}

export interface FeedItem {
  key: string
  byName: string
  bySide: number
  outName: string
  outSide: number
}
export interface RadioItem {
  key: string
  speaker: string
  message: string
}
export interface BoardRow {
  id: number
  name: string
  alive: boolean
  tags: number
  outs: number
  shots: number
  hl: boolean
}
export interface BoardSide {
  team: number
  name: string
  score: number
  rows: BoardRow[]
}
export interface HudSnap {
  focus: boolean
  showPause: boolean
  ready: boolean
  count: number
  countKey: number
  countText: string
  go: boolean
  fieldName: string
  practice: boolean
  range: boolean
  rangeHits: number
  rangeShots: number
  rangeDist: number
  rangeMarker: string
  bannerClock: string
  bannerPoint: number
  bannerTags: number
  bannerTeams: { team: number; name: string; score: number; live: number }[]
  hit: boolean
  tagged: boolean
  hitBy: string | null
  feed: FeedItem[]
  radio: RadioItem[]
  watching: boolean
  canTakeover: boolean
  takeoverKey: string
  fireModeKey: string
  controlledName: string | null
  viewedName: string
  tip: boolean
  tipText: string
  overhead: boolean
  board: BoardSide[] | null
}
export interface ResultSnap {
  final: boolean
  cup: boolean
  watching: boolean
  practice: boolean
  over: string
  title: string
  board: BoardSide[] | null
  tags: number
  shots: number
  accuracy: number
  rewardXp: number
  unlocks?: string[]
  duration: string
}

/** DOM nodes owned by the fast lane, written directly by the Play tick instead of React renders. */
export interface FastHud {
  tags: (HTMLDivElement | null)[]
  tagText: (HTMLSpanElement | null)[]
  incoming: HTMLDivElement | null
  stamina: HTMLElement | null
  pose: HTMLElement | null
  hand: HTMLElement | null
  marker: HTMLElement | null
  fireMode: HTMLElement | null
  balls: HTMLElement | null
  loader: HTMLElement | null
  pods: (HTMLElement | null)[]
  podsText: HTMLElement | null
  cross: HTMLDivElement | null
  reloadBox: HTMLDivElement | null
  reloadText: HTMLElement | null
  reloadMeter: HTMLDivElement | null
  reloadBar: HTMLElement | null
}
export const TAG_POOL = 12
export function createFastHud(): FastHud {
  return {
    tags: [],
    tagText: [],
    incoming: null,
    stamina: null,
    pose: null,
    hand: null,
    marker: null,
    fireMode: null,
    balls: null,
    loader: null,
    pods: [],
    podsText: null,
    cross: null,
    reloadBox: null,
    reloadText: null,
    reloadMeter: null,
    reloadBar: null,
  }
}

const splashDots = Array.from({ length: 70 }, (_, i) => ({
  cx: (i * 91) % 300,
  cy: (i * 71) % 225,
  r: 0.8 + (i % 5),
}))

function Board({ sides }: { sides: BoardSide[] }) {
  return (
    <div className="stat-teams">
      {sides.map((side, i) => (
        <section key={i}>
          <h3>
            <Crest team={side.team} />
            {side.name}
            <b>{side.score}</b>
          </h3>
          <div className="labels">
            <span>Player</span>
            <span>Tags</span>
            <span>Outs</span>
            <span>Paint</span>
          </div>
          {side.rows.map((row) => (
            <div key={row.id} className={row.hl ? 'highlight' : ''}>
              <strong>
                <i data-live={row.alive} />
                {row.name}
              </strong>
              <span>{row.tags}</span>
              <span>{row.outs}</span>
              <span>{row.shots}</span>
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}

function Banner({ snap }: { snap: HudSnap }) {
  if (snap.range) {
    const acc = snap.rangeShots ? Math.round((snap.rangeHits * 100) / snap.rangeShots) : 0
    return (
      <div className="matchbar practice range-banner">
        <span>Shooting Range</span>
        <b>{snap.rangeHits} hits</b>
        <span>{acc}% acc</span>
        {snap.rangeDist > 0 && <span>{snap.rangeDist}m</span>}
      </div>
    )
  }
  if (snap.practice)
    return (
      <div className="matchbar practice">
        <span>Practice</span>
        <b>{snap.bannerClock}</b>
        <span>{snap.bannerTags} tags</span>
      </div>
    )
  return (
    <div className="matchbar">
      {snap.bannerTeams.map((team, side) => (
        <div key={side} className={`score score-${side}`}>
          <Crest team={team.team} />
          <div>
            <b>{team.name}</b>
            <div className="pips">
              {[0, 1, 2, 3, 4].map((i) => (
                <i key={i} data-active={team.live > i} />
              ))}
            </div>
          </div>
          <strong>{team.score}</strong>
        </div>
      ))}
      <div className="timer" data-late={snap.bannerClock <= '00:10'}>
        <b>{snap.bannerClock}</b>
        <span>{snap.bannerTeams.some(t => t.live === 1)
          ? snap.bannerTeams.map(t => t.live).join(' v ') : 'Point ' + snap.bannerPoint}</span>
      </div>
    </div>
  )
}

export function HUD({
  snap,
  fast,
  commit,
  pause,
  cycle,
  takeover,
  rangeMarkerStep,
  rangeReset,
}: {
  snap: HudSnap
  fast: FastHud
  commit: () => void
  pause: () => void
  cycle: (d: number) => void
  takeover: () => void
  rangeMarkerStep: (d: number) => void
  rangeReset: () => void
}) {
  useLayoutEffect(commit)
  return (
    <div className="hud">
      <div className={`mask ${snap.focus ? 'focus' : ''}`} />
      <div
        ref={(el) => {
          fast.incoming = el
        }}
        className="incoming"
        style={{ opacity: 0 }}
      />
      <Banner snap={snap} />
      {snap.showPause && (
        <button aria-label="Pause" className="pause-btn" onClick={pause}>
          <Pause fill="currentColor" />
        </button>
      )}
      {Array.from({ length: TAG_POOL }, (_, i) => (
        <div
          key={i}
          ref={(el) => {
            fast.tags[i] = el
          }}
          className="field-label"
          style={{ display: 'none' }}
        >
          <span
            ref={(el) => {
              fast.tagText[i] = el
            }}
          />
          <i />
        </div>
      ))}
      {!snap.overhead && !snap.tagged && (
        <div ref={(el) => { fast.cross = el }} className={`cross ${snap.hit ? 'tag' : ''} ${snap.focus ? 'narrow' : ''}`}>
          <i />
          <i />
          <i />
          <i />
          <b />
        </div>
      )}
      {snap.hit && <span className="tag-message">{snap.range ? 'Target' : 'Tagged'}</span>}
      {snap.tagged && (
        <div className="out-splash">
          <svg viewBox="0 0 640 360" preserveAspectRatio="xMinYMin slice" aria-hidden="true">
            <path d="M-20 0H150Q105 29 260 85Q105 37 142 76Q126 73 119 104L97 166Q95 103 43 128Q3 137 9 326Q-4 207 -15 210Z" />
            {splashDots.map((dot, i) => (
              <circle key={i} cx={dot.cx} cy={dot.cy} r={dot.r} />
            ))}
          </svg>
          <div className="eyebrow">Hit by {snap.hitBy}</div>
          <h3 className="ink">You're out</h3>
        </div>
      )}
      {snap.ready ? (
        <div className="count-in">
          <div className="eyebrow">{snap.fieldName}</div>
          <strong key={snap.countKey}>{snap.count}</strong>
          <p>{snap.countText}</p>
        </div>
      ) : (
        snap.go && <div className="go">Break!</div>
      )}
      <div className="feed">
        {snap.feed.map((e) => (
          <div key={e.key}>
            <b className={`side-${e.bySide}`}>{e.byName}</b>
            <CircleDot />
            <b className={`side-${e.outSide}`}>{e.outName}</b>
          </div>
        ))}
      </div>
      {!snap.overhead && (
        <>
          <aside className="info-left">
            {snap.controlledName && <div className="controlled-tag">Switched to {snap.controlledName}</div>}
            <div className="radio flex flex-col-reverse items-start">
              {snap.radio.map((r) => (
                <div key={r.key}>
                  <Radio />
                  <b>{r.speaker}</b>
                  {r.message}
                </div>
              ))}
            </div>
            <div className="stance">
              <ChevronsUp />
              <b
                ref={(el) => {
                  fast.pose = el
                }}
              />
              <span
                ref={(el) => {
                  fast.hand = el
                }}
              />
            </div>
            <div className="meter">
              <u
                ref={(el) => {
                  fast.stamina = el
                }}
              />
            </div>
          </aside>
          <aside className="kit-info">
            <div className="marker-line">
              <span
                ref={(el) => {
                  fast.marker = el
                }}
              />
              <em
                ref={(el) => {
                  fast.fireMode = el
                }}
                className="fire-mode"
              />
            </div>
            <div>
              <b
                ref={(el) => {
                  fast.balls = el
                }}
              />
              <i
                ref={(el) => {
                  fast.loader = el
                }}
              />
            </div>
            <span className="pods">
              {[0, 1, 2].map((i) => (
                <i
                  key={i}
                  ref={(el) => {
                    fast.pods[i] = el
                  }}
                />
              ))}
              <span
                ref={(el) => {
                  fast.podsText = el
                }}
              />
            </span>
          </aside>
          <div
            ref={(el) => {
              fast.reloadBox = el
            }}
            className="reload"
            style={{ display: 'none' }}
          >
            <span
              ref={(el) => {
                fast.reloadText = el
              }}
            />
            <div
              ref={(el) => {
                fast.reloadMeter = el
              }}
              className="meter"
            >
              <u
                ref={(el) => {
                  fast.reloadBar = el
                }}
              />
            </div>
          </div>
        </>
      )}
      {!snap.tagged && snap.watching && (
        <div className="spectator">
          <div className="eyebrow">
            <Eye /> Spectating
          </div>
          <div>
            <button aria-label="Previous player" onClick={() => cycle(-1)}>
              <ArrowLeft />
            </button>
            <b>{snap.viewedName}</b>
            <button aria-label="Next player" onClick={() => cycle(1)}>
              <ArrowRight />
            </button>
          </div>
          {snap.canTakeover && (
            <button className="takeover-btn" onClick={takeover}>
              Switch to {snap.viewedName} ({snap.takeoverKey})
            </button>
          )}
        </div>
      )}
      {snap.range && (
        <div className="range-bar">
          <button aria-label="Previous marker" onClick={() => rangeMarkerStep(-1)}>
            <ArrowLeft />
          </button>
          <b>{snap.rangeMarker}</b>
          <button aria-label="Next marker" onClick={() => rangeMarkerStep(1)}>
            <ArrowRight />
          </button>
          <span className="range-hints">
            [ / ] Marker &nbsp;·&nbsp; {snap.fireModeKey} Fire mode
          </span>
          <button className="range-reset" onClick={rangeReset}>
            Reset (N)
          </button>
        </div>
      )}
      {snap.tip && <div className="hud-tip">{snap.tipText}</div>}
      {snap.board && (
        <div className="stat-overlay">
          <Board sides={snap.board} />
        </div>
      )}
    </div>
  )
}

export function Result({
  snap,
  leave,
  next,
  plan,
  setPlan,
  replay,
}: {
  snap: ResultSnap
  leave: (page: Back) => void
  next: () => void
  plan: number
  setPlan: (i: number) => void
  replay?: () => void
}) {
  const final = snap.final,
    cup = snap.cup,
    watching = snap.watching
  return (
    <div className="results overlay">
      <section className="result-body">
        <Title over={snap.over}>{snap.title}</Title>
        {!snap.practice && snap.board ? (
          <Board sides={snap.board} />
        ) : (
          <div className="drill-result">
            <h3>{snap.tags} tags</h3>
            <p>
              {snap.shots} paintballs &nbsp; / &nbsp; {snap.accuracy}% accuracy
            </p>
          </div>
        )}
        {final && !snap.practice && !watching && (
          <div className="reward">
            +{snap.rewardXp} XP &nbsp; / &nbsp; {snap.duration} played &nbsp; / &nbsp; {snap.accuracy}% accuracy
            {snap.unlocks && <div role="status">Unlocked {snap.unlocks.join(' + ')} &middot; Loadout / Style</div>}
          </div>
        )}
        {!final && !watching && (
          <Cycle label="Next breakout" choices={[...STRATEGY, 'Original']} index={plan} onChange={setPlan} />
        )}
        <div className="action-row flex items-center gap-6">
          {final ? (
            <Action primary onClick={() => leave(cup ? 'cup' : 'setup')}>
              {cup ? 'Standings' : 'Play again'}
            </Action>
          ) : (
            <Action primary onClick={next}>
              Next point
            </Action>
          )}
          {replay && <button className="text-button" data-nav onClick={replay}>Replay point</button>}
          <button className="text-button" data-nav onClick={() => leave('home')}>
            Main menu
          </button>
        </div>
      </section>
    </div>
  )
}

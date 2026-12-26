import { useEffect, useState } from 'react'
import { loadKitPreview, preloadArena } from './arena/lazy'
import { cover } from 'virtual:media'
import { parseSave, rookie, SAVE_KEY, setup, type Save } from './sim/career'
import { dailyBadge } from './sim/daily'
import { squad, type MatchSpec } from './sim/content'
import { sound } from './sound'
import { ink } from './ui/Brand'
import { AlphaBriefing } from './alpha/AlphaBriefing'
import { FeedbackPanel } from './alpha/FeedbackPanel'
import { alphaEnabled, consentState, grantConsent, track } from './alpha/telemetry'
import { Footer, Guide, Header, Home, Overlay, SettingsPanel, useNavigation, type Entry } from './ui/Menu'
import { AlphaWelcome } from './ui/AlphaWelcome'
import { DesktopGate, needsDesktop } from './ui/DesktopGate'
import { loadDaily } from './ui/dailyStore'
import { Cup, Loadout, Setup, Team } from './ui/Screens'
import { Play } from './ui/Play'
import { captureAllowed, parseCapture } from './capture'

// Capture mode (?capture=1): straight into a staged match for filming.
// Gated to alpha + standalone + dev builds; inert on public hosts.
const CAPTURE = parseCapture(location.search, captureAllowed(import.meta.env))

type Page = 'home' | 'cup' | 'kit' | 'team' | 'setup' | 'match'
// The kit preview spins up its own WebGL renderer and pulls in Three, so the
// loadout screen loads it on demand rather than the home menu paying for it.
function KitPreview({ gear, finish }: { gear: Save['gear']; finish?: string }) {
  const [Comp, setComp] = useState<Awaited<ReturnType<typeof loadKitPreview>> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    setError(null)
    loadKitPreview().then(
      (Loaded) => {
        if (!cancelled) setComp(() => Loaded)
      },
      (reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason))
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])
  if (Comp) {
    const Preview = Comp
    return <Preview gear={gear} finish={finish} />
  }
  if (error) {
    return (
      <div
        role="alert"
        style={{ width: '100%', height: '100%', display: 'grid', placeContent: 'center', gap: 12, textAlign: 'center' }}
      >
        <span>Could not load the kit preview: {error}</span>
        <button className="action" data-nav onClick={() => setAttempt((n) => n + 1)}>
          Retry
        </button>
      </div>
    )
  }
  return <div style={{ width: '100%', height: '100%' }} aria-label="Loading kit preview" />
}
const ALPHA_SEEN = 'breakout.alpha.v1'
function seenAlpha() {
  try {
    return localStorage.getItem(ALPHA_SEEN) === '1'
  } catch {
    return false
  }
}
function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    const save = parseSave(raw)
    return { save: save ?? rookie(), blocked: raw !== null && !save }
  } catch {
    return { save: rookie(), blocked: true }
  }
}
function seed() {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}
const particles = Array.from({ length: 29 }, (_, i) => ({
  width: `${(i % 4) + 1}px`,
  height: `${(i % 4) + 1}px`,
  left: `${32 + ((i * 17) % 39)}%`,
  top: `${17 + ((i * 31) % 78)}%`,
  animationDuration: `${6 + ((i * 7) % 8)}s`,
  animationDelay: `-${(i * 51) % 17}s`,
}))

export default function App() {
  const [initial] = useState(load)
  const [save, update] = useState<Save>(initial.save)
  const [blocked, blockWrites] = useState(initial.blocked)
  function restoreCareer(next: Save) {
    update(next)
    blockWrites(false)
  }
  const [persistent, persist] = useState(true)
  const [page, navigate] = useState<Page>(CAPTURE ? 'match' : 'home')
  const [modal, setModal] = useState<'' | 'controls' | 'settings' | 'alpha' | 'feedback'>(() => {
    if (CAPTURE) return ''
    if (alphaEnabled()) return consentState() === 'unset' ? 'alpha' : ''
    return seenAlpha() ? '' : 'alpha'
  })
  const [spec, setSpec] = useState<MatchSpec>(() =>
    CAPTURE
      ? {
          ...setup(save, 'quick', CAPTURE.seed),
          field: CAPTURE.field,
          skill: CAPTURE.skill,
          watch: CAPTURE.watch,
          race: 99,
          seed: CAPTURE.seed,
          gear: CAPTURE.marker === null ? save.gear : { ...save.gear, marker: CAPTURE.marker },
          squad: squad(0, save.xp, save.name),
        }
      : setup(save, 'quick', seed()),
  )
  const [previous, setPrevious] = useState<Page>('home')
  const [gate, setGate] = useState(() => !CAPTURE && needsDesktop())
  const playing = page === 'match'
  useEffect(() => {
    // Setup is the last screen before a match (Quick Match, Cup, Daily):
    // fetch the 3D engine now so Start match is ready immediately.
    if (page === 'setup') preloadArena()
  }, [page])
  useEffect(() => {
    if (gate) track('device_gate', { stage: 'shown', viewport: `${innerWidth}x${innerHeight}` })
  }, [gate])
  useEffect(() => {
    sound.apply(save.settings)
    // Leave unreadable or newer data untouched until a valid career replaces it.
    if (blocked) return
    try {
      const next = JSON.stringify(save)
      if (localStorage.getItem(SAVE_KEY) !== next) localStorage.setItem(SAVE_KEY, next)
      persist(true)
    } catch {
      persist(false)
    }
  }, [save, blocked])
  useEffect(() => {
    // An active match owns its snapshot. Ignore stale events queued before a newer edit.
    if (page === 'match') return
    function sync(event: StorageEvent) {
      if (event.key !== SAVE_KEY || !event.newValue) return
      if (event.storageArea !== localStorage || localStorage.getItem(SAVE_KEY) !== event.newValue) return
      const incoming = parseSave(event.newValue)
      if (incoming) restoreCareer(incoming)
      else blockWrites(true)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [page])
  function enter(mode: MatchSpec['mode']) {
    track('setup_view', { mode })
    if (mode === 'cup') track('cup_start', { round: Math.floor(save.results.length / 2) })
    setSpec(setup(save, mode, seed()))
    navigate('setup')
  }
  function openRange() {
    track('range_start')
    setSpec({ ...setup(save, 'range', seed()), squad: squad(0, save.xp, save.name), watch: false })
    navigate('match')
  }
  function choose(which: Entry) {
    track('mode_select', { mode: which })
    if (which === 'quick' || which === 'practice' || which === 'daily') enter(which)
    else if (which === 'range') openRange()
    else {
      setPrevious('home')
      navigate(which)
    }
  }
  function chooseAlpha(granted: boolean) {
    grantConsent(granted)
    setModal('')
  }
  function dismissAlpha() {
    try {
      localStorage.setItem(ALPHA_SEEN, '1')
    } catch {
      /* session-only acknowledgement */
    }
    setModal('')
  }
  function back() {
    if (modal === 'alpha') {
      if (alphaEnabled()) chooseAlpha(false)
      else dismissAlpha()
    } else if (modal) setModal('')
    else if (page === 'setup' && spec.mode === 'cup') navigate('cup')
    else if (page === 'setup' && spec.mode === 'daily') navigate('home')
    else if (page === 'kit') navigate(previous)
    else if (page !== 'home') navigate('home')
  }
  function help() {
    setModal(modal === 'controls' ? '' : 'controls')
  }
  const controller = useNavigation(playing ? '' : modal || page, back, help)
  const daily = dailyBadge(loadDaily())
  function start(watch: boolean) {
    if (spec.mode === 'quick')
      update({
        ...save,
        skill: spec.skill,
        field: spec.field,
        flip: spec.flip,
        race: spec.race,
        plan: spec.plan,
      })
    setSpec({ ...spec, squad: squad(0, save.xp, save.name), watch, seed: spec.mode === 'daily' ? spec.seed : seed() })
    navigate('match')
  }
  return (
    <div className={`app ${page !== 'home' ? 'subpage' : ''}`} style={ink}>
      {playing ? (
        <Play spec={spec} save={save} update={update} restore={restoreCareer} exit={navigate} capture={CAPTURE} />
      ) : (
        <>
          <div className="backdrop" aria-hidden="true">
            <img className="art" src={cover} fetchPriority="high" alt="" draggable={false} />
            {page === 'home' && save.settings.motion && (
              <div className="drift">
                {particles.map((style, i) => (
                  <i key={i} style={style} />
                ))}
              </div>
            )}
          </div>
          <div className="navigable" inert={!!modal}>
            <Header
              save={save}
              home={page === 'home'}
              back={back}
              team={() => choose('team')}
              settings={() => setModal('settings')}
              mute={() => update({ ...save, settings: { ...save.settings, muted: !save.settings.muted } })}
            />
            {page === 'home' ? (
              <Home choose={choose} daily={daily} />
            ) : page === 'setup' ? (
              <Setup spec={spec} update={setSpec} start={start} />
            ) : page === 'cup' ? (
              <Cup save={save} update={update} play={() => enter('cup')} />
            ) : page === 'kit' ? (
              <Loadout save={save} update={update} done={back} range={openRange}>
                <KitPreview gear={save.gear} finish={save.style?.finish} />
              </Loadout>
            ) : (
              <Team
                save={save}
                update={update}
                kit={() => {
                  setPrevious('team')
                  navigate('kit')
                }}
              />
            )}
            <Footer
              home={page === 'home'}
              back={back}
              controller={controller}
              help={help}
              alpha={() => {
                track('alpha_open', { from: page })
                setModal('alpha')
              }}
              feedback={() => {
                track('feedback_open', { from: page })
                setModal('feedback')
              }}
            />
            {blocked ? (
              <p className="notice !top-2">Career unreadable. Progress is temporary. Import a valid career in Settings to restore saving.</p>
            ) : !persistent && <p className="notice !top-2">Storage unavailable. Progress is temporary.</p>}
          </div>
          {!gate && modal && (
            <Overlay close={back} wide={modal === 'controls' || modal === 'alpha' || modal === 'feedback'}>
              {modal === 'alpha' ? (
                alphaEnabled() ? (
                  <AlphaBriefing choose={chooseAlpha} />
                ) : (
                  <AlphaWelcome
                    close={dismissAlpha}
                    cup={() => {
                      dismissAlpha()
                      setPrevious('home')
                      navigate('cup')
                    }}
                    quick={() => {
                      dismissAlpha()
                      enter('quick')
                    }}
                  />
                )
              ) : modal === 'feedback' ? (
                <FeedbackPanel close={back} />
              ) : modal === 'controls' ? (
                <Guide
                  close={back}
                  value={save.settings}
                  update={(settings) => update({ ...save, settings })}
                />
              ) : (
                <SettingsPanel
                  value={save.settings}
                  update={(settings) => update({ ...save, settings })}
                  close={back}
                  help={help}
                  save={save}
                  replace={restoreCareer}
                />
              )}
            </Overlay>
          )}
          {gate && (
            <DesktopGate
              close={() => {
                track('device_gate', { stage: 'dismissed' })
                setGate(false)
              }}
            />
          )}
        </>
      )}
    </div>
  )
}

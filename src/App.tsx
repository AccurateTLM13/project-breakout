import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { KitPreview } from './arena/Marker'
import { cover } from 'virtual:media'
import { readSave, rookie, SAVE_KEY, setup, type Save } from './sim/career'
import { dailyBadge } from './sim/daily'
import { squad, type MatchSpec } from './sim/content'
import { sound } from './sound'
import { ink } from './ui/Brand'
import { Footer, Guide, Header, Home, Overlay, SettingsPanel, useNavigation, type Entry } from './ui/Menu'
import { AlphaWelcome } from './ui/AlphaWelcome'
import { DesktopGate, needsDesktop } from './ui/DesktopGate'
import { loadDaily } from './ui/dailyStore'
import { Cup, Loadout, Setup, Team } from './ui/Screens'
// Match code (arena, stadium, simulation) is its own chunk and only loads when
// a match starts, so the menu never pays for it.
const Play = lazy(() => import('./ui/Play').then((m) => ({ default: m.Play })))

type Page = 'home' | 'cup' | 'kit' | 'team' | 'setup' | 'match'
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
    return readSave(localStorage.getItem(SAVE_KEY))
  } catch {
    return rookie()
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
  const [save, update] = useState<Save>(load)
  const [persistent, persist] = useState(true)
  const [page, navigate] = useState<Page>('home')
  const [modal, setModal] = useState<'' | 'controls' | 'settings' | 'alpha'>(() => (seenAlpha() ? '' : 'alpha'))
  const [spec, setSpec] = useState<MatchSpec>(() => setup(save, 'quick', seed()))
  const [previous, setPrevious] = useState<Page>('home')
  const [gate, setGate] = useState(needsDesktop)
  const playing = page === 'match'
  // Anticipated resource: warm the match chunk while the player is picking a field.
  useEffect(() => {
    if (page === 'setup' || page === 'cup') void import('./ui/Play')
  }, [page])
  const pageRef = useRef(page)
  pageRef.current = page
  const saveRef = useRef(save)
  saveRef.current = save
  // Another tab may advance the career while this one sits on a menu with an
  // older snapshot. Adopt its save instead of overwriting it on the next edit.
  // An active match keeps its own snapshot; concurrent matches stay last-write-wins.
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key !== SAVE_KEY || e.newValue === null || pageRef.current === 'match') return
      const incoming = readSave(e.newValue)
      if (JSON.stringify(incoming) !== JSON.stringify(saveRef.current)) update(incoming)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useEffect(() => {
    try {
      const next = JSON.stringify(save)
      // Rewriting identical bytes would wake other tabs for no change.
      if (localStorage.getItem(SAVE_KEY) !== next) localStorage.setItem(SAVE_KEY, next)
    } catch {
      persist(false)
    }
    sound.apply(save.settings)
  }, [save])
  function enter(mode: MatchSpec['mode']) {
    setSpec(setup(save, mode, seed()))
    navigate('setup')
  }
  function openRange() {
    setSpec({ ...setup(save, 'range', seed()), squad: squad(0, save.xp, save.name), watch: false })
    navigate('match')
  }
  function choose(which: Entry) {
    if (which === 'quick' || which === 'practice' || which === 'daily') enter(which)
    else if (which === 'range') openRange()
    else {
      setPrevious('home')
      navigate(which)
    }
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
    if (modal === 'alpha') dismissAlpha()
    else if (modal) setModal('')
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
    // Daily Breakout is one fixture per day, seed included; other modes start fresh.
    setSpec({
      ...spec,
      squad: squad(0, save.xp, save.name),
      watch,
      seed: spec.mode === 'daily' ? spec.seed : seed(),
    })
    navigate('match')
  }
  return (
    <div className={`app ${page !== 'home' ? 'subpage' : ''}`} style={ink}>
      {playing ? (
        <Suspense
          fallback={
            <div className="arena-loading" role="status">
              Loading arena
            </div>
          }
        >
          <Play spec={spec} save={save} update={update} exit={navigate} />
        </Suspense>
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
                <KitPreview gear={save.gear} />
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
            <Footer home={page === 'home'} back={back} controller={controller} help={help} alpha={() => setModal('alpha')} />
            {!persistent && <p className="notice !top-2">Storage unavailable. Progress is temporary.</p>}
          </div>
          {!gate && modal && (
            <Overlay close={back} wide={modal === 'controls' || modal === 'alpha'}>
              {modal === 'alpha' ? (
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
                  replace={update}
                />
              )}
            </Overlay>
          )}
          {gate && <DesktopGate close={() => setGate(false)} />}
        </>
      )}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { KitPreview } from './arena/Marker'
import cover from './art/breakout.jpg?inline'
import { readSave, rookie, SAVE_KEY, setup, type Save } from './sim/career'
import { squad, type MatchSpec } from './sim/content'
import { sound } from './sound'
import { ink } from './ui/Brand'
import { Footer, Guide, Header, Home, Overlay, SettingsPanel, useNavigation, type Entry } from './ui/Menu'
import { Cup, Loadout, Setup, Team } from './ui/Screens'
import { Play } from './ui/Play'

type Page = 'home' | 'cup' | 'kit' | 'team' | 'setup' | 'match'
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
  const [modal, setModal] = useState<'' | 'controls' | 'settings'>('')
  const [spec, setSpec] = useState<MatchSpec>(() => setup(save, 'quick', seed()))
  const [previous, setPrevious] = useState<Page>('home')
  const playing = page === 'match'
  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save))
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
    if (which === 'quick' || which === 'practice') enter(which)
    else if (which === 'range') openRange()
    else {
      setPrevious('home')
      navigate(which)
    }
  }
  function back() {
    if (modal) setModal('')
    else if (page === 'setup' && spec.mode === 'cup') navigate('cup')
    else if (page === 'kit') navigate(previous)
    else if (page !== 'home') navigate('home')
  }
  function help() {
    setModal(modal === 'controls' ? '' : 'controls')
  }
  const controller = useNavigation(playing ? '' : modal || page, back, help)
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
    setSpec({ ...spec, squad: squad(0, save.xp, save.name), watch, seed: seed() })
    navigate('match')
  }
  return (
    <div className={`app ${page !== 'home' ? 'subpage' : ''}`} style={ink}>
      {playing ? (
        <Play spec={spec} save={save} update={update} exit={navigate} />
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
              <Home choose={choose} />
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
            <Footer home={page === 'home'} back={back} controller={controller} help={help} />
            {!persistent && <p className="notice !top-2">Storage unavailable. Progress is temporary.</p>}
          </div>
          {modal && (
            <Overlay close={back} wide={modal === 'controls'}>
              {modal === 'controls' ? (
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
                />
              )}
            </Overlay>
          )}
        </>
      )}
    </div>
  )
}

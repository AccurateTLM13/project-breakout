import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Crosshair,
  Download,
  Gamepad2,
  Maximize,
  MessageSquarePlus,
  Minimize,
  Play,
  Settings,
  Target,
  Trophy,
  Upload,
  UsersRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import {
  alphaBuild,
  alphaEnabled,
  consentState,
  grantConsent,
  track,
} from '../alpha/telemetry'
import { drainNavEdges, primeNavEdges } from '../input'
import { sound } from '../sound'
import { defaultSettings, readSave, type Save, type Settings as Prefs } from '../sim/career'
import {
  ACTION_META,
  CONTROL_PRESETS,
  defaultBinds,
  keyLabel,
  matchPreset,
  presetBinds,
  rebind,
  type ActionKey,
} from '../sim/controls'
import { wrap } from '../sim/content'
import { Brand, Identity } from './Brand'

export type Entry = 'quick' | 'daily' | 'cup' | 'practice' | 'range' | 'team' | 'kit'
export const entries: [Entry, string, typeof Trophy][] = [
  ['quick', 'Quick Match', Play],
  ['daily', 'Daily Breakout', CalendarDays],
  ['cup', 'Tournament', Trophy],
  ['team', 'My Team', UsersRound],
  ['kit', 'Loadout', BriefcaseBusiness],
  ['practice', 'Practice', Crosshair],
  ['range', 'Shooting Range', Target],
]

/** Menus deliberately share the DOM focus order across keys, mouse and controller. */
export function useNavigation(key: string, back: () => void, help: () => void) {
  const actions = useRef({ back, help })
  actions.current = { back, help }
  const [controller, setController] = useState(false)
  useEffect(() => {
    if (!key) return
    const unlock = () => sound.unlock()
    const click = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('button, a')) {
        sound.unlock()
        sound.select()
      }
    }
    window.addEventListener('keydown', unlock)
    window.addEventListener('click', click)
    return () => {
      window.removeEventListener('keydown', unlock)
      window.removeEventListener('click', click)
    }
  }, [key])
  useEffect(() => {
    if (!key) return
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    let raf = 0
    const press = (k: string, gamepad: boolean) => {
      const root =
        document.querySelector<HTMLElement>('.overlay') || document.querySelector<HTMLElement>('.navigable')
      if (!root) return
      const buttons = Array.from(root.querySelectorAll<HTMLElement>('[data-nav]')).filter(
        (b) => b.offsetWidth && !(b as HTMLButtonElement).disabled,
      )
      const isTyping =
        document.activeElement instanceof HTMLInputElement && document.activeElement.type === 'text'
      if (isTyping) {
        if (k === 'Enter' || k === 'Escape') (document.activeElement as HTMLElement).blur()
        return
      }
      if (
        ![
          'ArrowDown',
          'ArrowUp',
          'ArrowRight',
          'ArrowLeft',
          'Enter',
          'Escape',
          'Backspace',
          'KeyC',
          'KeyO',
        ].includes(k)
      )
        return
      setController(gamepad)
      if (k === 'Escape' || k === 'Backspace') {
        actions.current.back()
        return
      }
      if (k === 'KeyC') {
        actions.current.help()
        return
      }
      if (k === 'KeyO') {
        root.querySelector<HTMLButtonElement>('.header-actions [title="Settings"]')?.click()
        return
      }
      if (!buttons.length) return
      const focused = document.activeElement as HTMLElement
      const active =
        root.contains(focused) && focused.matches('[data-nav],button,a,input')
          ? focused
          : buttons.find((b) => b.hasAttribute('data-primary')) || buttons[0]
      if (k === 'Enter') {
        active.click()
        return
      }
      const direction = k === 'ArrowDown' || k === 'ArrowRight' ? 1 : -1
      if (k === 'ArrowLeft' || k === 'ArrowRight') {
        const cycle = active.closest('.cycle')
        if (cycle) {
          cycle.querySelectorAll('button')[direction > 0 ? 2 : 0].click()
          active.focus()
          return
        }
        if (active instanceof HTMLInputElement) {
          if (direction > 0) active.stepUp()
          else active.stepDown()
          active.dispatchEvent(new Event('input', { bubbles: true }))
          return
        }
      }
      buttons[wrap(buttons.indexOf(active) + direction, buttons.length)]?.focus({ preventScroll: false })
      sound.tap()
    }
    function keydown(e: KeyboardEvent) {
      const text = e.target instanceof HTMLInputElement && e.target.type === 'text'
      if (
        !text &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', 'Backspace', 'KeyC'].includes(
          e.code,
        )
      )
        e.preventDefault()
      if (!e.repeat || e.code.startsWith('Arrow')) press(e.code, false)
    }
    function poll() {
      for (const k of drainNavEdges()) {
        sound.unlock()
        press(k, true)
      }
      raf = requestAnimationFrame(poll)
    }
    primeNavEdges()
    poll()
    window.addEventListener('keydown', keydown)
    const pointer = () => setController(false)
    window.addEventListener('pointerdown', pointer)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('pointerdown', pointer)
    }
  }, [key])
  return controller
}

export function Action({
  children,
  onClick,
  secondary = false,
  primary = false,
  icon = true,
}: {
  children: ReactNode
  onClick: () => void
  secondary?: boolean
  primary?: boolean
  icon?: boolean
}) {
  return (
    <button
      data-nav
      data-primary={primary || undefined}
      className={`action ${secondary ? 'secondary' : ''}`}
      onClick={onClick}
    >
      <span>{children}</span>
      {icon && <ChevronsRight aria-hidden="true" />}
    </button>
  )
}
export function Cycle({
  label,
  choices,
  index,
  onChange,
}: {
  label: string
  choices: string[]
  index: number
  onChange: (i: number) => void
}) {
  const step = (d: number) => onChange(wrap(index + d, choices.length))
  return (
    <div className="cycle rowline">
      <span>{label}</span>
      <div>
        <button aria-label={`Previous ${label}`} tabIndex={-1} onClick={() => step(-1)}>
          <ChevronLeft />
        </button>
        <button data-nav aria-label={`${label}: ${choices[index]}`} onClick={() => step(1)}>
          {choices[index]}
        </button>
        <button aria-label={`Next ${label}`} tabIndex={-1} onClick={() => step(1)}>
          <ChevronRight />
        </button>
      </div>
    </div>
  )
}
export function Home({ choose, daily }: { choose: (entry: Entry) => void; daily: string }) {
  const [index, setIndex] = useState(0)
  function select(i: number) {
    if (i !== index) {
      setIndex(i)
      sound.tap()
    }
  }
  return (
    <main className="front flex flex-col justify-center">
      <Brand />
      <nav aria-label="Main menu" className="main-menu">
        {entries.map(([value, label, Icon], i) => (
          <button
            key={value}
            data-nav
            data-primary={index === i || undefined}
            onMouseEnter={(e) => {
              select(i)
              if (document.activeElement instanceof HTMLElement && document.activeElement !== e.currentTarget)
                document.activeElement.blur()
            }}
            onFocus={() => select(i)}
            className={`menu-item ${index === i ? 'current' : ''}`}
            onClick={() => choose(value)}
          >
            <span className="menu-highlight ink" />
            <span className="menu-edge" />
            <Icon
              className="menu-icon"
              strokeWidth={2.3}
              fill={i === 0 ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            <span className="menu-text">{label}</span>
            {value === 'daily' && <em className="menu-badge" aria-hidden="true">{daily}</em>}
            <ChevronsRight className="chevrons" strokeWidth={3} aria-hidden="true" />
          </button>
        ))}
      </nav>
    </main>
  )
}

export function Header({
  save,
  home,
  back,
  mute,
  settings,
  team,
}: {
  save: Save
  home: boolean
  back: () => void
  mute: () => void
  settings: () => void
  team: () => void
}) {
  const [full, setFull] = useState(!!document.fullscreenElement)
  const [denied, setDenied] = useState(false)
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  async function toggle() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setDenied(true)
      setTimeout(() => setDenied(false), 3500)
    }
  }
  return (
    <header className="topbar flex justify-between items-center">
      {home ? (
        <button className="team-link" onClick={team} title="My Team">
          <Identity save={save} />
        </button>
      ) : (
        <button className="back-button flex items-center gap-2" onClick={back}>
          <ArrowLeft /> Back
        </button>
      )}
      <div className="header-actions flex items-center">
        <button title={save.settings.muted ? 'Unmute' : 'Mute'} onClick={mute}>
          {save.settings.muted ? <VolumeX /> : <Volume2 />}
        </button>
        <button title="Settings" onClick={settings}>
          <Settings />
        </button>
        <i />
        <button title={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggle}>
          {full ? <Minimize /> : <Maximize />}
        </button>
        {denied && <span className="notice">Fullscreen unavailable in this window</span>}
      </div>
    </header>
  )
}
export function Footer({
  controller,
  home,
  back,
  help,
  alpha,
  feedback,
}: {
  controller: boolean
  home: boolean
  back: () => void
  help: () => void
  alpha: () => void
  feedback?: () => void
}) {
  const alphaOn = alphaEnabled()
  const { version, build } = alphaBuild()
  return (
    <footer className="foot flex items-center justify-between">
      <div className="flex items-center foot-left">
        <span className="keyhint">
          {controller ? (
            <kbd>D-pad</kbd>
          ) : (
            <>
              <kbd>
                <ArrowUp />
              </kbd>
              <kbd>
                <ArrowDown />
              </kbd>
            </>
          )}
          <b>Navigate</b>
        </span>
        <span className="keyhint">
          <kbd>{controller ? 'A' : 'Enter'}</kbd>
          <b>Select</b>
        </span>
        {!home && (
          <button className="keyhint" onClick={back}>
            <kbd>{controller ? 'B' : 'Esc'}</kbd>
            <b>Back</b>
          </button>
        )}
      </div>
      <div className="foot-right flex items-center">
        {alphaOn && feedback && (
          <button className="keyhint" data-nav onClick={feedback} title="Send feedback">
            <MessageSquarePlus aria-hidden="true" />
            <b>Feedback</b>
          </button>
        )}
        <button className="keyhint" onClick={help} title="Controls (C)">
          {controller ? <kbd>View</kbd> : <Gamepad2 />}
          <b>Controls</b>
        </button>
        <button
          className="version"
          onClick={alpha}
          title={alphaOn ? `Private alpha build ${build}` : 'What is in this alpha?'}
        >
          {alphaOn ? `${version} · ${build.slice(0, 7)}` : 'ALPHA 0.2.0'}
        </button>
      </div>
    </footer>
  )
}

export function Title({ over, children }: { over: string; children: ReactNode }) {
  return (
    <div className="title">
      <div className="eyebrow">{over}</div>
      <h2 className="ink">{children}</h2>
    </div>
  )
}
export function Overlay({
  close,
  children,
  wide = false,
}: {
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">
        <button className="x-btn" onClick={close} aria-label="Close">
          <X />
        </button>
        {children}
      </section>
    </div>
  )
}
export function Guide({
  close,
  value,
  update,
}: {
  close: () => void
  value: Prefs
  update: (s: Prefs) => void
}) {
  const [listening, setListening] = useState<ActionKey | null>(null)
  useEffect(() => {
    if (!listening) return
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.code === 'Escape') {
        setListening(null)
        return
      }
      const next = rebind(value.binds, listening, e.code)
      update({ ...value, binds: next, preset: matchPreset(next) })
      setListening(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [listening, value, update])
  const presetNames = [...CONTROL_PRESETS.map((p) => p.name), ...(value.preset === 'custom' ? ['Custom'] : [])]
  const presetIndex =
    value.preset === 'custom' ? CONTROL_PRESETS.length : CONTROL_PRESETS.findIndex((p) => p.id === value.preset)
  return (
    <>
      <Title over="Field guide & bindings">Controls</Title>
      <p className="copy">
        Pick a preset or click any key to rebind it. Mouse LMB / RMB shoot and focus; middle click pumps.
        When tagged out, switch to any live teammate with {keyLabel(value.binds.takeover)}.
      </p>
      <Cycle
        label="Control preset"
        choices={presetNames}
        index={Math.max(0, presetIndex)}
        onChange={(i) => {
          if (i < CONTROL_PRESETS.length) {
            const p = CONTROL_PRESETS[i]
            update({ ...value, preset: p.id, binds: presetBinds(p.id) })
          }
        }}
      />
      <div className="key-table key-table-scroll">
        <div>
          <b>Action</b>
          <b>Keyboard</b>
          <b>Xbox</b>
        </div>
        <div>
          <span>Shoot / focus</span>
          <strong>LMB / RMB</strong>
          <strong>RT / LT</strong>
        </div>
        <div>
          <span>Look / cycle camera</span>
          <strong>Mouse / Arrows</strong>
          <strong>RS / D-pad</strong>
        </div>
        {ACTION_META.map((a) => (
          <div key={a.id}>
            <span>{a.label}</span>
            <button
              type="button"
              data-nav
              className={`bind-btn ${listening === a.id ? 'listening' : ''}`}
              onClick={() => setListening(listening === a.id ? null : a.id)}
            >
              {listening === a.id ? 'Press a key…' : keyLabel(value.binds[a.id])}
            </button>
            <strong>{a.pad}</strong>
          </div>
        ))}
        <div>
          <span>Range: switch marker / reset</span>
          <strong>[ ] / N</strong>
          <strong>—</strong>
        </div>
      </div>
      <p className="copy hint">
        Click a binding and press any key (Esc cancels). Conflicting keys swap automatically.
      </p>
      <div className="setting-buttons flex items-center justify-between gap-4">
        <Action onClick={close} primary>
          Done
        </Action>
        <button
          data-nav
          className="text-button"
          onClick={() => {
            setListening(null)
            update({ ...value, preset: 'default', binds: defaultBinds() })
          }}
        >
          Reset defaults
        </button>
      </div>
    </>
  )
}
export function SettingsPanel({
  value,
  update,
  help,
  close,
  save,
  replace,
}: {
  value: Prefs
  update: (s: Prefs) => void
  help: () => void
  close: () => void
  save: Save
  replace: (s: Save) => void
}) {
  const file = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState('')
  const [telemetry, setTelemetry] = useState(() => consentState() === 'granted')
  useEffect(() => {
    track('settings_open')
  }, [])
  function exportCareer() {
    const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `breakout-career-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
    track('save_export', { ok: true })
    setNotice('Career file downloaded.')
  }
  async function importCareer(file: File) {
    if (file.size > 200_000) return setNotice('That file is too large for a career save.')
    try {
      const text = await file.text()
      const raw = JSON.parse(text)
      if (raw?.version !== 1 || typeof raw.name !== 'string') throw new Error('not a career')
      replace(readSave(text))
      track('save_import', { ok: true })
      setNotice('Career imported. Open My Team to see the record.')
    } catch {
      track('save_import', { ok: false })
      setNotice('That file is not a Breakout career.')
    }
  }
  function slider(label: string, id: 'volume' | 'sensitivity' | 'stick' | 'fov', min = 0, max = 100) {
    return (
      <label className="slider rowline">
        <span>{label}</span>
        <input
          type="range"
          data-nav
          min={min}
          max={max}
          step={1}
          value={value[id]}
          onInput={(e) => update({ ...value, [id]: +e.currentTarget.value })}
          readOnly={false}
          onChange={() => {}}
        />
        <b>{value[id]}</b>
      </label>
    )
  }
  function toggle(label: string, id: 'muted' | 'motion' | 'music' | 'invert') {
    return (
      <button className="rowline toggle" data-nav onClick={() => update({ ...value, [id]: !value[id] })}>
        <span>{label}</span>
        <b>{value[id] ? 'On' : 'Off'}</b>
        <i className={value[id] ? 'on' : ''} />
      </button>
    )
  }
  return (
    <>
      <Title over="Preferences">Settings</Title>
      <div className="options">
        {slider('Volume', 'volume')}
        {toggle('Mute audio', 'muted')}
        {toggle('Menu music', 'music')}
        {slider('Mouse sensitivity', 'sensitivity', 1)}
        {slider('Stick sensitivity', 'stick', 1)}
        {toggle('Invert look', 'invert')}
        {slider('Field of view', 'fov', 58, 90)}
        {toggle('Camera motion', 'motion')}
        <Cycle
          label="Rendering"
          choices={['Performance', 'Balanced', 'High']}
          index={value.quality}
          onChange={(quality) => update({ ...value, quality })}
        />
        {alphaEnabled() && (
          <button
            className="rowline toggle"
            data-nav
            onClick={() => {
              const next = !telemetry
              setTelemetry(next)
              grantConsent(next)
            }}
          >
            <span>Anonymous telemetry</span>
            <b>{telemetry ? 'On' : 'Off'}</b>
            <i className={telemetry ? 'on' : ''} />
          </button>
        )}
      </div>
      {alphaEnabled() && (
        <p className="copy hint">
          Telemetry records gameplay events and performance only — no account, email or IP. You can turn
          it off at any time. <a href="https://playprojectbreakout.com/privacy.html" target="_blank" rel="noreferrer">Privacy notice</a>.
        </p>
      )}
      <div className="setting-buttons flex items-center justify-between gap-4">
        <Action primary onClick={close}>
          Apply
        </Action>
        <button data-nav className="text-button" onClick={help}>
          Controls
        </button>
        <button data-nav className="text-button" onClick={() => update(defaultSettings())}>
          Reset
        </button>
      </div>
      <div className="download-links save-transfer">
        <button data-nav className="text-button" onClick={exportCareer}>
          <Download />
          Export career
        </button>
        <button data-nav className="text-button" onClick={() => file.current?.click()}>
          <Upload />
          Import career
        </button>
        <input
          ref={file}
          hidden
          type="file"
          accept="application/json,.json"
          onChange={(e) => {
            const picked = e.currentTarget.files?.[0]
            if (picked) importCareer(picked)
            e.currentTarget.value = ''
          }}
        />
      </div>
      <p className="copy hint" aria-live="polite">
        {notice || 'No account: the file carries your callsign, XP, record, kit and settings.'}
      </p>
      {alphaEnabled() ? (
        <p className="copy hint">
          Private alpha. Use <b>Feedback</b> in the footer to send a bug, confusion or idea with build diagnostics.
        </p>
      ) : (
        <a
          className="text-button report-link"
          data-nav
          href="https://github.com/AccurateTLM13/project-breakout/issues/new?template=playtest.yml"
          target="_blank"
          rel="noreferrer"
        >
          Report a playtest <ArrowRight />
        </a>
      )}
      {navigator.userAgent.includes('Electron/') && (
        <div className="download-links">
          <button data-nav className="text-button" onClick={() => window.close()}>
            Quit to desktop
          </button>
        </div>
      )}
    </>
  )
}

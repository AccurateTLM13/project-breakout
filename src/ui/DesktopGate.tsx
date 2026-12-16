import { ChevronsRight, Monitor, Smartphone } from 'lucide-react'

const GATE_KEY = 'breakout.gate.v1'
const REPORT = 'https://github.com/AccurateTLM13/project-breakout/issues/new?template=playtest.yml'

/** True on a phone-sized touch device that has not dismissed the notice this session. */
export function needsDesktop() {
  try {
    if (sessionStorage.getItem(GATE_KEY) === '1') return false
  } catch {
    /* storage may be unavailable; the gate is still safe to show once per load */
  }
  const coarse = matchMedia('(pointer: coarse)').matches
  const fine = matchMedia('(pointer: fine)').matches
  const touch = (navigator.maxTouchPoints ?? 0) > 0 || coarse
  if (touch && Math.min(innerWidth, innerHeight) < 720) return true
  // Touch-primary devices (iPads without a pointing device) cannot play the
  // pointer-lock match properly and are the ones that hit WebGL failures.
  // Exemptions: console browsers (Xbox Edge — gamepad is the primary input and
  // the standard-mapping pad path needs no pointer lock) and non-iOS devices
  // with the Gamepad API (Android TV/tablets with a paired controller).
  if (coarse && !fine) {
    const ua = navigator.userAgent || ''
    if (/xbox/i.test(ua)) return false
    if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 0))
      return true
    return !('getGamepads' in navigator)
  }
  return false
}

export function DesktopGate({ close }: { close: () => void }) {
  function dismiss() {
    try {
      sessionStorage.setItem(GATE_KEY, '1')
    } catch {
      /* session-only */
    }
    close()
  }
  return (
    <div className="device-gate" role="dialog" aria-modal="true" aria-labelledby="device-title">
      <div className="stack device-card">
        <div className="title">
          <div className="eyebrow">PROJECT BREAKOUT / ALPHA</div>
          <h2 id="device-title">Best on desktop</h2>
        </div>
        <p className="copy">
          This alpha is built around WASD, mouse look and fire. A phone can load the page, but it
          cannot play the match properly yet.
        </p>
        <ol className="alpha-steps">
          <li className="alpha-step">
            <Monitor aria-hidden="true" />
            <span>Open this page on a desktop or laptop with a keyboard and mouse.</span>
          </li>
          <li className="alpha-step">
            <Smartphone aria-hidden="true" />
            <span>On a tablet, connect a keyboard and mouse or a standard gamepad.</span>
          </li>
        </ol>
        <div className="setting-buttons flex items-center justify-between gap-4">
          <button className="action" data-nav data-primary onClick={dismiss}>
            <ChevronsRight />
            Continue anyway
          </button>
          <a className="text-button" href={REPORT} target="_blank" rel="noreferrer">
            Report a problem
          </a>
        </div>
      </div>
    </div>
  )
}

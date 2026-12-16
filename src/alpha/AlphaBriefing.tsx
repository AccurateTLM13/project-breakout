import { Activity, CalendarDays, MessageSquare, ShieldCheck, Trophy } from 'lucide-react'
import { alphaBuild } from './telemetry'

export function AlphaBriefing({ choose }: { choose: (granted: boolean) => void }) {
  const { version, build } = alphaBuild()
  return (
    <section className="stack alpha-briefing" aria-labelledby="alpha-briefing-title">
      <div className="title">
        <div className="eyebrow">
          PRIVATE ALPHA / {version} / {build.slice(0, 8)}
        </div>
        <h2 className="ink" id="alpha-briefing-title">
          Welcome to the test
        </h2>
      </div>
      <p className="copy">
        You are one of 30 invited testers. This is the current game, not a demo: play it, break it,
        and tell us what you think. Progress can change between builds, so export your career from
        Settings if a run matters.
      </p>
      <ol className="alpha-steps">
        <li className="alpha-step">
          <Trophy aria-hidden="true" />
          <span>Take the Raptors through a Cup qualifier.</span>
        </li>
        <li className="alpha-step">
          <CalendarDays aria-hidden="true" />
          <span>Play today's Daily Breakout and try to beat your best.</span>
        </li>
        <li className="alpha-step">
          <MessageSquare aria-hidden="true" />
          <span>Use Feedback whenever something confuses or delights you.</span>
        </li>
      </ol>
      <div className="alpha-consent">
        <ShieldCheck aria-hidden="true" />
        <div>
          <strong>Optional anonymous telemetry</strong>
          <p>
            If you allow it, the alpha records gameplay events (mode, match outcomes, timing) and
            performance so we can see where players get stuck. No account, no ads, no personal data
            in events. You can turn it off later in Settings.{' '}
            <a href="https://playprojectbreakout.com/privacy.html" target="_blank" rel="noreferrer">
              Privacy notice
            </a>
            .
          </p>
        </div>
      </div>
      <div className="setting-buttons flex items-center justify-between gap-4 alpha-choice">
        <button className="action" data-nav data-primary onClick={() => choose(true)}>
          <Activity />
          Share anonymous data
        </button>
        <button className="text-button" data-nav onClick={() => choose(false)}>
          Play without sharing
        </button>
      </div>
      <p className="copy hint">
        Invited testers only, 18+. Please do not share the alpha link. Desktop browser, keyboard and
        mouse or standard gamepad.
      </p>
    </section>
  )
}

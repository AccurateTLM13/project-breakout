import { ChevronsRight, Eye, Target, Trophy } from 'lucide-react'

export function AlphaWelcome({
  close,
  cup,
  quick,
}: {
  close: () => void
  cup: () => void
  quick: () => void
}) {
  return (
    <section className="stack" aria-labelledby="alpha-welcome-title">
      <div className="title">
        <div className="eyebrow">PROJECT BREAKOUT / PUBLIC ALPHA</div>
        <h2 className="ink" id="alpha-welcome-title">
          Welcome to the alpha
        </h2>
      </div>
      <p className="copy">
        This is a free browser alpha — no account, no install. Progress saves in this browser.
      </p>
      <ol className="alpha-steps">
        <li className="alpha-step">
          <Eye aria-hidden="true" />
          <span>Read the field and pick a breakout before the horn.</span>
        </li>
        <li className="alpha-step">
          <Target aria-hidden="true" />
          <span>One hit puts you out for the point. Tag all five or hit the buzzer.</span>
        </li>
        <li className="alpha-step">
          <Trophy aria-hidden="true" />
          <span>
            Take the Raptors through the Breakout Cup. Every completed match trains the squad.
          </span>
        </li>
      </ol>
      <p className="copy hint">
        WASD move · mouse look · LMB fire · Shift sprint · Space dive · Esc pause
      </p>
      <div className="setting-buttons flex items-center justify-between gap-4">
        <button type="button" data-nav data-primary className="action" onClick={cup}>
          <span>Start the cup</span>
          <ChevronsRight aria-hidden="true" />
        </button>
        <button type="button" data-nav className="text-button" onClick={quick}>
          Quick match
        </button>
        <button type="button" data-nav className="text-button" onClick={close}>
          Look around
        </button>
      </div>
      <p className="copy hint">Desktop browser · keyboard and mouse or standard gamepad</p>
    </section>
  )
}

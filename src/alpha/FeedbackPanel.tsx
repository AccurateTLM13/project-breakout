import { useState } from 'react'
import { ClipboardCheck, Send } from 'lucide-react'
import { Action, Title } from '../ui/Menu'
import { copyDiagnostics, sendFeedback, track } from './telemetry'

type Kind = 'bug' | 'confusion' | 'idea' | 'other'
type Severity = 'blocker' | 'major' | 'minor' | 'polish'

const KINDS: [Kind, string][] = [
  ['bug', 'Bug'],
  ['confusion', 'Confusion'],
  ['idea', 'Idea'],
  ['other', 'Other'],
]
const SEVERITIES: [Severity, string][] = [
  ['blocker', 'Blocker'],
  ['major', 'Major'],
  ['minor', 'Minor'],
  ['polish', 'Polish'],
]

export function FeedbackPanel({ close }: { close: () => void }) {
  const [kind, setKind] = useState<Kind>('bug')
  const [severity, setSeverity] = useState<Severity>('minor')
  const [fun, setFun] = useState(0)
  const [message, setMessage] = useState('')
  const [expected, setExpected] = useState('')
  const [contact, setContact] = useState('')
  const [include, setInclude] = useState(true)
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [copied, setCopied] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (message.trim().length < 3 || state === 'sending') return
    setState('sending')
    try {
      const response = await sendFeedback(
        {
          type: kind,
          severity,
          fun: fun || undefined,
          message,
          expected,
          contact,
        },
        include,
      )
      if (!response.ok) throw new Error('send failed')
      track('feedback_submit', { type: kind, severity, fun, includeDiagnostics: include })
      setState('sent')
    } catch {
      setState('error')
    }
  }

  async function copy() {
    setCopied(await copyDiagnostics())
    setTimeout(() => setCopied(false), 2000)
  }

  if (state === 'sent') {
    return (
      <section className="stack">
        <Title over="Private alpha">Report received</Title>
        <p className="copy">Thanks — it is logged with the build, mode and diagnostics you chose.</p>
        <div className="action-row">
          <Action primary onClick={close}>
            Back to the game
          </Action>
        </div>
      </section>
    )
  }

  return (
    <section className="stack feedback-panel" aria-labelledby="feedback-title">
      <Title over="Private alpha">Send feedback</Title>
      <form className="feedback-form" onSubmit={submit}>
        <div className="feedback-row">
          <span className="feedback-label">Type</span>
          <div className="choice-pills">
            {KINDS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                data-nav
                className={`pill ${kind === value ? 'on' : ''}`}
                aria-pressed={kind === value}
                onClick={() => setKind(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="feedback-row">
          <span className="feedback-label">Severity</span>
          <div className="choice-pills">
            {SEVERITIES.map(([value, label]) => (
              <button
                key={value}
                type="button"
                data-nav
                className={`pill ${severity === value ? 'on' : ''}`}
                aria-pressed={severity === value}
                onClick={() => setSeverity(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <label className="feedback-row feedback-fun">
          <span className="feedback-label">Fun, right now</span>
          <span className="fun-row">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                data-nav
                className={`pill ${fun === n ? 'on' : ''}`}
                aria-pressed={fun === n}
                onClick={() => setFun(n)}
              >
                {n}
              </button>
            ))}
          </span>
        </label>
        <label className="feedback-field">
          <span>What happened?</span>
          <textarea
            required
            rows={4}
            maxLength={4000}
            value={message}
            onChange={(event) => setMessage(event.currentTarget.value)}
            placeholder="I called a push on Crosswind, the point ended, and..."
          />
        </label>
        <label className="feedback-field">
          <span>What did you expect? (optional)</span>
          <textarea
            rows={2}
            maxLength={2000}
            value={expected}
            onChange={(event) => setExpected(event.currentTarget.value)}
          />
        </label>
        <label className="feedback-field">
          <span>Contact for a follow-up (optional)</span>
          <input
            type="text"
            maxLength={200}
            value={contact}
            onChange={(event) => setContact(event.currentTarget.value)}
            placeholder="Email or Discord handle"
          />
        </label>
        <label className="feedback-check">
          <input type="checkbox" checked={include} onChange={(event) => setInclude(event.currentTarget.checked)} />
          Include build, browser, mode and performance diagnostics
        </label>
        {state === 'error' && (
          <p className="feedback-status error" role="alert">
            Could not send. Copy the diagnostics and post them in the Discord, or try again.
          </p>
        )}
        <div className="setting-buttons flex items-center justify-between gap-4">
          <button className="action" data-nav data-primary type="submit" disabled={state === 'sending'}>
            <Send />
            <span>{state === 'sending' ? 'Sending…' : 'Send report'}</span>
          </button>
          <button type="button" className="text-button" data-nav onClick={copy}>
            <ClipboardCheck />
            {copied ? 'Copied' : 'Copy diagnostics'}
          </button>
        </div>
      </form>
    </section>
  )
}

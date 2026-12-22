import { Component, type ErrorInfo, type ReactNode } from 'react'
import { alphaEnabled, copyDiagnostics, trackError } from '../alpha/telemetry'

interface State {
  error: Error | null
  copied: boolean
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, copied: false }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    trackError(`${error.message}\n${info.componentStack ?? ''}`, 'error-boundary')
  }

  async copy() {
    this.setState({ copied: await copyDiagnostics() })
  }

  render() {
    if (!this.state.error) return this.props.children
    const alpha = alphaEnabled()
    return (
      <div className="error-screen" role="alert">
        <section className="stack">
          <div className="title">
            <div className="eyebrow">PROJECT BREAKOUT / RECOVERY</div>
            <h2>The build hit an error</h2>
          </div>
          <p className="copy">
            {alpha
              ? 'Your progress is saved locally. Reload to continue, or copy the diagnostics and post them in the alpha Discord so we can reproduce it.'
              : 'Your progress is saved locally. Reload to continue; if this keeps happening, check your connection and try again.'}
          </p>
          <pre className="error-detail">{this.state.error.message}</pre>
          <div className="setting-buttons flex items-center gap-4">
            <button className="action" data-nav onClick={() => location.reload()}>
              Reload the build
            </button>
            <button className="text-button" data-nav onClick={() => this.copy()}>
              {this.state.copied ? 'Diagnostics copied' : 'Copy diagnostics'}
            </button>
          </div>
          <p className="copy hint">
            {alpha
              ? 'If reloading fails, report it with the build ID from the footer.'
              : 'If reloading fails, include the build ID from the footer when reporting the problem.'}
          </p>
        </section>
      </div>
    )
  }
}

import React, { useEffect } from 'react'

const RADIUS = 52
const LENGTH = 2 * Math.PI * RADIUS

/**
 * The loading wheel over the page while Add to Anki runs. The percentage is
 * cards written out of cards in the paper, reported by gui/bridge.py.
 */
export default function GenerateWheel({ phase, done, total }) {
  const checking = phase === 'checking'
  const share = checking ? 0 : (total ? done / total : 1)
  const pct = Math.floor(share * 100)

  // The line being edited keeps its cursor, but typing waits: the paper is
  // reloaded when the run ends, which would drop anything typed meanwhile.
  useEffect(() => {
    const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation() }
    const events = ['keydown', 'beforeinput', 'paste', 'cut', 'drop']
    events.forEach((n) => window.addEventListener(n, stop, true))
    return () => events.forEach((n) => window.removeEventListener(n, stop, true))
  }, [])

  const status = checking ? 'Checking your cards…'
    : phase === 'finishing' ? 'Finishing up…'
      : `Adding card ${done + 1} of ${total}`

  return (
    <div className="modal-overlay gen-wheel-overlay" onMouseDown={(e) => e.preventDefault()}>
      <div className="gen-wheel" role="progressbar" aria-label="Adding cards to Anki"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${pct}%, ${status}`}>
        <div className="gen-wheel-dial">
          <svg viewBox="0 0 120 120" width="132" height="132" aria-hidden="true">
            <circle className="gen-wheel-track" cx="60" cy="60" r={RADIUS} />
            <circle className="gen-wheel-fill" cx="60" cy="60" r={RADIUS}
              strokeDasharray={LENGTH} strokeDashoffset={LENGTH * (1 - share)}
              style={{ opacity: share ? 1 : 0 }} />
          </svg>
          <span className="gen-wheel-pct">{pct}%</span>
        </div>
        <div className="gen-wheel-title">Adding cards to Anki</div>
        <div className="gen-wheel-status">{status}</div>
      </div>
    </div>
  )
}

import { useCallback, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

// Smooth showing and hiding of the sidebar, the side panels and focus mode.
//
// Animating a width would lay the whole paper out again on every frame, which
// stutters on a long one. A view transition lays it out once and slides
// pictures of the parts from the old layout to the new (global.css, "Smooth
// panels"). Where the browser has none (Anki with an older Qt), or the
// computer is set to reduce motion, the change is immediate.
const moves = () => typeof document.startViewTransition === 'function' && !document.hidden &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches

let waiting = null
let latest = null

/** Runs a state change as a transition; changes made together share one. */
export function smoothly(change) {
  if (waiting) { waiting.push(change); return }
  if (!moves()) { change(); return }
  waiting = [change]
  // The parts are named for the browser only meanwhile: a name also changes
  // what is drawn above what.
  const root = document.documentElement
  root.classList.add('is-smooth')
  const transition = document.startViewTransition(() => {
    const changes = waiting
    waiting = null
    flushSync(() => changes.forEach((run) => run()))
  })
  latest = transition
  const done = () => { if (latest === transition) root.classList.remove('is-smooth') }
  transition.ready.catch(() => {}) // skipped by the next one: nothing to do
  transition.finished.then(done, done)
}

/**
 * useState whose changes are shown smoothly. Setting the value it already has
 * does nothing. `set(value, { now: true })` skips the animation.
 */
export function useSmoothState(initial) {
  const [value, setValue] = useState(initial)
  const last = useRef(initial)
  const set = useCallback((next, { now = false } = {}) => {
    const to = typeof next === 'function' ? next(last.current) : next
    if (to === last.current) return
    last.current = to
    if (now) setValue(to)
    else smoothly(() => setValue(to))
  }, [])
  return [value, set]
}

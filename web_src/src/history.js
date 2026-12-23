// Undo history for the open papers: one stack per paper, kept while the window
// is open, so switching tabs doesn't throw it away. No React here:
//   node --test web_src/src/history.test.mjs
import { stripApBlockId, extractApBlockSuffix, attachApSuffix } from './docLinks.js'

const MAX_STEPS = 100
const MAX_PAPERS = 12

/**
 * Give history the hidden card names Generate has just written: every line of
 * `text` that has none takes the one its identical line has in `source`.
 * Without this, undoing past a Generate would strip the names, and the next
 * Generate would replace those cards and lose their reviews.
 */
export function adoptAnchors(text, source) {
  const names = new Map()
  for (const l of source.split('\n')) {
    const suf = extractApBlockSuffix(l)
    if (!suf) continue
    const bare = stripApBlockId(l).trim()
    names.set(bare, names.has(bare) ? null : suf) // the same text twice: can't tell which
  }
  return text.split('\n').map((l) => {
    if (extractApBlockSuffix(l)) return l
    const bare = stripApBlockId(l).trim()
    const suf = bare && names.get(bare)
    if (!suf || text.includes(suf.trim())) return l
    names.set(bare, null) // one line per name
    return attachApSuffix(l, suf)
  }).join('\n')
}

/** Where the change from one text to the other ends in `to`: { line, column }. */
export function changeEnd(from, to) {
  let p = 0
  const max = Math.min(from.length, to.length)
  while (p < max && from[p] === to[p]) p++
  let s = 0
  while (s < max - p && from[from.length - 1 - s] === to[to.length - 1 - s]) s++
  let before = to.slice(0, to.length - s)
  // Whole lines came back: stand at the end of the last one, not after it.
  if (before.length > p && before.endsWith('\n')) before = before.slice(0, -1)
  const line = before.split('\n').length - 1
  return { line, column: before.length - (before.lastIndexOf('\n') + 1) }
}

export function createHistory() {
  const papers = new Map() // paper id -> { steps, carets, index }, least recent first
  let open = null

  const keep = (id, h) => {
    papers.delete(id)
    papers.set(id, h)
    if (papers.size > MAX_PAPERS) papers.delete(papers.keys().next().value)
    open = h
  }

  return {
    /** A paper was opened. Its steps are kept if its text is what they end at. */
    open(id, content) {
      const h = papers.get(id)
      if (h) {
        if (h.steps[h.index] === content) { keep(id, h); return }
        h.steps = h.steps.map((t) => adoptAnchors(t, content))
        if (h.steps[h.index] === content) { keep(id, h); return }
      }
      keep(id, { steps: [content], carets: [null], index: 0 })
    },
    /** Start over: the text was rewritten by something undo shouldn't cross. */
    reset(id, content) { keep(id, { steps: [content], carets: [null], index: 0 }) },
    /** Generate rewrote the open paper on disk (hidden names, flags). */
    rebase(content) {
      if (!open) return
      open.steps = open.steps.map((t) => adoptAnchors(t, content))
      if (open.steps[open.index] !== content) this.push(content)
    },
    forget(id) {
      if (papers.get(id) === open) open = null
      papers.delete(id)
    },
    /**
     * Record the text after an edit. `carets` ({ before, after }) says where
     * the cursor belongs on each side of it; without them it is worked out
     * from what changed, which can't tell which of two swapped lines moved.
     */
    push(content, carets = null) {
      if (!open || open.steps[open.index] === content) return
      open.steps = [...open.steps.slice(0, open.index + 1), content].slice(-MAX_STEPS)
      open.carets = [...open.carets.slice(0, open.index + 1), carets].slice(-MAX_STEPS)
      open.index = open.steps.length - 1
    },
    /** Undo (-1) or redo (1): { content, caret }, or null at the end. */
    step(dir) {
      if (!open) return null
      const next = open.steps[open.index + dir]
      if (next === undefined) return null
      const known = dir < 0 ? open.carets[open.index]?.before : open.carets[open.index + 1]?.after
      const caret = known || changeEnd(open.steps[open.index], next)
      open.index += dir
      return { content: next, caret }
    },
  }
}

// Paints find results over the page without touching its HTML, using the
// browser's CSS Custom Highlight API (::highlight(find-match) in global.css).
// Qt WebEngine before 6.5 lacks it; there, and wherever a match has no text of
// its own on screen (part of a formula, say), the current match's line gets an
// outline instead.
import { searchPattern } from './findReplace.js'

const CAN_PAINT = typeof CSS !== 'undefined' && !!CSS.highlights && typeof Highlight !== 'undefined'
// Things drawn on a line that aren't its text.
const CHROME = '.card-meta-side, .heading-meta, .heading-feynman, .cloze-badge, .block-card-sep, .block-bullet, .block-num, .block-lol-caret, .block-image-size, .code-head, button, textarea'

/** The text of an element with a way back to its text nodes. */
function textOf(el, gap) {
  const nodes = []
  let text = ''
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const node = walk.currentNode
    if (node.parentElement.closest(CHROME)) continue
    nodes.push({ node, at: text.length })
    text += node.data + gap
  }
  const spot = (i) => {
    let k = nodes.length - 1
    while (k > 0 && nodes[k].at > i) k--
    return [nodes[k].node, Math.min(i - nodes[k].at, nodes[k].node.length)]
  }
  return {
    text,
    range: (start, end) => {
      const r = document.createRange()
      const [endNode, endAt] = spot(end - 1)
      r.setStart(...spot(start))
      r.setEnd(endNode, endAt + 1)
      return r
    },
  }
}

export function clearFind(root) {
  if (CAN_PAINT) { CSS.highlights.delete('find-match'); CSS.highlights.delete('find-current') }
  root?.querySelectorAll('[data-find-current]').forEach((el) => el.removeAttribute('data-find-current'))
}

/** Paint every match under `root`, and `current` (an index) more strongly. */
export function paintFind(root, { matches, current, search, source, lines }) {
  clearFind(root)
  if (!root || !matches.length) return
  const rows = new Map()
  root.querySelectorAll('[data-line]').forEach((el) => {
    rows.set(Number(el.dataset.line) - (source ? 1 : 0), el)
  })
  // Matches by the row that draws them: a table draws all its lines in one.
  const byRow = new Map()
  matches.forEach((m, i) => {
    let line = m.line
    while (!rows.has(line) && line > 0 && lines[line].trim().startsWith('|')) line--
    if (!rows.has(line)) return
    if (!byRow.has(line)) byRow.set(line, [])
    byRow.get(line).push(i)
  })
  const ranges = []
  let currentRange = null
  for (const [line, found] of byRow) {
    const row = rows.get(line)
    let mine = []
    if (CAN_PAINT && source) {
      // Source view's layer holds the line exactly as it is written.
      const t = textOf(row, '')
      if (t.text === lines[line]) mine = found.map((i) => t.range(matches[i].start, matches[i].end))
    } else if (CAN_PAINT && !row.classList.contains('block-row-hidden')) {
      const el = row.querySelector('.block')
      if (el) {
        const t = textOf(el, row.querySelector('.code-line') ? '' : '\u0000')
        mine = [...t.text.matchAll(searchPattern(search))].map((m) => t.range(m.index, m.index + m[0].length))
      }
    }
    const k = found.indexOf(current)
    if (k !== -1 && mine.length === found.length) [currentRange] = mine.splice(k, 1)
    else if (k !== -1) row.setAttribute('data-find-current', '')
    ranges.push(...mine)
  }
  if (!CAN_PAINT) return
  if (ranges.length) CSS.highlights.set('find-match', new Highlight(...ranges))
  if (currentRange) {
    const h = new Highlight(currentRange)
    h.priority = 1
    CSS.highlights.set('find-current', h)
  }
}

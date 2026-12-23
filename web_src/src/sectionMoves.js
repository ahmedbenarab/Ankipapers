// The Outline's actions on whole sections: a heading and everything under it,
// up to the next heading of its level or higher (what the Outline counts).
// Lines are moved whole, so each keeps the hidden name that ties it to its card.
// No React here:  node --test web_src/src/sectionMoves.test.mjs
import { stripApBlockId } from './docLinks.js'
import { shiftLine, indentOf } from './blockMoves.js'
import { listHeadings } from './outline.js'

/** The Outline and the headings shown on cards stop at H3. */
const SHOWN = 3
const isBlank = (line) => stripApBlockId(line).trim() === ''
const trailingBlanks = (lines) => { let n = 0; while (n < lines.length && isBlank(lines[lines.length - 1 - n])) n++; return n }

/** The paper's headings, each with its section's last line and its parent. */
function sections(lines) {
  const list = listHeadings(lines.join('\n'))
  const open = []
  for (const h of list) {
    while (open.length && open[open.length - 1].level >= h.level) open.pop().end = h.index - 1
    h.end = lines.length - 1
    h.indent = indentOf(lines[h.index])
    h.parent = open[open.length - 1] || null
    open.push(h)
  }
  return list
}

const siblings = (list, s) => list.filter((h) => h.parent === s.parent && h.level === s.level)

/** Papers may indent what is under a heading or not: do as this one does. */
function childIndent(list, t) {
  const child = list.find((h) => h.parent === t)
  if (child) return child.indent
  const pair = list.find((h) => h.parent)
  return t.indent + (pair ? Math.max(0, pair.indent - pair.parent.indent) : 0)
}

/**
 * Put section `s` in front of line `at`, at a new level and indent. Returns
 * { lines, index, buried }: the heading's new line, and how many headings went
 * below H3. { error: 'deep' } if one would go below H6; null if nothing changes.
 */
function place(lines, list, s, { at, level, indent }) {
  const inside = list.filter((h) => h.index >= s.index && h.index <= s.end)
  const by = level - s.level
  if (inside.some((h) => h.level + by > 6)) return { error: 'deep' }
  let body = lines.slice(s.index, s.end + 1)
  for (const h of inside) body[h.index - s.index] = body[h.index - s.index].replace(/#+/, '#'.repeat(h.level + by))
  const least = Math.min(...body.filter((l) => !isBlank(l)).map(indentOf))
  const shift = Math.max(indent - s.indent, -least)
  body = body.map((l) => (isBlank(l) ? l : shiftLine(l, shift)))

  const stay = at >= s.index && at <= s.end + 1
  let head = lines.slice(0, s.index)
  let tail = lines.slice(s.end + 1)
  let index = s.index
  if (!stay) {
    // Keep a blank line between sections when the last one of the paper, which
    // needs none after it, changes places.
    if (!tail.length && !trailingBlanks(body)) {
      const n = trailingBlanks(head)
      if (n) { body = [...body, ...head.slice(-n)]; head = head.slice(0, -n) }
    }
    const rest = [...head, ...tail]
    const to = at > s.end ? at - (s.end - s.index + 1) : at
    index = to
    if (to === rest.length && !trailingBlanks(rest)) {
      const n = trailingBlanks(body)
      if (n) { body = [...body.slice(-n), ...body.slice(0, -n)]; index += n }
    }
    head = rest.slice(0, to)
    tail = rest.slice(to)
  }
  const out = [...head, ...body, ...tail]
  if (out.every((l, i) => l === lines[i])) return null
  return { lines: out, index, buried: inside.filter((h) => h.level <= SHOWN && h.level + by > SHOWN).length }
}

/** Where each action would put the section, or null when it can't. */
function spots(list, s) {
  const same = siblings(list, s)
  const above = same[same.indexOf(s) - 1]
  const below = same[same.indexOf(s) + 1]
  const keep = { level: s.level, indent: s.indent }
  const out = s.level - 1
  // Promoted, a section follows the one it was in, so those after it stay put.
  const after = s.parent?.level === out
  return {
    up: above ? { at: above.index, ...keep } : null,
    down: below ? { at: below.end + 1, ...keep } : null,
    promote: out < 1 ? null : { at: after ? s.parent.end + 1 : s.index, level: out, indent: after ? s.parent.indent : s.indent },
    demote: above && s.level < SHOWN ? { at: s.index, level: s.level + 1, indent: childIndent(list, above) } : null,
  }
}

const find = (lines, index) => {
  const list = sections(lines)
  return { list, s: list.find((h) => h.index === index) }
}

/** Which of up, down, promote and demote the heading at a line can do. */
export function sectionMoves(lines, index) {
  const { list, s } = find(lines, index)
  if (!s) return {}
  return Object.fromEntries(Object.entries(spots(list, s)).map(([k, v]) => [k, !!v]))
}

/**
 * up / down     past the section beside it, within the same parent
 * demote        under the section above it
 * promote       out of its parent, right after it
 */
export function moveSection(lines, index, action) {
  const { list, s } = find(lines, index)
  const spot = s && spots(list, s)[action]
  return spot ? place(lines, list, s, spot) : null
}

/** Drag a section `before`, `after` or `inside` (last under) another heading. */
export function dropSection(lines, index, target, where) {
  const { list, s } = find(lines, index)
  const t = list.find((h) => h.index === target)
  if (!s || !t || (t.index >= s.index && t.index <= s.end)) return null
  if (where === 'inside' && t.level >= SHOWN) return null
  return place(lines, list, s, {
    at: where === 'before' ? t.index : t.end + 1,
    level: where === 'inside' ? t.level + 1 : t.level,
    indent: where === 'inside' ? childIndent(list, t) : t.indent,
  })
}

/** Take a section out. Returns { lines, count }. */
export function deleteSection(lines, index) {
  const { s } = find(lines, index)
  if (!s) return null
  const left = [...lines.slice(0, s.index), ...lines.slice(s.end + 1)]
  return { lines: left.length ? left : [''], count: s.end - s.index + 1 }
}

const HIDDEN = /\s*(?:<!--.*?-->|\[\[[^\]]*\]\])/g
const HEADING = /^(\s*#{1,6}\s+)(.*)$/

/** A heading's words as written, without its [[tags]] and hidden comments. */
export function headingWords(line) {
  return (HEADING.exec(line)?.[2] ?? '').replace(HIDDEN, '').trim()
}

/** New words for a heading, its [[tags]] and hidden comments kept. */
export function renameHeading(line, words) {
  const m = HEADING.exec(line)
  const text = words.replace(/<!--|-->/g, '').replace(/\s+/g, ' ').trim()
  return m && text ? m[1] + text + (m[2].match(HIDDEN) || []).join('') : line
}

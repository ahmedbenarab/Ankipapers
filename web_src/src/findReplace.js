// Find and replace in the open paper: which text matches, and the replaced
// paper. No React here:  node --test web_src/src/findReplace.test.mjs
//
// Only text you can see counts. A line's hidden parts -- its indent, the
// <!--...--> comments that tie it to its Anki card and hold its tags and flag,
// where a link or picture points, a cloze's {{c1:: and tags like <b> -- are
// never matched, so Replace all can't unlink a card or break a picture.
import { codeLineMap } from './codeBlocks.js'

const HIDDEN = /^[ \t]+|<!--.*?-->|<\/?(?:sub|sup|b|i|u)>|\]\([^)]*\)|\{\{c\d+::/g
const HIDDEN_IN_CODE = /^[ \t]*(?:\u27B5[ \t]*)*|<!--.*?-->/g
const MASK = '\u0000'

/** The search as a RegExp (always global), or null when there is none. */
export function searchPattern({ query, matchCase = false, wholeWord = false }) {
  if (!query) return null
  const text = query.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')
  const body = wholeWord ? `(?<![\\p{L}\\p{N}_])${text}(?![\\p{L}\\p{N}_])` : text
  return new RegExp(body, matchCase ? 'gu' : 'giu')
}

/** Every match in the paper, in order: { line, start, end } within each line. */
export function findMatches(text, search) {
  const re = searchPattern(search)
  if (!re) return []
  const lines = text.split('\n')
  const code = codeLineMap(lines)
  const out = []
  lines.forEach((l, line) => {
    const blk = code.get(line)
    const shown = l.replace(blk && line !== blk.open ? HIDDEN_IN_CODE : HIDDEN, (m) => MASK.repeat(m.length))
    for (const m of shown.matchAll(re)) out.push({ line, start: m.index, end: m.index + m[0].length })
  })
  return out
}

/** The match at or after a place in the paper, else the first; -1 for none. */
export function matchFrom(matches, { line, column }) {
  if (!matches.length) return -1
  const i = matches.findIndex((m) => m.line > line || (m.line === line && m.start >= column))
  return i === -1 ? 0 : i
}

/** The paper with these matches replaced. The replacement is taken literally. */
export function replaceMatches(text, matches, replacement) {
  const lines = text.split('\n')
  for (let i = matches.length - 1; i >= 0; i--) {
    const { line, start, end } = matches[i]
    lines[line] = lines[line].slice(0, start) + replacement + lines[line].slice(end)
  }
  return lines.join('\n')
}

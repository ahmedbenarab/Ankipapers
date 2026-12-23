// The "/" menu: type / on an empty line to insert a card, heading, table and
// so on. What it offers, how typing narrows it, and the lines each choice
// writes. No React here:  node --test web_src/src/slashMenu.test.mjs
import { stripApBlockId, extractApBlockSuffix, attachApSuffix } from './docLinks.js'
import { parseTableRow } from './blockFormat.js'

// `lines` is what a choice writes, at the line's own indent; the text between
// « and » (or the spot, when it is empty) is where the cursor goes, selected.
// None of them is a card until it is filled in, so one left half done never
// turns into a "Question / Answer" card in Anki.
export const SLASH_ITEMS = [
  { id: 'basic', group: 'Cards', label: 'Basic card', syntax: '>>', words: 'question answer qa', lines: ['«Question» >>'] },
  { id: 'reversible', group: 'Cards', label: 'Reversible card', syntax: '<>', words: 'term definition both', lines: ['«Term» <>'] },
  { id: 'cloze', group: 'Cards', label: 'Cloze card', syntax: '{{ }}', words: 'blank gap hide fill', lines: ['{{«»}}'] },
  { id: 'list', group: 'Cards', label: 'List card', syntax: '+', words: 'steps order items', lines: ['«Prompt»', '    + '] },
  { id: 'supplement', group: 'Cards', label: 'Supplement', syntax: '&&', words: 'extra note background', lines: ['&& «»'] },
  { id: 'h1', group: 'Text', label: 'Heading 1', syntax: '#', words: 'h1 title', lines: ['# «»'] },
  { id: 'h2', group: 'Text', label: 'Heading 2', syntax: '##', words: 'h2 section', lines: ['## «»'] },
  { id: 'h3', group: 'Text', label: 'Heading 3', syntax: '###', words: 'h3 subsection', lines: ['### «»'] },
  { id: 'bullet', group: 'Text', label: 'Bullet list', syntax: '-', words: 'ul unordered point', lines: ['- «»'] },
  { id: 'numbered', group: 'Text', label: 'Numbered list', syntax: '1.', words: 'ol ordered', lines: ['1. «»'] },
  { id: 'quote', group: 'Text', label: 'Quote', syntax: '>', words: 'blockquote', lines: ['> «»'] },
  { id: 'table', group: 'Blocks', label: 'Table', syntax: '| |', words: 'grid columns rows', whole: true, lines: ['| «Column 1» | Column 2 |', '| --- | --- |', '|  |  |'] },
  { id: 'code', group: 'Blocks', label: 'Code block', syntax: '```', words: 'snippet program', whole: true, lines: ['```', '«»', '```'] },
  { id: 'image', group: 'Blocks', label: 'Image…', syntax: '', words: 'picture photo', lines: ['«»'], action: 'insertImage' },
  { id: 'divider', group: 'Blocks', label: 'Divider', syntax: '---', words: 'hr rule line separator', whole: true, lines: ['---', '«»'] },
]

/** What follows the "/" when a line's text is a menu search, else null. */
export function slashQuery(text) {
  const m = /^\/([\p{L}\p{N}][\p{L}\p{N} ]*)?$/u.exec(text ?? '')
  return m ? (m[1] || '').trim().toLowerCase() : null
}

/** The items a search leaves, best first: names, then other words for them. */
export function filterSlash(query) {
  if (!query) return SLASH_ITEMS
  const rank = (it) => {
    const label = it.label.toLowerCase()
    if (label.startsWith(query)) return 0
    if (label.split(' ').some((w) => w.startsWith(query))) return 1
    return it.words.split(' ').some((w) => w.startsWith(query)) ? 2 : 3
  }
  return SLASH_ITEMS.map((it) => [rank(it), it]).filter(([r]) => r < 3)
    .sort((a, b) => a[0] - b[0]).map(([, it]) => it)
}

/**
 * Write an item in place of the "/..." line. Returns the new lines and the
 * cursor: `line`, with `start`-`end` counted from the end of the indent.
 */
export function insertSlash(lines, index, item) {
  const old = lines[index]
  const indent = (stripApBlockId(old).match(/^[ \t]*/) || [''])[0]
  let caret = null
  const body = item.lines.map((l, k) => {
    const start = l.indexOf('«')
    if (start !== -1) caret = { line: index + k, start, end: l.indexOf('»') - 1 }
    return indent + l.replace(/[«»]/g, '')
  })
  // The line's hidden name stays with its text. A table, code block or divider
  // has no place for one.
  if (!item.whole) body[0] = attachApSuffix(body[0], extractApBlockSuffix(old))
  const out = [...lines]
  // Two tables that touch would read as one.
  if (item.id === 'table') {
    if (index + 1 < lines.length && parseTableRow(lines[index + 1])) body.push(indent)
    if (index > 0 && parseTableRow(lines[index - 1])) { body.unshift(indent); caret.line++ }
  }
  out.splice(index, 1, ...body)
  return { lines: out, caret }
}

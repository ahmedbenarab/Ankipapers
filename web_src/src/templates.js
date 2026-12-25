// Putting a template into a paper, and reading one for its preview. The ones
// that come with the app are in templateGallery.js, the user's own in
// core/templates.py.

import { parseTableRow, isTableSeparatorRow } from './blockFormat.js'
import { stripApBlockId } from './docLinks.js'

// What a new paper said before it started empty.
const PLACEHOLDER = 'Start writing your notes here...'

const written = (content) => (content || '').split('\n').map((l) => stripApBlockId(l).trim()).filter((l) => l && l !== PLACEHOLDER)

/** Nothing in the paper yet, except perhaps its title. */
export function isEmptyPaper(content) {
  const lines = written(content)
  return lines.length === 0 || (lines.length === 1 && /^#(\s|$)/.test(lines[0]))
}

/** The text with the paper's name for each "{name}" (but not in a cloze, {{name}}). */
export const fillName = (text, title) => text.replace(/(?<!\{)\{name\}/g, () => title)

/** The paper with a template in it: under the title, or below what is written. */
export function withTemplate(content, title, template) {
  const start = isEmptyPaper(content)
    ? (content || '').split('\n').filter((l) => written(l).length).join('\n') || `# ${title}`
    : content.trimEnd()
  return `${start}\n\n${fillName(template, title).trim()}\n`
}

/** A template's lines as pieces to draw: headings, cards, tables, lists... */
export function templatePieces(text) {
  const out = []
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = stripApBlockId(lines[i]).trim()
    const last = out[out.length - 1]
    if (line.startsWith('```')) {
      const code = []
      while (++i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i])
      out.push({ type: 'code', text: code.join('\n').trim() })
      continue
    }
    if (!line) continue
    const row = parseTableRow(line)
    if (row) {
      if (isTableSeparatorRow(line)) continue
      if (last?.type === 'table') last.rows.push(row)
      else out.push({ type: 'table', rows: [row] })
      continue
    }
    let m
    if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) out.push({ type: 'heading', level: m[1].length, text: m[2] })
    else if ((m = /^(\+|-|\d+\.)(?:\s+(.*))?$/.exec(line))) out.push({ type: m[1] === '+' ? 'item' : 'bullet', mark: m[1], text: m[2] || '' })
    else if ((m = /^>(?:\s+(.*))?$/.exec(line))) out.push({ type: 'quote', text: m[1] || '' })
    else if ((m = /^(.+?)\s*>>\s*(.*)$/.exec(line))) out.push({ type: 'basic', text: m[1], answer: m[2] })
    else if ((m = /^(.+?)\s*<>\s*(.*)$/.exec(line))) out.push({ type: 'reversible', text: m[1], answer: m[2] })
    else out.push({ type: line.includes('{{') ? 'cloze' : 'text', text: line })
  }
  // A heading with nothing under it gets blank lines, so it reads as a place to write.
  return out.map((p, i) => (p.type === 'heading' && (!out[i + 1] || out[i + 1].type === 'heading') ? { ...p, blank: true } : p))
}

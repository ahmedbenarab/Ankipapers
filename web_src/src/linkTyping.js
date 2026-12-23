// Typing [[ in a line offers papers and headings to link to. Picking one writes
// an ordinary link, [words](ap://...); typing on to ]] leaves [[tag]] and [[NH]]
// as they are. No React here:  node --test web_src/src/linkTyping.test.mjs
import { rankTargets } from './commandPalette.js'

/** The [[search the cursor is in: { from, query }, or null. */
export function linkQuery(text, caret) {
  const from = text.lastIndexOf('[[', caret - 2)
  if (from === -1 || caret < from + 2) return null
  const query = text.slice(from + 2, caret)
  return /^\s|[[\]\n]/.test(query) || query.length > 80 ? null : { from, query }
}

/** Where that search ends, taking in a ]] that is already there. */
export function linkEnd(text, { from, query }) {
  const end = from + 2 + query.length
  return text.startsWith(']]', end) ? end + 2 : end
}

/**
 * A title as a link's words. Brackets would end the link early, and cloze or
 * card marks would turn the line into a card.
 */
export function linkPhrase(title) {
  return title.replace(/\{\{(?:c\d+::)?(.*?)(?:::.*?)?\}\}/g, '$1').replace(/<\/?(?:b|i|u|sub|sup)>/gi, '')
    .replace(/>>|<>|[[\]]/g, ' ').replace(/\s+/g, ' ').trim() || 'link'
}

/** What to offer: recent papers until something is typed. Never the line itself. */
export function linkChoices({ targets, query, recent, openId, line, limit = 12 }) {
  const usable = targets.filter((t) => t.paperId !== openId || (!t.isDocument && t.lineIndex !== line))
  if (query.trim()) return rankTargets(usable, query.trim(), openId, limit)
  const docs = new Map(usable.filter((t) => t.isDocument).map((t) => [t.paperId, t]))
  return recent.map((id) => docs.get(id)).filter(Boolean).slice(0, limit)
}

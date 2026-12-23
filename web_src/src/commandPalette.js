// What the command palette (Ctrl+K) lists for a search: actions, and the
// papers and headings to go to. No React here:
//   node --test web_src/src/commandPalette.test.mjs
import { targetBreadcrumb } from './docLinks.js'

/** Lower case, without accents, so "resume" finds "Résumé". */
export const fold = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * How well `text` answers a folded search; lower is better, -1 is no match.
 * `extra` is weaker text to look in: other words for it, or where it sits.
 */
export function score(query, text, extra = '') {
  const t = fold(text)
  if (t === query) return 0
  if (t.startsWith(query)) return 1
  if (` ${t}`.replace(/[^\p{L}\p{N}]+/gu, ' ').includes(` ${query}`)) return 2
  if (t.includes(query)) return 3
  // Every word of the search somewhere, in any order: "export pdf", "pdf export".
  const words = ` ${t} ${fold(extra)}`.replace(/[^\p{L}\p{N}]+/gu, ' ')
  const parts = query.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  return parts.length && parts.every((p) => words.includes(` ${p}`)) ? 4 : -1
}

const ranked = (items, scoreOf, limit) => items
  .map((item, i) => ({ item, i, s: scoreOf(item) }))
  .filter((x) => x.s >= 0)
  .sort((a, b) => a.s - b.s || a.i - b.i)
  .slice(0, limit)

/** Papers and headings matching a search, best first. */
export function rankTargets(targets, query, openId, limit) {
  const q = fold(query)
  return rankedTargets(targets, q, openId, limit).map((x) => x.item)
}

const rankedTargets = (targets, q, openId, limit) => ranked(targets, (t) => {
  const s = score(q, t.text, targetBreadcrumb(t).join(' '))
  // Among equals: papers, then headings of the open paper, then big headings.
  return s < 0 ? s : s + (t.isDocument ? 0 : (t.paperId === openId ? 0.1 : 0.2) + t.level * 0.01)
}, limit)

/**
 * The rows to show, in order: { key, group, command } or { key, group, target }
 * or { key, group, create }.
 * - `commands`: { id, label, words, keys, deep }; a `deep` one shows only once
 *   something is typed.
 * - `targets`: buildTargetIndex() of the papers.
 * - `recent`: ids of the papers to offer before anything is typed.
 * A search starting with ">" looks through the actions only.
 */
export function paletteRows({ query, commands, targets, recent = [], openId = null }) {
  const only = query.trimStart().startsWith('>')
  const typed = (only ? query.trimStart().slice(1) : query).trim()
  const q = fold(typed)
  const commandRow = (c) => ({ key: `cmd:${c.id}`, group: 'Actions', command: c })
  if (!q) {
    const rows = commands.filter((c) => !c.deep).map(commandRow)
    if (only) return rows
    const docs = new Map(targets.filter((t) => t.isDocument).map((t) => [t.paperId, t]))
    return [...recent.filter((id) => docs.has(id)).map((id) => ({ key: `doc:${id}`, group: 'Recent papers', target: docs.get(id) })), ...rows]
  }
  const actions = ranked(commands, (c) => score(q, c.label, c.words), 12)
  if (only) return actions.map((x) => commandRow(x.item))
  const places = rankedTargets(targets, q, openId, 40)
  const actionRows = actions.map((x) => commandRow(x.item))
  const placeRows = places.map((x) => ({ key: x.item.key, group: 'Go to', target: x.item }))
  const placesFirst = places.length && (!actions.length || Math.floor(places[0].s) < actions[0].s)
  const rows = placesFirst ? [...placeRows, ...actionRows] : [...actionRows, ...placeRows]
  if (!targets.some((t) => t.isDocument && fold(t.text) === q)) rows.push({ key: 'create', group: 'New', create: typed })
  return rows
}

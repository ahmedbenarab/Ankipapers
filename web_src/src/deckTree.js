// The deck list (DeckPicker.jsx): Anki's "A::B::C" names as a tree, and the
// rows to show for what is open and what is typed. No React here:
//   node --test web_src/src/deckTree.test.mjs
import { fold } from './commandPalette.js'

/** Tidies a typed deck name: "Medicine :: Heart ::" is "Medicine::Heart". */
export const cleanDeckName = (name) => String(name).split('::').map((p) => p.trim()).filter(Boolean).join('::')

/** The decks a deck sits in, outermost first: "A::B::C" -> ["A", "A::B"]. */
export function parentsOf(name) {
  const parts = name.split('::')
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join('::'))
}

/** Top-level decks as { name, label, children }, each level in name order. */
export function buildDeckTree(names) {
  const top = []
  const byName = new Map()
  const add = (name) => {
    if (byName.has(name)) return byName.get(name)
    const cut = name.lastIndexOf('::')
    const node = { name, label: cut < 0 ? name : name.slice(cut + 2), children: [] }
    byName.set(name, node)
    ;(cut < 0 ? top : add(name.slice(0, cut)).children).push(node)
    return node
  }
  names.filter(Boolean).forEach(add)
  const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  const sort = (nodes) => {
    nodes.sort((a, b) => order.compare(a.label, b.label))
    nodes.forEach((n) => sort(n.children))
    return nodes
  }
  return sort(top)
}

/**
 * How well a deck answers a search; lower is better, -1 is no match. Every
 * word has to be in the full name and one of them in the deck's own, so
 * "medicine" finds that deck without listing all it holds, and "med heart"
 * finds Medicine::Heart.
 */
function rank(node, words) {
  const label = fold(node.label)
  const full = fold(node.name)
  if (!words.every((w) => full.includes(w))) return -1
  const own = words.filter((w) => label.includes(w))
  if (!own.length) return -1
  const best = Math.min(...own.map((w) => (label === w ? 0 : label.startsWith(w) ? 1
    : ` ${label.replace(/[^\p{L}\p{N}]+/gu, ' ')}`.includes(` ${w}`) ? 2 : 3)))
  return best + (words.length - own.length) * 0.1
}

/**
 * The rows to show, top to bottom: { node, depth, open, hit }, and the index
 * of the best match (-1 without a search or a match). `open` holds the names
 * of the decks unfolded by hand. A search shows the matching decks under the
 * decks they sit in (hit: false), whatever was folded.
 */
export function deckRows(tree, open, query = '') {
  const words = fold(query).split(/(?:::|\s)+/).filter(Boolean)
  const scores = new Map()
  const kept = new Set()
  const look = (node) => {
    const s = rank(node, words)
    if (s >= 0) scores.set(node, s)
    const inside = node.children.map(look).some(Boolean)
    if (s >= 0 || inside) kept.add(node)
    return kept.has(node)
  }
  if (words.length) tree.forEach(look)

  const rows = []
  let best = -1
  const walk = (nodes, depth) => {
    for (const node of nodes) {
      const all = open.has(node.name)
      const under = all ? node.children : node.children.filter((c) => kept.has(c))
      const hit = !words.length || scores.has(node)
      if (scores.has(node) && (best < 0 || scores.get(node) < scores.get(rows[best].node))) best = rows.length
      rows.push({ node, depth, open: under.length > 0, hit })
      walk(under, depth + 1)
    }
  }
  walk(words.length ? tree.filter((n) => kept.has(n)) : tree, 0)
  return { rows, best }
}

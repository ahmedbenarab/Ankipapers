// Moving, indenting and deleting whole blocks: the line edits behind dragging,
// Alt+Up / Alt+Down, and Tab / Delete on selected lines. No React here, so the
// rules can be tested alone:  node --test web_src/src/blockMoves.test.mjs
//
// A "block" is a line plus everything indented under it. A ``` block and a
// table each count as one line. Lines are always moved whole, so the hidden
// <!--ap:...--> name that ties a line to its Anki card travels with it.
import { stripApBlockId, reindentKeepingAnchor } from './docLinks.js'
import { codeLineMap } from './codeBlocks.js'
import { parseTableRow, isTableSeparatorRow } from './blockFormat.js'

export function findTableBounds(lines, rowIndex) {
  const isTableRow = (ln) => parseTableRow(ln) !== null
  if (!isTableRow(lines[rowIndex])) return null
  let start = rowIndex
  while (start > 0 && isTableRow(lines[start - 1])) start--
  let end = rowIndex
  while (end + 1 < lines.length && isTableRow(lines[end + 1])) end++
  if (start + 1 > end || !isTableSeparatorRow(lines[start + 1])) return null
  return { start, end }
}

const leadingWs = (line) => (stripApBlockId(line ?? '').match(/^[ \t]*/) || [''])[0]
export const indentOf = (line) => Math.floor(leadingWs(line).replace(/\t/g, '    ').length / 4)
const isBlank = (line) => stripApBlockId(line ?? '').trim() === ''

/** The rows a line is drawn with: a whole ``` block or table, else itself. */
function unitAt(lines, idx, codeMap = codeLineMap(lines)) {
  const code = codeMap.get(idx)
  if (code) return { start: code.open, end: code.close }
  return findTableBounds(lines, idx) || { start: idx, end: idx }
}

/**
 * The block at a line: { start, end, indent }, children included. A blank line
 * has no children: it only happens to sit above the lines below it.
 */
export function getBlockRangeAndIndent(lines, idx, codeMap = codeLineMap(lines)) {
  const unit = unitAt(lines, idx, codeMap)
  const indent = indentOf(lines[unit.start])
  let end = unit.end
  if (!isBlank(lines[unit.start])) {
    while (end + 1 < lines.length && indentOf(lines[end + 1]) > indent) end++
  }
  return { start: unit.start, end, indent }
}

/** The blocks a selection stands for, in order, none inside another. */
export function selectedBlocks(lines, selection) {
  const codeMap = codeLineMap(lines)
  const out = []
  for (const i of [...selection].sort((a, b) => a - b)) {
    if (i < 0 || i >= lines.length) continue
    if (out.length && i <= out[out.length - 1].end) continue
    out.push(getBlockRangeAndIndent(lines, i, codeMap))
  }
  return out
}

/** Shift a line by whole indent levels, keeping its anchor and any odd spaces. */
export function shiftLine(line, levels) {
  if (!levels) return line
  return reindentKeepingAnchor(line, (l) => {
    const ws = (l.match(/^[ \t]*/) || [''])[0]
    const width = ws.replace(/\t/g, '    ').length
    return ' '.repeat(Math.max(0, width + levels * 4)) + l.slice(ws.length)
  })
}

const range = (start, count) => Array.from({ length: count }, (_, i) => start + i)

/**
 * Alt+Up / Alt+Down. Past a sibling the block jumps the sibling's whole block;
 * past the edge of its parent it moves into the neighboring section, its
 * indent lowered only as far as the new spot needs.
 *
 * Returns { lines, start, from } (the moved lines now begin at `start`; `from`
 * lists where each was), or null when there is nowhere to go. `error: 'gap'` means the selected blocks
 * aren't next to each other.
 */
export function moveBlocks(lines, selection, dir) {
  const blocks = selectedBlocks(lines, selection)
  if (!blocks.length) return null
  for (let i = 1; i < blocks.length; i++) {
    if (blocks[i].start !== blocks[i - 1].end + 1) return { error: 'gap' }
  }
  const start = blocks[0].start
  const end = blocks[blocks.length - 1].end
  const solid = blocks.filter((b) => !isBlank(lines[b.start]))
  const indent = Math.min(...(solid.length ? solid : blocks).map((b) => b.indent))
  const codeMap = codeLineMap(lines)

  let at // insert before this line, counted before the block is taken out
  let newIndent = indent
  if (dir > 0) {
    const next = end + 1
    if (next >= lines.length) return null
    const nb = getBlockRangeAndIndent(lines, next, codeMap)
    if (isBlank(lines[next])) at = next + 1
    else if (nb.indent >= indent) at = nb.end + 1
    else {
      at = unitAt(lines, next, codeMap).end + 1
      newIndent = nb.indent + 1
    }
  } else {
    if (start === 0) return null
    let q = unitAt(lines, start - 1, codeMap).start
    if (!isBlank(lines[q])) {
      // Up to the sibling above (or the parent), over its nested lines and
      // any blank lines among them.
      while (q > 0 && (isBlank(lines[q]) || indentOf(lines[q]) > indent)) q = unitAt(lines, q - 1, codeMap).start
      if (indentOf(lines[q]) < indent) {
        const above = q > 0 ? unitAt(lines, q - 1, codeMap).start : -1
        const room = above >= 0 && !isBlank(lines[above]) ? indentOf(lines[above]) + 1 : indentOf(lines[q])
        newIndent = Math.min(indent, room)
      }
    }
    at = q
  }

  const moved = lines.slice(start, end + 1).map((l) => shiftLine(l, newIndent - indent))
  const rest = [...lines.slice(0, start), ...lines.slice(end + 1)]
  const to = at > start ? at - moved.length : at
  rest.splice(to, 0, ...moved)
  return { lines: rest, start: to, from: range(start, moved.length) }
}

/**
 * Drop the selected blocks at a target line. `where`:
 *   before  above the target, at its level
 *   after   below the target and everything under it, at its level
 *   first   right under the target, as its first child
 *   inside  as the target's last child
 * Returns { lines, start, from } as above, or null when the drop changes nothing or
 * would put a block inside itself.
 */
export function dropBlocks(lines, selection, target, where) {
  const blocks = selectedBlocks(lines, selection)
  if (!blocks.length || blocks.some((b) => target >= b.start && target <= b.end)) return null
  const t = getBlockRangeAndIndent(lines, target)
  const child = where === 'first' || where === 'inside'
  const at = where === 'before' ? t.start : where === 'first' ? unitAt(lines, target).end + 1 : t.end + 1
  const newIndent = t.indent + (child ? 1 : 0)

  const moved = []
  const gone = new Set()
  for (const b of blocks) {
    const levels = isBlank(lines[b.start]) ? 0 : newIndent - b.indent
    for (let i = b.start; i <= b.end; i++) { gone.add(i); moved.push(shiftLine(lines[i], levels)) }
  }
  const head = lines.slice(0, at).filter((_, i) => !gone.has(i))
  const tail = lines.slice(at).filter((_, i) => !gone.has(at + i))
  const out = [...head, ...moved, ...tail]
  if (out.every((l, i) => l === lines[i])) return null
  return { lines: out, start: head.length, from: [...gone] }
}

/**
 * Tab / Shift+Tab on selected lines: each block moves one level with its
 * children, by the same limit as Tab on one line (at most one level deeper
 * than the line above). Returns the new lines, or null when nothing moves.
 */
export function indentBlocks(lines, selection, dir) {
  const out = [...lines]
  let changed = false
  const blocks = selectedBlocks(lines, selection)
  for (let k = 0; k < blocks.length; k++) {
    const b = blocks[k]
    const allowed = dir < 0 ? b.indent > 0 : b.start > 0 && b.indent <= indentOf(out[b.start - 1])
    if (!allowed) {
      // Indenting the rest without the first would nest them under it.
      if (dir > 0 && k === 0) return null
      continue
    }
    for (let i = b.start; i <= b.end; i++) out[i] = shiftLine(out[i], dir)
    changed = true
  }
  return changed ? out : null
}

/** Delete the selected blocks. Returns { lines, count }. */
export function deleteBlocks(lines, selection) {
  const gone = new Set()
  for (const b of selectedBlocks(lines, selection)) for (const i of range(b.start, b.end - b.start + 1)) gone.add(i)
  const left = lines.filter((_, i) => !gone.has(i))
  return { lines: left.length ? left : [''], count: gone.size }
}

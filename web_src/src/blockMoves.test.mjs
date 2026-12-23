// Run with:  node --test web_src/src/blockMoves.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { moveBlocks, dropBlocks, indentBlocks, deleteBlocks, getBlockRangeAndIndent } from './blockMoves.js'

const A = '<!--ap:11111111-1111-1111-1111-111111111111-->'
const L = (s) => s.split('\n')
const move = (s, sel, dir) => moveBlocks(L(s), sel, dir)?.lines?.join('\n') ?? null
const drop = (s, sel, t, w) => dropBlocks(L(s), sel, t, w)?.lines.join('\n') ?? null

test('move past a sibling takes both blocks whole, anchors included', () => {
  const doc = `a >> b${A}\n    kid\nc\n    kid2`
  assert.equal(move(doc, [0], 1), `c\n    kid2\na >> b${A}\n    kid`)
  assert.equal(move(doc, [2], -1), `c\n    kid2\na >> b${A}\n    kid`)
  assert.equal(moveBlocks(L(doc), [0], 1).start, 2)
})

test('ends of the paper', () => {
  assert.equal(move('a\nb', [0], -1), null)
  assert.equal(move('a\nb', [1], 1), null)
})

test('blank lines are stepped over one at a time and own nothing', () => {
  assert.equal(move('a\n\nb', [0], 1), '\na\nb')
  assert.equal(move('a\n\nb', [2], -1), 'a\nb\n')
  assert.equal(getBlockRangeAndIndent(L('\n    x'), 0).end, 0)
})

test('last child moves into the next section and back', () => {
  const doc = 'P\n    x\nN\n    y'
  const down = 'P\nN\n    x\n    y'
  assert.equal(move(doc, [1], 1), down)
  assert.equal(move(down, [2], -1), doc)
})

test('first child of the first line comes out to its level', () => {
  assert.equal(move(`P\n    x${A}`, [1], -1), `x${A}\nP`)
})

test('a deep block is lowered as far as needed, with its children', () => {
  assert.equal(move('P\n    Q\n        x\n            k\nN', [2], 1), 'P\n    Q\nN\n    x\n        k')
})

test('code blocks and tables move, and are passed, whole', () => {
  const code = '```js\nlet a\n```\nx'
  assert.equal(move(code, [1], 1), 'x\n```js\nlet a\n```')
  assert.equal(move(code, [3], -1), 'x\n```js\nlet a\n```')
  const table = '| a | b |\n| --- | --- |\n| 1 | 2 |\nx'
  assert.equal(move(table, [0], 1), 'x\n| a | b |\n| --- | --- |\n| 1 | 2 |')
  assert.equal(move(table, [3], -1), 'x\n| a | b |\n| --- | --- |\n| 1 | 2 |')
})

test('several lines move together; scattered ones are refused', () => {
  assert.equal(move('a\nb\nc\nd', [0, 1], 1), 'c\na\nb\nd')
  assert.equal(moveBlocks(L('a\nb\nc\nd'), [0, 2], 1).error, 'gap')
})

test('drop before, after, first and inside', () => {
  const doc = 'a\nb\n    k\nc'
  assert.equal(drop(doc, [3], 0, 'before'), 'c\na\nb\n    k')
  assert.equal(drop(doc, [0], 1, 'after'), 'b\n    k\na\nc')
  assert.equal(drop(doc, [3], 1, 'first'), 'a\nb\n    c\n    k')
  assert.equal(drop(doc, [0], 1, 'inside'), 'b\n    k\n    a\nc')
  assert.equal(drop(doc, [2], 3, 'after'), 'a\nb\nc\nk')
})

test('a drop never goes inside itself, and no change is no edit', () => {
  assert.equal(drop('b\n    k', [0], 1, 'after'), null)
  assert.equal(drop('a\nb', [0], 1, 'before'), null)
})

test('scattered lines drop together at the target level', () => {
  assert.equal(drop(`a${A}\nb\n    c\nd`, [0, 2], 3, 'after'), `b\nd\na${A}\nc`)
})

test('indent and outdent a selection', () => {
  assert.equal(indentBlocks(L('p\na\nb'), [1, 2], 1).join('\n'), 'p\n    a\n    b')
  assert.equal(indentBlocks(L(`p\n    a${A}\n        k`), [1], -1).join('\n'), `p\na${A}\n    k`)
  assert.equal(indentBlocks(L('a\nb'), [0, 1], 1), null)
  assert.equal(indentBlocks(L('a\nb'), [0, 1], -1), null)
})

test('delete takes children, never leaves an empty paper', () => {
  assert.deepEqual(deleteBlocks(L('a\n    k\nb'), [0]), { lines: ['b'], count: 2 })
  assert.deepEqual(deleteBlocks(['a'], [0]), { lines: [''], count: 1 })
  assert.deepEqual(deleteBlocks(L('a\n\n    k'), [1]).lines, ['a', '    k'])
})

test('no move ever loses, repeats or rewrites a line', () => {
  let seed = 7
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n }
  for (let round = 0; round < 3000; round++) {
    const lines = Array.from({ length: 2 + rnd(9) }, (_, i) => rnd(6) ? '    '.repeat(rnd(4)) + 'line' + i : '')
    const sel = Array.from({ length: 1 + rnd(3) }, () => rnd(lines.length))
    const key = (ls) => ls.map((l) => l.trim()).sort().join('|')
    for (const r of [moveBlocks(lines, sel, 1), moveBlocks(lines, sel, -1),
      ...['before', 'after', 'first', 'inside'].map((w) => dropBlocks(lines, sel, rnd(lines.length), w))]) {
      if (r?.lines) assert.equal(key(r.lines), key(lines))
    }
  }
})

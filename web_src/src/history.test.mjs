// Run with:  node --test web_src/src/history.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHistory, adoptAnchors, changeEnd } from './history.js'

const A = '<!--ap:11111111-1111-1111-1111-111111111111-->'

test('each paper keeps its own steps across a switch', () => {
  const h = createHistory()
  h.open('p', 'one'); h.push('one two')
  h.open('q', 'other')
  assert.equal(h.step(-1), null)
  h.open('p', 'one two')
  assert.equal(h.step(-1).content, 'one')
  assert.equal(h.step(1).content, 'one two')
})

test('a paper changed elsewhere starts over', () => {
  const h = createHistory()
  h.open('p', 'one'); h.push('two')
  h.open('q', ''); h.open('p', 'rewritten')
  assert.equal(h.step(-1), null)
})

test('undo past Generate keeps the hidden card names', () => {
  const h = createHistory()
  h.open('p', 'q >> a'); h.push('q >> a\nnew')
  h.rebase(`q >> a${A}\nnew`)
  assert.equal(h.step(-1).content, `q >> a${A}`)
})

test('a name is never given out twice', () => {
  assert.equal(adoptAnchors('x\nx', `x${A}`), `x${A}\nx`)
  assert.equal(adoptAnchors(`x\ny${A}`, `x${A}`), `x\ny${A}`)
  assert.equal(adoptAnchors('x', `x${A}\nx${A.replace(/1/g, '2')}`), 'x')
})

test('a new edit drops the redo steps', () => {
  const h = createHistory()
  h.open('p', 'a'); h.push('b'); h.step(-1); h.push('c')
  assert.equal(h.step(1), null)
  assert.equal(h.step(-1).content, 'a')
})

test('the caret goes where the change was', () => {
  assert.deepEqual(changeEnd('a\nhello', 'a\nhel'), { line: 1, column: 3 })
  assert.deepEqual(changeEnd('a\nhel', 'a\nhello'), { line: 1, column: 5 })
  assert.deepEqual(changeEnd('a\nc', 'a\nb\nc'), { line: 1, column: 1 })
})

test('a move puts the caret back on the moved line', () => {
  const h = createHistory()
  h.open('p', 'a\nb')
  h.push('b\na', { before: { line: 0, column: 1 }, after: { line: 1, column: 1 } })
  h.push('b\nax')
  assert.deepEqual(h.step(-1).caret, { line: 1, column: 1 })
  assert.deepEqual(h.step(-1).caret, { line: 0, column: 1 })
  assert.deepEqual(h.step(1).caret, { line: 1, column: 1 })
})

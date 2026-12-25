// Run with:  node --test web_src/src/blockFormat.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { unwrapSegment, formatsAround, clozeWouldNest, clozeText, trimSelection } from './blockFormat.js'

const at = (s) => { const a = s.indexOf('['); const b = s.indexOf(']') - 1; return [s.replace(/[[\]]/g, ''), a, b] }
const off = (s, p, q) => unwrapSegment(...at(s), p, q)?.line ?? null

test('takes a mark off when it is right around the selection', () => {
  assert.equal(off('a ~~[b]~~ c', '~~', '~~'), 'a b c')
  assert.equal(off('a `[b]` c', '`', '`'), 'a b c')
  assert.equal(off('a {{[b]}} c', '{{', '}}'), 'a b c')
  assert.equal(off('a {{c12::[b]}} c', '{{', '}}'), 'a b c')
  assert.deepEqual(unwrapSegment(...at('a ~~[bc]~~'), '~~', '~~'), { line: 'a bc', selStart: 2, selEnd: 4 })
})

test('leaves anything else', () => {
  assert.equal(off('a [b] c', '~~', '~~'), null)
  assert.equal(off('$$[x]$$', '$', '$'), null)
  assert.equal(off('``[x]``', '`', '`'), null)
  assert.equal(off('{{c1::[b] c}}', '{{', '}}'), null)
})

test('lists the formats that are on', () => {
  const on = (s) => [...formatsAround(...at(s))]
  assert.deepEqual(on('a <b>[x]</b>'), ['bold'])
  assert.deepEqual(on('H<sub>[2]</sub>O'), ['subscript'])
  assert.deepEqual(on('{{c1::[x]}}'), ['cloze'])
  assert.deepEqual(on('a [x]'), [])
})

test('knows when a cloze would sit inside another', () => {
  const nests = (s) => clozeWouldNest(...at(s))
  assert.equal(nests('{{c1::[a] b}}'), true)
  assert.equal(nests('x [y {{a}}]'), true)
  assert.equal(nests('{{c1::[a]}}'), false)
  assert.equal(nests('{{a}} and [b]'), false)
})

// Marks the cursor with ^ in the result.
const cz = (s, same) => {
  const r = clozeText(...at(s), same)
  return r.error ? 'error' : r.line.slice(0, r.selStart) + '^' + r.line.slice(r.selEnd)
}

test('makes numbered clozes', () => {
  assert.equal(cz('the [heart ]pumps'), 'the {{c1::heart}}^ pumps')
  assert.equal(cz('{{c1::a}} {{c3::b}} [c]'), '{{c1::a}} {{c3::b}} {{c4::c}}^')
  assert.equal(cz('{{c1::a}} {{c2::b}} [c]', true), '{{c1::a}} {{c2::b}} {{c2::c}}^')
  assert.equal(cz('{{c2::a}} {{c1::b}} [c]', true), '{{c2::a}} {{c1::b}} {{c2::c}}^')
  assert.equal(cz('[a]', true), '{{c1::a}}^')
  assert.equal(cz('at [10:30]'), 'at {{c1::10:30}}^')
  assert.equal(cz('a [] b'), 'a {{c1::^}} b')
})

test('counts only its own line', () => {
  assert.equal(cz('{{c5::x}}\nthe [heart]\n{{c7::y}}'), '{{c5::x}}\nthe {{c1::heart}}^\n{{c7::y}}')
  assert.equal(cz('a[b\nc]d'), 'error')
  assert.equal(cz('[]\nb'), '{{c1::^}}\nb')
})

test('keeps markers and hidden names out of the cloze', () => {
  assert.equal(cz('[- heart<!--ap:1-->]'), '- {{c1::heart}}^<!--ap:1-->')
  assert.equal(cz('[## Heart]'), '## {{c1::Heart}}^')
  assert.equal(cz('heart<!--ap:1-->[]'), 'heart{{c1::^}}<!--ap:1-->')
})

test('never nests, and takes one off', () => {
  assert.equal(cz('[x {{c1::a}}]'), 'error')
  assert.equal(cz('{{c1::a[] b}}'), 'error')
  assert.equal(clozeText(...at('x {{c1::[a]}}')).line, 'x a')
})

test('trims spaces and refuses what cannot be formatted', () => {
  assert.deepEqual(trimSelection('the heart pumps', 4, 10), { start: 4, end: 9 })
  assert.equal(trimSelection('a   b', 1, 4), null)
  const table = '| a | b |\n| --- | --- |\n| c | d |'
  assert.deepEqual(trimSelection(table, 1, 4), { start: 2, end: 3 })
  assert.equal(trimSelection(table, 2, 7), null)
  assert.equal(trimSelection(table, 2, 30), null)
  assert.deepEqual(trimSelection('p | q', 0, 5), { start: 0, end: 5 })
})

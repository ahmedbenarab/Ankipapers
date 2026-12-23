// Run with:  node --test web_src/src/findReplace.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { findMatches, matchFrom, replaceMatches } from './findReplace.js'

const A = '<!--ap:abababab-1111-4111-8111-111111111111-->'
const all = (text, query, to, opts = {}) => replaceMatches(text, findMatches(text, { query, ...opts }), to)

test('finds in order, ignoring case unless asked', () => {
  assert.deepEqual(findMatches('Iron\n  iron iron', { query: 'iron' }),
    [{ line: 0, start: 0, end: 4 }, { line: 1, start: 2, end: 6 }, { line: 1, start: 7, end: 11 }])
  assert.equal(findMatches('Iron iron', { query: 'iron', matchCase: true }).length, 1)
  assert.deepEqual(findMatches('x', { query: '' }), [])
})

test('whole words, accents included', () => {
  assert.equal(findMatches('anemia anemias', { query: 'anemia', wholeWord: true }).length, 1)
  assert.equal(findMatches('été étés', { query: 'été', wholeWord: true }).length, 1)
})

test('symbols are literal in both boxes', () => {
  assert.equal(all('a.b axb (x)', 'a.b', '$&'), '$& axb (x)')
  assert.equal(all('cost (x) >> 5-10', '(x) >>', '<>'), 'cost <> 5-10')
  for (const q of '\\^$.*+?()[]{}|/-#&,~ '.split('')) assert.equal(findMatches(`a${q}b`, { query: q }).length, 1, q)
})

test('hidden parts are never touched', () => {
  assert.equal(all(`ab >> ab${A}`, 'ab', 'Z'), `Z >> Z${A}`)
  assert.equal(all(`x<!--flag:red--> red${A}`, 'red', 'blue'), `x<!--flag:red--> blue${A}`)
  assert.equal(all('![heart](heart.png)', 'heart', 'lung'), '![lung](heart.png)')
  assert.equal(all('<b>bob</b>', 'b', 'd'), '<b>dod</b>')
  assert.equal(all('{{c1::cc1}}', 'c1', 'x'), '{{c1::cx}}')
  assert.equal(all('    a b', ' ', '_'), '    a_b')
})

test('code is plain text apart from its indent and comments', () => {
  assert.equal(all('```js\n\u27B5 a[i](x) <b>\n```', 'x', 'y'), '```js\n\u27B5 a[i](y) <b>\n```')
})

test('a replacement holding the search text is not replaced again', () => {
  assert.equal(all('a a', 'a', 'aa'), 'aa aa')
  assert.equal(all('a b a', 'a', ''), ' b ')
})

test('next match from a place, wrapping round', () => {
  const m = findMatches('a\na a', { query: 'a' })
  assert.equal(matchFrom(m, { line: 1, column: 1 }), 2)
  assert.equal(matchFrom(m, { line: 1, column: 3 }), 0)
  assert.equal(matchFrom([], { line: 0, column: 0 }), -1)
})

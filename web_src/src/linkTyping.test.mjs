// Run with:  node --test web_src/src/linkTyping.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { linkQuery, linkEnd, linkPhrase, linkChoices } from './linkTyping.js'
import { buildTargetIndex } from './docLinks.js'

test('finds the search the cursor is in', () => {
  assert.deepEqual(linkQuery('see [[', 6), { from: 4, query: '' })
  assert.deepEqual(linkQuery('see [[Heart f', 13), { from: 4, query: 'Heart f' })
  assert.deepEqual(linkQuery('[[a]] and [[b', 13), { from: 10, query: 'b' })
  for (const [t, c] of [['see [', 5], ['[[NH]]', 6], ['[[NH]', 5], ['[[ x', 4], ['[[abc', 1], ['', 0]]) assert.equal(linkQuery(t, c), null, t)
})

test('takes in closing brackets', () => {
  assert.equal(linkEnd('[[ab]] c', { from: 0, query: 'ab' }), 6)
  assert.equal(linkEnd('[[ab c', { from: 0, query: 'ab' }), 4)
})

test('a title cannot break the link or make a card', () => {
  assert.equal(linkPhrase('Heart [old] {{c1::failure}}'), 'Heart old failure')
  assert.equal(linkPhrase('H<sub>2</sub>O >> water'), 'H2O water')
})

test('offers recent papers, then matches, never the line itself', () => {
  const targets = buildTargetIndex([
    { id: 'a', title: 'Open', content: '# Heart one\n# Heart two' },
    { id: 'b', title: 'Heart book', content: '# Valves' },
  ])
  const of = (query, line = 9) => linkChoices({ targets, query, recent: ['a', 'b'], openId: 'a', line }).map((t) => t.key)
  assert.deepEqual(of(''), ['doc:b'])
  assert.deepEqual(of('heart'), ['doc:b', 'a:0', 'a:1', 'b:0'])
  assert.deepEqual(of('heart', 0), ['doc:b', 'a:1', 'b:0'])
})

// Run with:  node --test web_src/src/deckTree.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDeckTree, cleanDeckName, deckRows, parentsOf } from './deckTree.js'

const DECKS = ['Default', 'Medicine', 'Medicine::Cardiology', 'Medicine::Cardiology::Heart failure', 'Medicine::Unit 10',
  'Medicine::Unit 2', 'Medicine Old', 'Français::Résumé', 'Cards']
const tree = buildDeckTree(DECKS)
const show = (open, q) => deckRows(tree, new Set(open), q).rows.map((r) => `${'-'.repeat(r.depth)}${r.node.label}${r.hit ? '' : '?'}`)
const best = (q) => { const { rows, best: b } = deckRows(tree, new Set(), q); return rows[b]?.node.name }

test('folded, only the top decks show, in order, with a missing parent added', () => {
  assert.deepEqual(show([]), ['Cards', 'Default', 'Français', 'Medicine', 'Medicine Old'])
})
test('an open deck shows its subdecks, numbers in number order', () => {
  assert.deepEqual(show(['Medicine']).slice(3, 7), ['Medicine', '-Cardiology', '-Unit 2', '-Unit 10'])
})
test('a search shows matches under their parents', () => {
  assert.deepEqual(show([], 'heart'), ['Medicine?', '-Cardiology?', '--Heart failure'])
  assert.deepEqual(show([], 'resume'), ['Français?', '-Résumé'])
  assert.deepEqual(show([], 'zzz'), [])
})
test('a parent that matches does not list all it holds until opened', () => {
  assert.deepEqual(show([], 'medicine'), ['Medicine', 'Medicine Old'])
  assert.deepEqual(show(['Medicine'], 'medicine').length, 5)
})
test('words can name the parent too', () => {
  for (const q of ['med heart', 'cardio::heart', 'Medicine::Cardiology::Heart failure']) assert.equal(best(q), 'Medicine::Cardiology::Heart failure', q)
})
test('the closest name is the best match', () => {
  assert.equal(best('cards'), 'Cards')
  assert.equal(best('unit 2'), 'Medicine::Unit 2')
  assert.equal(best('medicine'), 'Medicine')
  assert.equal(best('zzz'), undefined)
  assert.equal(best(''), undefined)
})
test('names', () => {
  assert.equal(cleanDeckName(' Medicine :: Heart ::'), 'Medicine::Heart')
  assert.deepEqual(parentsOf('A::B::C'), ['A', 'A::B'])
  assert.deepEqual(parentsOf('A'), [])
})

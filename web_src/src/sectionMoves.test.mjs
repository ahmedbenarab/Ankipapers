// Run with:  node --test web_src/src/sectionMoves.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { moveSection, dropSection, deleteSection, sectionMoves, headingWords, renameHeading } from './sectionMoves.js'

const A = '<!--ap:11111111-1111-1111-1111-111111111111-->'
const L = (s) => s.split('/')
const S = (r) => (r?.lines ? r.lines.join('/') : r)
const move = (s, i, a) => S(moveSection(L(s), i, a))
const drop = (s, i, t, w) => S(dropSection(L(s), i, t, w))
const doc = `# A/## a1/q >> a${A}/### deep/x/## a2/y/# B/## b1/z`

test('up and down pass a whole section, anchors included, within the parent', () => {
  const swapped = `# A/## a2/y/## a1/q >> a${A}/### deep/x/# B/## b1/z`
  assert.equal(move(doc, 1, 'down'), swapped)
  assert.equal(move(doc, 5, 'up'), swapped)
  assert.equal(moveSection(L(doc), 1, 'down').index, 3)
  assert.equal(move(doc, 7, 'up'), `# B/## b1/z/# A/## a1/q >> a${A}/### deep/x/## a2/y`)
  assert.deepEqual(sectionMoves(L(doc), 1), { up: false, down: true, promote: true, demote: false })
  assert.deepEqual(sectionMoves(L(doc), 8), { up: false, down: false, promote: true, demote: false })
})

test('blank lines between sections stay between them', () => {
  assert.equal(move('# A/a//# B/b', 0, 'down'), '# B/b//# A/a')
  assert.equal(move('# A/a//# B/b', 3, 'up'), '# B/b//# A/a')
  assert.equal(moveSection(L('# A/a//# B/b'), 0, 'down').index, 3)
  assert.equal(move('# A/a//# B/b/', 0, 'down'), '# B/b//# A/a/')
})

test('demote goes under the section above; promote comes out after the parent', () => {
  assert.equal(move('# A/a/# B/## b/c', 2, 'demote'), '# A/a/## B/### b/c')
  assert.equal(move('# A/## x/1/## y/2/# B', 1, 'promote'), '# A/## y/2/# x/1/# B')
  assert.equal(move('## x/1/## y', 0, 'promote'), '# x/1/## y')
  assert.equal(moveSection(L('# A/# B/### c'), 1, 'demote').buried, 1)
  assert.equal(moveSection(L('# A/# B/###### c'), 1, 'demote').error, 'deep')
  assert.equal(move('### a/### b', 1, 'demote'), null)
})

test('indentation follows the paper', () => {
  assert.equal(move('# A/    ## x/    t/# B/b', 3, 'demote'), '# A/    ## x/    t/    ## B/    b')
  assert.equal(move('# A/    ## x/        t/# B', 1, 'promote'), '# A/# x/    t/# B')
})

test('drops before, after and inside', () => {
  assert.equal(drop(doc, 8, 1, 'before'), `# A/## b1/z/## a1/q >> a${A}/### deep/x/## a2/y/# B`)
  assert.equal(drop(doc, 5, 7, 'inside'), `# A/## a1/q >> a${A}/### deep/x/# B/## b1/z/## a2/y`)
  assert.equal(drop(doc, 3, 7, 'after'), `# A/## a1/q >> a${A}/## a2/y/# B/## b1/z/# deep/x`)
  assert.equal(drop(doc, 0, 3, 'before'), null)
  assert.equal(drop(doc, 8, 7, 'inside'), null)
  assert.equal(drop(doc, 8, 3, 'inside'), null)
})

test('# lines in code are not headings', () => {
  assert.equal(move('# A/```/# no/```/# B', 0, 'down'), '# B/# A/```/# no/```')
  assert.equal(move('# A/# B/```/# no/```', 1, 'demote'), '# A/## B/```/# no/```')
})

test('delete and rename', () => {
  assert.deepEqual(deleteSection(L(doc), 1), { lines: L('# A/## a2/y/# B/## b1/z'), count: 4 })
  assert.deepEqual(deleteSection(['# A'], 0).lines, [''])
  const h = `  ## Old **name** [[NH]]<!--flag:red-->${A}`
  assert.equal(headingWords(h), 'Old **name**')
  assert.equal(renameHeading(h, ' New\nname '), `  ## New name [[NH]]<!--flag:red-->${A}`)
  assert.equal(renameHeading(h, '  '), h)
  assert.equal(renameHeading(h, 'x $1 $& y'), `  ## x $1 $& y [[NH]]<!--flag:red-->${A}`)
})

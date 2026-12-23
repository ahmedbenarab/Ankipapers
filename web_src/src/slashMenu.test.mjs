// Run with:  node --test web_src/src/slashMenu.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { SLASH_ITEMS, slashQuery, filterSlash, insertSlash } from './slashMenu.js'
import { getBlockType, LIST_ITEM_RE } from './blockFormat.js'
import { findTableBounds } from './blockMoves.js'

const A = '<!--ap:11111111-1111-1111-1111-111111111111-->'
const item = (id) => SLASH_ITEMS.find((i) => i.id === id)
const ids = (q) => filterSlash(q).map((i) => i.id)

test('only a line that is just /words is a search', () => {
  assert.equal(slashQuery('/'), '')
  assert.equal(slashQuery('/Heading 2'), 'heading 2')
  for (const t of ['', 'a /', '//', '/usr/bin', '/ x', 'and/or']) assert.equal(slashQuery(t), null, t)
})

test('typing narrows it, names first', () => {
  assert.equal(ids('').length, SLASH_ITEMS.length)
  assert.deepEqual(ids('h2'), ['h2'])
  assert.deepEqual(ids('list'), ['list', 'bullet', 'numbered'])
  assert.deepEqual(ids('question'), ['basic'])
  assert.deepEqual(ids('zzz'), [])
})

test('nothing it writes is a card until filled in', () => {
  for (const it of SLASH_ITEMS) {
    for (const l of insertSlash(['/'], 0, it).lines) {
      assert.ok(!['basic', 'reversible', 'cloze'].includes(getBlockType(l)), `${it.id}: ${l}`)
      assert.ok(!LIST_ITEM_RE.test(l.trim()), `${it.id}: ${l}`)
    }
  }
})

test('filled in, the cards are cards', () => {
  assert.equal(getBlockType('Q >> a'), 'basic')
  assert.equal(getBlockType('T <> d'), 'reversible')
  assert.equal(getBlockType('{{x}}'), 'cloze')
})

test('keeps the indent and hidden name, and says where the cursor goes', () => {
  const r = insertSlash(['p', `    /ba${A}`], 1, item('basic'))
  assert.deepEqual(r.lines, ['p', `    Question >>${A}`])
  assert.deepEqual(r.caret, { line: 1, start: 0, end: 8 })
  assert.deepEqual(insertSlash(['    /'], 0, item('cloze')).caret, { line: 0, start: 2, end: 2 })
  const code = insertSlash(['    /', 'z'], 0, item('code'))
  assert.deepEqual(code.lines, ['    ```', '    ', '    ```', 'z'])
  assert.equal(code.caret.line, 1)
})

test('a table never joins the ones beside it', () => {
  const t = ['| a | b |', '| --- | --- |', '| 1 | 2 |']
  const r = insertSlash([...t, '/', ...t], 3, item('table'))
  assert.equal(r.caret.line, 4)
  assert.deepEqual(findTableBounds(r.lines, 4), { start: 4, end: 6 })
  assert.equal(r.lines.length, 11)
})

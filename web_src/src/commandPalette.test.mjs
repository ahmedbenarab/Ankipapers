// Run with:  node --test web_src/src/commandPalette.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { score, paletteRows } from './commandPalette.js'
import { buildTargetIndex } from './docLinks.js'

const papers = [
  { id: 'a', title: 'Cardiology', folder_path: 'Medicine', content: '# Heart failure\n## Treatment\ntext' },
  { id: 'b', title: 'Résumé', folder_path: '', content: '## Treatment\n# Settings of care' },
]
const commands = [
  { id: 'save', label: 'Save', words: 'write' },
  { id: 'pdf', label: 'Export as PDF', words: 'print' },
  { id: 'settings', label: 'Settings', words: 'preferences' },
  { id: 'deck', label: 'Deck: Medicine', deep: true },
]
const rows = (query, more) => paletteRows({ query, commands, targets: buildTargetIndex(papers), ...more })
const keys = (query, more) => rows(query, more).map((r) => r.key)

test('scores better matches lower', () => {
  const s = ['pdf', 'pdf export', 'to pdf', 'xpdf'].map((t) => score('pdf', t))
  assert.deepEqual(s, [0, 1, 2, 3])
  assert.equal(score('pdf export', 'Export as PDF'), 4)
  assert.equal(score('print', 'Export as PDF', 'print'), 4)
  assert.equal(score('zzz', 'Save'), -1)
  assert.equal(score('>>', 'Save'), -1)
})

test('before typing: recent papers, then the everyday actions', () => {
  assert.deepEqual(keys('', { recent: ['b', 'gone'] }), ['doc:b', 'cmd:save', 'cmd:pdf', 'cmd:settings'])
})

test('finds papers without their accents, and offers no duplicate', () => {
  assert.deepEqual(keys('resume')[0], 'doc:b')
  assert.ok(!keys('resume').includes('create'))
})

test('the better match goes first', () => {
  assert.equal(keys('settings')[0], 'cmd:settings')
  assert.equal(keys('heart')[0], 'a:0')
  assert.equal(keys('medicine')[0], 'cmd:deck')
})

test('headings of the open paper come before others', () => {
  assert.deepEqual(keys('treatment', { openId: 'b' }).slice(0, 2), ['b:0', 'a:1'])
  assert.deepEqual(keys('treatment', { openId: 'a' }).slice(0, 2), ['a:1', 'b:0'])
})

test('> looks through actions only; anything else can be a new paper', () => {
  assert.deepEqual(keys('>set'), ['cmd:settings'])
  assert.equal(keys('>').length, 3)
  assert.deepEqual(rows('Kidney Stones').at(-1).create, 'Kidney Stones')
})

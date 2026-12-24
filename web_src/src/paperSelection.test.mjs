import test from 'node:test'
import assert from 'node:assert/strict'
import { shownPapers, papersUnder, paperRange, selectedOf, folderPaths } from './paperSelection.js'

const folder = (path, ...children) => ({ type: 'folder', path, children })
const tree = { children: [folder('A', folder('A/B')), folder('AB')] }
const papers = [['1', 'A'], ['2', 'A/B'], ['3', 'AB'], ['4', ''], ['5', '']].map(([id, folder_path]) => ({ id, folder_path }))
const by = {}
papers.forEach((p) => { (by[p.folder_path] ||= []).push(p) })

test('papers on show, in the order of the tree', () => {
  assert.deepEqual(shownPapers(tree, by, new Set(['A', 'A/B'])), ['2', '1', '4', '5'])
  assert.deepEqual(shownPapers(tree, by, new Set(['A/B'])), ['4', '5']) // its parent is folded
})

test('a folder holds its sub-folders, not its namesakes', () => {
  assert.deepEqual(papersUnder(papers, 'A'), ['1', '2'])
  assert.deepEqual(folderPaths(tree), ['A', 'A/B', 'AB'])
})

test('a range runs either way', () => {
  const shown = ['2', '1', '4', '5']
  assert.deepEqual(paperRange(shown, '1', '5'), ['1', '4', '5'])
  assert.deepEqual(paperRange(shown, '5', '1'), ['1', '4', '5'])
  assert.deepEqual(paperRange(shown, '3', '4'), ['4'])
})

test('how much of a folder is selected', () => {
  assert.equal(selectedOf(['1', '2'], new Set(['1', '2', '9'])), 'all')
  assert.equal(selectedOf(['1', '2'], new Set(['2'])), 'some')
  assert.equal(selectedOf([], new Set(['2'])), 'none')
})

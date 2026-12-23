// Run with:  node --test web_src/src/outline.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { listHeadings, headingPath, buildOutline } from './outline.js'

const paper = ['intro', '# Heart', '## Valves', '#### Mitral **stenosis** [[NH]]<!--ap:ea47ea47-1111-4111-8111-111111111111-->', 'Q >> A', '```', '# not a heading', '```', '## Rhythm', '# Lungs', 'end'].join('\n')
const at = (line) => headingPath(listHeadings(paper), line).map((h) => h.text)

test('every heading level, code left out, marks stripped', () => {
  assert.deepEqual(listHeadings(paper).map((h) => [h.index, h.level, h.text]),
    [[1, 1, 'Heart'], [2, 2, 'Valves'], [3, 4, 'Mitral stenosis'], [8, 2, 'Rhythm'], [9, 1, 'Lungs']])
  assert.deepEqual(listHeadings('just text\n#tag'), [])
})

test('the path follows the line', () => {
  assert.deepEqual(at(0), [])
  assert.deepEqual(at(1), ['Heart'])
  assert.deepEqual(at(6), ['Heart', 'Valves', 'Mitral stenosis'])
  assert.deepEqual(at(8), ['Heart', 'Rhythm'])
  assert.deepEqual(at(99), ['Lungs'])
})

test('the outline still counts cards', () => {
  assert.deepEqual(buildOutline(paper).map((h) => [h.text, h.cards]), [['Heart', 1], ['Valves', 1], ['Rhythm', 0], ['Lungs', 0]])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { GALLERY, GROUPS } from './templateGallery.js'
import { isEmptyPaper, withTemplate, templatePieces } from './templates.js'
import { getBlockType } from './blockFormat.js'

const CARDS = ['basic', 'reversible', 'cloze']

test('every built-in template is complete, and none makes a card before it is filled in', () => {
  assert.equal(new Set(GALLERY.map((t) => t.id)).size, GALLERY.length)
  for (const t of GALLERY) {
    assert.ok(GROUPS.includes(t.group), t.name)
    const text = withTemplate('# Flu', 'Flu', t.content)
    assert.ok(text.startsWith('# Flu\n\n') && !/(?<!\{)\{name\}/.test(text), t.name)
    for (const line of text.split('\n')) assert.ok(!CARDS.includes(getBlockType(line)), `${t.name}: ${line}`)
    assert.ok(templatePieces(text).length > 1, t.name)
  }
})

test('an empty paper has nothing but its title', () => {
  for (const s of ['', '# Flu', '# Flu\n\n', '# Flu\n\nStart writing your notes here...\n']) assert.equal(isEmptyPaper(s), true, s)
  for (const s of ['# Flu\n\ntext', 'text', '## A\n\n## B']) assert.equal(isEmptyPaper(s), false, s)
})

test('a template goes under the title, or below what is written', () => {
  assert.equal(withTemplate('# Flu\n\nStart writing your notes here...\n', 'Flu', 'What is {name}? >>\n'), '# Flu\n\nWhat is Flu? >>\n')
  assert.equal(withTemplate('# Flu\nmine\n\n', 'Flu', '## A\n'), '# Flu\nmine\n\n## A\n')
  assert.equal(withTemplate('', 'Flu', '{{name}} {{c1::{name}}}'), '# Flu\n\n{{name}} {{c1::Flu}}\n')
})

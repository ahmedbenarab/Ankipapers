import test from 'node:test'
import assert from 'node:assert/strict'
import { readPicture, changePicture } from './pictures.js'

test('reads the caption, width and file', () => {
  assert.deepEqual(readPicture('    ![a cell|300](_x.png)'), { indent: '    ', caption: 'a cell', width: 300, src: '_x.png' })
  assert.deepEqual(readPicture('![](x.png)'), { indent: '', caption: '', width: null, src: 'x.png' })
  assert.deepEqual(readPicture('![|150](x.png)'), { indent: '', caption: '', width: 150, src: 'x.png' })
})

test('only a line that is nothing but a picture', () => {
  for (const l of ['![', 'see ![a](x.png)', '![a](x.png) and more', 'text', '', undefined]) assert.equal(readPicture(l), null)
})

test('a change keeps the indent, the anchor and everything else', () => {
  const line = '    ![a|300](x.png)<!--ap:0b9c2f7e-1a2b-4c3d-8e4f-5a6b7c8d9e0f-->'
  const suffix = line.slice(line.indexOf('<!--'))
  assert.equal(changePicture(line, { width: 150 }), '    ![a|150](x.png)' + suffix)
  assert.equal(changePicture(line, { width: null }), '    ![a](x.png)' + suffix)
  assert.equal(changePicture(line, { caption: 'b' }), '    ![b|300](x.png)' + suffix)
  assert.equal(changePicture(line, { src: 'y.png' }), '    ![a|300](y.png)' + suffix)
})

test('a caption cannot break the line', () => {
  const out = changePicture('![a](x.png)', { caption: ' p[53] | 200 ' })
  assert.equal(out, '![p 53 200](x.png)')
  assert.equal(changePicture('text', { caption: 'b' }), 'text')
})

// A picture on a line of its own: ![caption|width](file). The editor draws it
// and never shows this text, so every change to it goes through here.
import { stripApBlockId, extractApBlockSuffix, attachApSuffix } from './docLinks.js'

const PICTURE_RE = /^!\[([^\]]*)\]\(([^)]+)\)$/

/** { indent, caption, width, src } of a picture line, or null. */
export function readPicture(line) {
  const text = stripApBlockId(line || '')
  const m = text.trim().match(PICTURE_RE)
  if (!m) return null
  const [, caption, width] = m[1].match(/^(.*?)(?:\|(\d+))?$/)
  return { indent: text.match(/^[ \t]*/)[0], caption, width: width ? Number(width) : null, src: m[2].trim() }
}

/** The line with some of those changed, keeping its indent and hidden anchor. */
export function changePicture(line, change) {
  const was = readPicture(line)
  if (!was) return line
  const { indent, caption, width, src } = { ...was, ...change }
  // Brackets would end the caption early, and a | could read as a width.
  const clean = String(caption || '').replace(/[[\]|\r\n]+/g, ' ').replace(/ {2,}/g, ' ').trim()
  return attachApSuffix(`${indent}![${clean}${width ? `|${width}` : ''}](${src})`, extractApBlockSuffix(line))
}

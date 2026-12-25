import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bold, Italic, Underline, Strikethrough, Subscript, Superscript, Code, Sigma, Link2 } from 'lucide-react'
import { SameClozeIcon, NextClozeIcon } from './CardIcons'
import { formatsAround, clozeWouldNest, trimSelection } from '../blockFormat'

const BUTTONS = [
  { action: 'bold', icon: Bold, title: 'Bold (Ctrl+B)' },
  { action: 'italic', icon: Italic, title: 'Italic (Ctrl+I)' },
  { action: 'underline', icon: Underline, title: 'Underline (Ctrl+U)' },
  { action: 'strikethrough', icon: Strikethrough, title: 'Strikethrough' },
  { action: 'subscript', icon: Subscript, title: 'Subscript (Ctrl+5)' },
  { action: 'superscript', icon: Superscript, title: 'Superscript (Ctrl+6)' },
  { action: 'inlineCode', icon: Code, title: 'Inline code' },
  { action: 'math', icon: Sigma, title: 'Inline math ($...$)' },
  'sep',
  { action: 'sameCloze', icon: SameClozeIcon, title: 'Hide this text with the same cloze number (Ctrl+Alt+Shift+C)', className: 'accent-pink' },
  { action: 'multiCloze', icon: NextClozeIcon, title: 'Hide this text as the next cloze number (Ctrl+Shift+C)', className: 'accent-pink' },
  'sep',
  { action: 'link', icon: Link2, title: 'Link to a paper or heading' },
]

const SELECT_KEYS = /^(Arrow(Left|Right|Up|Down)|Home|End)$/
const MIRRORED = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariantLigatures', 'letterSpacing', 'lineHeight',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'whiteSpace', 'overflowWrap', 'wordBreak', 'tabSize', 'textIndent']

/** Where text a-b of a textarea is on screen: the box of its first and last row. */
function selectionRects(el, a, b) {
  const box = el.getBoundingClientRect()
  const style = getComputedStyle(el)
  const mirror = document.createElement('div')
  for (const k of MIRRORED) mirror.style[k] = style[k]
  Object.assign(mirror.style, {
    position: 'fixed', visibility: 'hidden', pointerEvents: 'none', boxSizing: 'border-box',
    left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`,
  })
  const span = document.createElement('span')
  span.textContent = el.value.slice(a, b)
  mirror.append(el.value.slice(0, a), span, el.value.slice(b))
  document.body.append(mirror)
  const rects = span.getClientRects()
  const out = rects.length ? [rects[0], rects[rects.length - 1]] : null
  mirror.remove()
  return out
}

/**
 * Formatting buttons over the text selected in the line being edited
 * (`inputRef`, whose text is in `content`). Shown once the mouse is let go or
 * a selecting key comes up -- not for a selection the editor makes itself,
 * such as the "/" menu's fill-in text. Mount with a new key for each line.
 */
export default function SelectionToolbar({ inputRef, areaRef, content, onFormat, onProblem, onLink }) {
  const barRef = useRef(null)
  const [armed, setArmed] = useState(false)
  const [sel, setSel] = useState(null)

  const read = useCallback(() => {
    const el = inputRef.current
    const ok = el && document.activeElement === el && el.selectionStart !== el.selectionEnd
    const range = ok ? trimSelection(el.value, el.selectionStart, el.selectionEnd) : null
    setSel((prev) => (prev && range && prev.start === range.start && prev.end === range.end && prev.value === el.value
      ? prev : range && { ...range, value: el.value }))
    return !!range
  }, [inputRef])

  useEffect(() => { read() }, [content, read])
  useEffect(() => {
    const isOurs = (t) => t === inputRef.current
    const onDown = (e) => { if (!barRef.current?.contains(e.target)) setArmed(false) }
    // A click on selected text only drops the selection after mouseup.
    const onUp = (e) => {
      if (barRef.current?.contains(e.target)) return
      setTimeout(() => { if (read() && e.button === 0) setArmed(true) }, 0)
    }
    const onKeyUp = (e) => {
      if (!isOurs(e.target)) return
      const all = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a'
      if ((all || (e.shiftKey && SELECT_KEYS.test(e.key))) && read()) setArmed(true)
    }
    // Typing over the selection ends it; shortcuts such as Ctrl+B do not.
    const onKeyDown = (e) => {
      if (isOurs(e.target) && !e.ctrlKey && !e.metaKey && !SELECT_KEYS.test(e.key) && e.key !== 'Shift' && e.key !== 'Escape') setArmed(false)
    }
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('mouseup', onUp, true)
    document.addEventListener('keyup', onKeyUp, true)
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('selectionchange', read)
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('mouseup', onUp, true)
      document.removeEventListener('keyup', onKeyUp, true)
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('selectionchange', read)
    }
  }, [inputRef, read])

  const shown = armed && !!sel
  useEffect(() => {
    if (!shown) return
    const onEsc = (e) => {
      if (e.key !== 'Escape' || e.target !== inputRef.current) return
      e.preventDefault()
      e.stopPropagation()
      setArmed(false)
    }
    window.addEventListener('keydown', onEsc, true)
    return () => window.removeEventListener('keydown', onEsc, true)
  }, [shown, inputRef])

  // Above the first selected row, or under the last when there is no room;
  // hidden while the selection is scrolled out of the page.
  useLayoutEffect(() => {
    if (!shown) return
    const place = () => {
      const bar = barRef.current
      const el = inputRef.current
      const rects = bar && el && selectionRects(el, sel.start, sel.end)
      if (!rects) return
      const [first, last] = rects
      const area = areaRef.current?.getBoundingClientRect() || { left: 0, top: 0, bottom: window.innerHeight }
      const h = bar.offsetHeight
      const w = bar.offsetWidth
      const above = first.top - h - 6 >= area.top
      const top = above ? first.top - h - 6 : last.bottom + 6
      const gone = last.bottom < area.top || first.top > area.bottom || (!above && top + h > area.bottom)
      bar.style.visibility = gone ? 'hidden' : 'visible'
      bar.style.top = `${top}px`
      const row = above ? first : last
      bar.style.left = `${Math.max(area.left + 8, Math.min(row.left + row.width / 2 - w / 2, window.innerWidth - w - 8))}px`
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [shown, sel, inputRef, areaRef])

  if (!shown) return null

  const active = formatsAround(sel.value, sel.start, sel.end)
  const nests = clozeWouldNest(sel.value, sel.start, sel.end)
  const run = (action) => {
    const el = inputRef.current
    if (!el) return
    el.focus()
    // Double-clicking a word on Windows takes the space after it too.
    el.setSelectionRange(sel.start, sel.end)
    if (action === 'link') {
      setArmed(false)
      onLink({ phrase: sel.value.slice(sel.start, sel.end), selStart: sel.start, selEnd: sel.end })
    } else {
      const problem = onFormat(action)
      if (typeof problem === 'string') onProblem(problem)
    }
  }

  return createPortal(
    <div
      ref={barRef}
      className="selection-toolbar"
      role="toolbar"
      aria-label="Format the selected text"
      // Keep the selection, and the press away from the editor's own handling.
      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation() }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }}
    >
      {BUTTONS.map((b, i) => {
        if (b === 'sep') return <div key={i} className="fmt-sep" />
        const Icon = b.icon
        const on = active.has(b.action === 'sameCloze' ? 'cloze' : b.action)
        const off = nests && /cloze/i.test(b.action)
        return (
          <button
            key={b.action}
            type="button"
            tabIndex={-1}
            className={`fmt-btn ${b.className || ''}${on ? ' active' : ''}`}
            disabled={off}
            title={off ? 'Part of this is already a cloze' : on ? `Remove: ${b.title}` : b.title}
            aria-label={b.title}
            aria-pressed={b.action === 'link' ? undefined : on}
            onClick={() => run(b.action)}
          >
            <Icon size={b.className ? 17 : 14} />
          </button>
        )
      })}
    </div>,
    document.body
  )
}

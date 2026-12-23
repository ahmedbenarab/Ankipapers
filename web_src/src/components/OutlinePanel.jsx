import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { currentHeadingIndex } from '../outline'
import OutlineMenu from './OutlineMenu'

// The open paper's outline in the sidebar (Papers | Outline): its H1–H3
// headings, indented, with the number of cards under each and a dot when that
// section has weak spots (amber) or leeches (red). Click a heading to jump to
// it; the one you are reading is highlighted and kept in view as you scroll.
// (The sidebar's search box above it searches this paper on the Outline tab.)
//
// A heading's "..." button, a right-click or its keys act on its whole section,
// and dragging moves it (sectionMoves.js). `onAction(action, index, value)`
// makes the change and returns the heading's new line, or null.
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'promote', ArrowRight: 'demote' }

export default function OutlinePanel({ items, title, totalCards = 0, currentLine, onJump, onAction, movesFor, wordsOf }) {
  const listRef = useRef(null)
  const [menu, setMenu] = useState(null)      // { index, level, x, y, can }
  const [renaming, setRenaming] = useState(null) // { index, words }
  const [drop, setDrop] = useState(null)      // { index, target, where, line, level }
  const dragging = useRef(null)
  const focusNext = useRef(null)

  const shown = items || []
  const anyFlag = shown.some((it) => it.flag)

  const current = currentHeadingIndex(items || [], currentLine ?? 0)

  useEffect(() => {
    listRef.current?.querySelector('.outline-item.current')?.scrollIntoView?.({ block: 'nearest' })
  }, [current])

  // The heading acted on keeps the keyboard, wherever it went.
  const focusRow = (index) => listRef.current?.querySelector(`.outline-item[data-index="${index}"]`)?.focus()
  useLayoutEffect(() => {
    if (focusNext.current == null) return
    focusRow(focusNext.current)
    focusNext.current = null
  }, [items])

  const act = (action, index, value) => {
    const at = onAction(action, index, value)
    if (at != null) focusNext.current = at
  }
  const openMenu = (it, x, y) => setMenu({ index: it.index, level: it.level, x, y, can: movesFor(it.index) })
  const pick = (action, index) => {
    setMenu(null)
    if (action === 'rename') setRenaming({ index, words: wordsOf(index) })
    else { focusRow(index); act(action, index) }
  }
  const endRename = (save) => {
    if (!renaming) return
    setRenaming(null)
    if (save && renaming.words.trim() && renaming.words !== wordsOf(renaming.index)) act('rename', renaming.index, renaming.words)
    else focusNext.current = renaming.index
  }
  // Leaving the box unchanged redraws no items, so the focus is put back here.
  useLayoutEffect(() => {
    if (renaming || focusNext.current == null) return
    focusRow(focusNext.current)
  }, [renaming])

  const onKeyDown = (e, it) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return
    const action = e.altKey ? KEYS[e.key] : { F2: 'rename', Delete: 'delete' }[e.key]
    if (!action) return
    e.preventDefault()
    e.stopPropagation()
    if (e.repeat && action === 'delete') return
    pick(action, it.index)
  }

  /** Where a drag over row k would land: above it, under it or inside it. */
  const spotAt = (e, k) => {
    const it = shown[k]
    const box = e.currentTarget.getBoundingClientRect()
    const y = (e.clientY - box.top) / box.height
    if (y < 0.3) return { target: it.index, where: 'before', row: it.index, edge: 'top', level: it.level }
    if (y <= 0.7 && it.level < 3) return { target: it.index, where: 'inside', row: it.index, edge: 'in', level: it.level + 1 }
    // Just under a heading that has others inside it is above the first one.
    const next = shown[k + 1]
    if (next && next.level > it.level) return { target: next.index, where: 'before', row: it.index, edge: 'bottom', level: next.level }
    return { target: it.index, where: 'after', row: it.index, edge: 'bottom', level: it.level }
  }

  // Always fills the sidebar's free space (like the folder tree does), so the
  // paper count and Ko-fi card stay at the bottom of the column.
  if (!items) {
    return (
      <div className="outline-panel">
        <div className="outline-empty">Open a paper to see its outline.</div>
      </div>
    )
  }

  return (
    <div className="outline-panel">
      <div className="outline-head">
        <span className="outline-title">{title || 'Untitled'}</span>
        <span>{totalCards} cards</span>
      </div>
      <div className="outline-list" ref={listRef} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDrop(null) }}>
        {items.length === 0 && <div className="outline-empty">No headings yet. Lines starting with #, ## or ### appear here.</div>}
        {shown.map((it, k) => (renaming?.index === it.index ? (
          <input
            key={it.index}
            className={`outline-rename h${it.level}`}
            aria-label="Heading"
            autoFocus
            value={renaming.words}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setRenaming({ ...renaming, words: e.target.value })}
            onBlur={() => endRename(true)}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter') endRename(true)
              else if (e.key === 'Escape') endRename(false)
            }}
          />
        ) : (
          <div
            key={it.index}
            className={`outline-row${drop?.row === it.index ? ` drop-${drop.edge} to-h${drop.level}` : ''}`}
            onContextMenu={(e) => {
              e.preventDefault()
              const box = e.currentTarget.getBoundingClientRect()
              // The keyboard's menu key gives no useful place.
              openMenu(it, e.clientX || box.left + 20, e.clientY || box.bottom)
            }}
            onDragOver={(e) => {
              if (dragging.current == null) return
              e.preventDefault()
              const spot = spotAt(e, k)
              setDrop((prev) => (prev?.row === spot.row && prev.edge === spot.edge && prev.level === spot.level ? prev : spot))
            }}
            onDrop={(e) => {
              if (dragging.current == null) return
              e.preventDefault()
              const { target, where } = spotAt(e, k)
              const from = dragging.current
              dragging.current = null
              setDrop(null)
              if (from !== target) act('drop', from, { target, where })
            }}
          >
          <button
            type="button"
            data-index={it.index}
            draggable
            onDragStart={(e) => {
              dragging.current = it.index
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('application/x-ankipapers-section', String(it.index))
            }}
            onDragEnd={() => { dragging.current = null; setDrop(null) }}
            onKeyDown={(e) => onKeyDown(e, it)}
            className={`outline-item h${it.level}${it.index === current ? ' current' : ''}${it.faded ? ' is-suspended' : ''}`}
            onClick={() => onJump?.(it.index)}
            title={it.faded ? `${it.text} (all suspended)` : it.text}
          >
            {/* The heading's flag, left of its name; the weak-spot dots stay
                on the right, so a red flag never reads as a leech. */}
            {anyFlag && (
              <span className="outline-flag" style={it.flag ? { background: `var(--flag-${it.flag})` } : { visibility: 'hidden' }} />
            )}
            <span className="outline-text">{it.text}</span>
            {(it.leech || it.weak) && (
              <span className={`outline-dot${it.leech ? ' is-leech' : ''}`}
                title={it.leech ? 'Contains a leech' : 'Contains weak spots'} />
            )}
            {it.cards > 0 && <span className="outline-count">{it.cards}</span>}
          </button>
          <button
            type="button"
            className="outline-more"
            tabIndex={-1}
            aria-label={`Actions for ${it.text}`}
            title="Move, rename or delete this section"
            onClick={(e) => { const box = e.currentTarget.getBoundingClientRect(); openMenu(it, box.left, box.bottom + 2) }}
          >
            <MoreHorizontal size={14} />
          </button>
          </div>
        )))}
      </div>
      {menu && (
        <OutlineMenu {...menu} onPick={(action) => pick(action, menu.index)} onClose={() => { setMenu(null); focusRow(menu.index) }} />
      )}
    </div>
  )
}

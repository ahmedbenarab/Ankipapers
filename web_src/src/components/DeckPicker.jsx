import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, ChevronRight, Layers, Plus, Search } from 'lucide-react'
import { buildDeckTree, cleanDeckName, deckRows, parentsOf } from '../deckTree'

/** Few enough decks to show them all unfolded. */
const SHOW_ALL = 12

const DECK_WORDS = { title: 'Choose a deck', search: 'Search decks…', none: 'No deck matches', create: 'New deck' }

/**
 * The list under the button: a search box, then the decks as a tree. The
 * keyboard stays in the search box; the arrows move through the list.
 */
export function DeckList({ anchor, value, decks, onPick, onClose, words = DECK_WORDS, labels = {} }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(() => new Set(decks.length <= SHOW_ALL ? decks : parentsOf(value || '')))
  const [searchOpen, setSearchOpen] = useState(() => new Set())
  // The highlighted deck's name; null is the best match, or the current deck.
  const [picked, setPicked] = useState(null)
  const boxRef = useRef(null)
  const listRef = useRef(null)

  const names = useMemo(() => (!value || decks.includes(value) ? decks : [...decks, value]), [decks, value])
  const tree = useMemo(() => buildDeckTree(names), [names])
  const searching = query.trim() !== ''
  const { rows, best } = useMemo(() => deckRows(tree, searching ? searchOpen : open, query), [tree, searching, searchOpen, open, query])
  const typed = cleanDeckName(query)
  const canAdd = words.create && typed && !names.some((n) => n.toLowerCase() === typed.toLowerCase())
  const last = rows.length - 1 + (canAdd ? 1 : 0)

  // The "New deck" row, just after the last deck, is only ever highlighted by
  // moving to it, so Enter after a typing mistake doesn't make a deck.
  let active = picked === '' ? rows.length : rows.findIndex((r) => r.node.name === (picked ?? value))
  if (picked === null && searching) active = best

  useLayoutEffect(() => {
    const box = boxRef.current
    const width = Math.min(Math.max(320, anchor.width), window.innerWidth - 16)
    box.style.width = `${width}px`
    box.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8))}px`
    const below = window.innerHeight - anchor.bottom - 12
    const above = anchor.top - 12
    if (below < 260 && above > below) {
      box.style.bottom = `${window.innerHeight - anchor.top + 4}px`
      box.style.maxHeight = `${Math.min(460, above)}px`
    } else {
      box.style.top = `${anchor.bottom + 4}px`
      box.style.maxHeight = `${Math.min(460, below)}px`
    }
  }, [anchor])

  const seen = useRef(false)
  useEffect(() => {
    listRef.current?.querySelector('.is-active')?.scrollIntoView({ block: seen.current ? 'nearest' : 'center' })
    seen.current = true
  }, [active, query])

  const toggle = (name) => (searching ? setSearchOpen : setOpen)((was) => {
    const next = new Set(was)
    if (!next.delete(name)) next.add(name)
    return next
  })
  const moveTo = (i) => setPicked(i === rows.length ? '' : rows[i].node.name)
  const choose = (i) => { if (i === rows.length && canAdd) onPick(typed); else if (rows[i]) onPick(rows[i].node.name) }

  const onKeyDown = (e) => {
    e.stopPropagation()
    if (e.nativeEvent.isComposing) return
    const row = rows[active]
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose() }
    else if (e.key === 'Enter') { e.preventDefault(); if (active >= 0) choose(active) }
    else if (e.key === 'ArrowDown' && last >= 0) { e.preventDefault(); moveTo(active >= last ? 0 : active + 1) }
    else if (e.key === 'ArrowUp' && last >= 0) { e.preventDefault(); moveTo(active <= 0 ? last : active - 1) }
    // Left and right fold and unfold; in typed text they move the cursor.
    else if (!query && row && e.key === 'ArrowRight') {
      e.preventDefault()
      if (row.node.children.length) { if (row.open) moveTo(active + 1); else { toggle(row.node.name); moveTo(active) } }
    } else if (!query && row && e.key === 'ArrowLeft') {
      e.preventDefault()
      if (row.open) { toggle(row.node.name); moveTo(active) }
      else if (row.depth) setPicked(parentsOf(row.node.name).pop())
    }
  }

  return createPortal(
    <>
      <div className="context-backdrop deck-backdrop" onMouseDown={(e) => { e.preventDefault(); onClose() }} onContextMenu={(e) => { e.preventDefault(); onClose() }} />
      <div ref={boxRef} className="context-menu deck-list" role="dialog" aria-label={words.title} onKeyDown={onKeyDown}>
        <div className="deck-search">
          <Search size={14} aria-hidden="true" />
          <input
            autoFocus value={query} placeholder={words.search} spellCheck={false}
            role="combobox" aria-label={words.search} aria-expanded="true" aria-controls="deck-tree"
            aria-activedescendant={active >= 0 ? `deck-row-${active}` : undefined}
            onChange={(e) => { setQuery(e.target.value); setPicked(null); setSearchOpen(new Set()) }}
          />
        </div>
        {/* Clicks leave the keyboard in the search box. */}
        <div ref={listRef} id="deck-tree" className="deck-rows" role="tree" aria-label="Decks" onMouseDown={(e) => { if (e.target !== e.currentTarget) e.preventDefault() }}>
          {rows.map(({ node, depth, open: isOpen, hit }, i) => (
            <div
              key={node.name} id={`deck-row-${i}`} role="treeitem" title={labels[node.name] ?? node.name.replaceAll('::', ' › ')}
              aria-level={depth + 1} aria-selected={node.name === value} aria-expanded={node.children.length ? isOpen : undefined}
              className={`deck-row${i === active ? ' is-active' : ''}${node.name === value ? ' is-current' : ''}${hit ? '' : ' is-path'}`}
              style={{ paddingLeft: 4 + depth * 16 }}
              onClick={() => choose(i)}
            >
              {node.children.length > 0 ? (
                <span className="deck-fold" title={isOpen ? 'Hide subdecks' : 'Show subdecks'}
                  onClick={(e) => { e.stopPropagation(); toggle(node.name) }}>
                  {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </span>
              ) : <span className="deck-fold is-empty" />}
              <span className="deck-name">{labels[node.name] ?? node.label}</span>
              {node.name === value && <Check size={13} />}
            </div>
          ))}
          {!rows.length && <div className="deck-none">{words.none}</div>}
          {canAdd && (
            <div id={`deck-row-${rows.length}`} role="treeitem" aria-level={1} aria-selected={false}
              className={`deck-row deck-new${active === rows.length ? ' is-active' : ''}`} onClick={() => choose(rows.length)}>
              <span className="deck-fold is-empty"><Plus size={13} /></span>
              <span className="deck-name">{words.create} “{typed.replaceAll('::', ' › ')}”</span>
            </div>
          )}
        </div>
      </div>
    </>,
    document.body,
  )
}

/**
 * A button with the chosen deck, which opens the deck list. `onOpen` is for
 * reading the decks again, since they can change in Anki. `full` shows the
 * decks it sits in too, where there is room.
 */
export default function DeckPicker({ value, decks, onChange, onOpen, title, full = false }) {
  const [anchor, setAnchor] = useState(null)
  const buttonRef = useRef(null)
  const close = () => { setAnchor(null); buttonRef.current?.focus() }
  return (
    <>
      <button
        ref={buttonRef} type="button" className={`deck-picker${full ? ' is-full' : ''}`}
        title={title} aria-label={`Deck: ${value.replaceAll('::', ', ')}`} aria-haspopup="dialog" aria-expanded={!!anchor}
        onClick={() => { onOpen?.(); setAnchor(buttonRef.current.getBoundingClientRect()) }}
      >
        <Layers size={14} aria-hidden="true" />
        <span className="deck-name">{full ? value.replaceAll('::', ' › ') : value.split('::').pop()}</span>
        <ChevronDown size={12} aria-hidden="true" />
      </button>
      {anchor && (
        <DeckList anchor={anchor} value={value} decks={decks} onClose={close}
          onPick={(name) => { close(); if (name !== value) onChange(name) }} />
      )}
    </>
  )
}

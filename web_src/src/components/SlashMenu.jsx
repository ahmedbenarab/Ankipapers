import React, { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

/**
 * The "/" menu, and the one [[ opens, hung under the line being edited (`inputRef`). The line keeps
 * the keyboard: BlockEditor handles the arrows, Enter, Tab and Esc, and this
 * only draws `items` with `selected` marked.
 */
export default function SlashMenu({ inputRef, items, grouped, selected, onHover, onPick, onClose, label = 'Insert', hint = '' }) {
  const menuRef = useRef(null)

  // Under the line, or above it when there is more room there.
  useLayoutEffect(() => {
    const place = () => {
      const menu = menuRef.current
      const line = inputRef.current?.getBoundingClientRect()
      if (!menu || !line) return
      const below = window.innerHeight - line.bottom - 12
      const above = line.top - 12
      const up = below < Math.min(menu.scrollHeight, 340) && above > below
      menu.style.maxHeight = `${Math.max(80, Math.min(340, up ? above : below))}px`
      menu.style.left = `${Math.max(8, Math.min(line.left + 8, window.innerWidth - menu.offsetWidth - 8))}px`
      menu.style.top = `${up ? line.top - menu.offsetHeight - 4 : line.bottom + 4}px`
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [inputRef, items])

  useLayoutEffect(() => {
    menuRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
    const el = inputRef.current
    el?.setAttribute('aria-controls', 'slash-menu')
    el?.setAttribute('aria-activedescendant', `slash-${items[selected].id}`)
    return () => {
      el?.removeAttribute('aria-controls')
      el?.removeAttribute('aria-activedescendant')
    }
  }, [inputRef, items, selected])

  useEffect(() => {
    const onDown = (e) => { if (!menuRef.current?.contains(e.target)) onClose() }
    document.addEventListener('mousedown', onDown, true)
    return () => document.removeEventListener('mousedown', onDown, true)
  }, [onClose])

  return createPortal(
    <div
      ref={menuRef}
      id="slash-menu"
      className={`slash-menu${hint ? ' wide' : ''}`}
      role="listbox"
      aria-label={label}
      // Keep the cursor in the line, and the press away from the editor's own
      // click and drag handling.
      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation() }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }}
    >
      {items.map((it, i) => (
        <React.Fragment key={it.id}>
          {/* Headings only for the whole list; a search is ordered by match. */}
          {grouped && it.group !== items[i - 1]?.group && (
            <div className="block-context-menu-hint" role="presentation">{it.group}</div>
          )}
          <div
            id={`slash-${it.id}`}
            className={`slash-menu-item${i === selected ? ' selected' : ''}`}
            role="option"
            aria-selected={i === selected}
            onMouseMove={() => { if (i !== selected) onHover(i) }}
            onClick={() => onPick(it)}
          >
            <span>{it.label}</span>
            <span className="block-context-menu-key">{it.syntax}</span>
          </div>
        </React.Fragment>
      ))}
      {hint && <div className="slash-menu-foot" role="presentation">{hint}</div>}
    </div>,
    document.body
  )
}

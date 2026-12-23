import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check } from 'lucide-react'

/**
 * A menu at a point on screen. `items` are 'sep' or { label, icon, keys, run,
 * disabled, checked, danger, className }. With `keepFocus` the cursor stays
 * where it was, so an item can act on the text selected there.
 */
export default function ActionMenu({ x, y, label, items, keepFocus = false, onClose }) {
  const ref = useRef(null)
  const [pos, setPos] = useState({ left: x, top: y })
  useLayoutEffect(() => {
    const box = ref.current.getBoundingClientRect()
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - box.width - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - box.height - 8)),
    })
    if (!keepFocus) ref.current.querySelector('button:not(:disabled)')?.focus()
  }, [x, y, keepFocus])

  // The page still has the keyboard: Esc closes the menu, and so does typing on.
  useEffect(() => {
    if (!keepFocus) return
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation() }
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [keepFocus, onClose])

  const onKeyDown = (e) => {
    e.stopPropagation()
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); return }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const all = [...ref.current.querySelectorAll('button:not(:disabled)')]
    all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus()
  }
  const hold = (e) => { if (keepFocus) e.preventDefault() }

  return createPortal(
    <>
      <div className="context-backdrop" onMouseDown={(e) => { hold(e); onClose() }} onContextMenu={(e) => { e.preventDefault(); onClose() }} />
      <div ref={ref} className="context-menu action-menu" role="menu" aria-label={label} style={pos} onKeyDown={onKeyDown} onMouseDown={hold}>
        {items.map((it, i) => {
          if (it === 'sep') return <div key={i} className="context-menu-sep" />
          const Icon = it.icon
          return (
            <button
              key={it.label}
              type="button"
              role={it.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={it.checked}
              className={`context-item${it.danger ? ' danger' : ''}`}
              disabled={it.disabled}
              title={it.title}
              onClick={it.run}
            >
              <Icon size={14} />
              <span>{it.label}</span>
              {it.checked && <Check size={13} />}
              {it.keys && <kbd>{it.keys}</kbd>}
            </button>
          )
        })}
      </div>
    </>,
    document.body,
  )
}

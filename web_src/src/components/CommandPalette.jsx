import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Search, FileText, FilePlus2, Zap } from 'lucide-react'
import { buildTargetIndex, targetBreadcrumb } from '../docLinks'
import { paletteRows } from '../commandPalette'

/**
 * Ctrl+K: one box to run any action, or to go to any paper or heading.
 * `commands` are { id, label, words, keys, deep, run }; the search itself is
 * in commandPalette.js. Looks like the link picker, whose styles it shares.
 */
export default function CommandPalette({ commands, papers, recent, openId, onGo, onCreate, onClose }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const inputRef = useRef(null)
  const listRef = useRef(null)
  // Where the cursor was, so an action such as Find or Draft cards still sees
  // the text that was selected.
  const cameFrom = useRef(null)

  const targets = useMemo(() => buildTargetIndex(papers), [papers])
  const rows = useMemo(() => paletteRows({ query, commands, targets, recent, openId }), [query, commands, targets, recent, openId])
  const at = Math.min(selected, rows.length - 1)

  useLayoutEffect(() => {
    // Only the first time: this can run again with the box itself in focus.
    cameFrom.current ??= document.activeElement
    inputRef.current?.focus()
  }, [])
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [at, rows])

  const close = useCallback(() => {
    onClose()
    const el = cameFrom.current
    if (el?.isConnected && el !== document.body) el.focus({ preventScroll: true })
  }, [onClose])

  const choose = (row) => {
    if (!row) return
    close()
    if (row.command) row.command.run()
    else if (row.target) onGo(row.target)
    else onCreate(row.create)
  }

  const onKeyDown = (e) => {
    // The app's own shortcuts wait until this is closed.
    e.stopPropagation()
    if (e.nativeEvent.isComposing) return
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key]
    if (step) {
      e.preventDefault()
      const n = rows.length
      if (!n) return
      setSelected(Math.abs(step) === 1 ? (at + step + n) % n : Math.max(0, Math.min(n - 1, at + step)))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(rows[at])
    } else if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault()
      close()
    } else if (e.key === 'Tab' || ((e.ctrlKey || e.metaKey) && /^[sgbiuhf]$/i.test(e.key))) {
      e.preventDefault()
    }
  }

  return (
    <div className="link-picker-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); close() } }}>
      <div className="link-picker" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="link-picker-head">
          <Search size={14} />
          <input
            ref={inputRef}
            className="link-picker-input"
            value={query}
            placeholder="Run an action, or go to a paper or heading…"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={rows.length ? `palette-${at}` : undefined}
            spellCheck={false}
            onChange={(e) => { setQuery(e.target.value); setSelected(0) }}
            onKeyDown={onKeyDown}
          />
        </div>

        <div className="link-picker-results" ref={listRef} id="palette-list" role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {rows.length === 0 && <div className="link-picker-empty">No matching actions</div>}
          {rows.map((row, i) => {
            const { command, target } = row
            // Where a heading or paper sits; its own title is already shown.
            const crumbs = target ? targetBreadcrumb(target).slice(0, target.isDocument ? -1 : undefined) : []
            return (
              <React.Fragment key={row.key}>
                {row.group !== rows[i - 1]?.group && <div className="block-context-menu-hint" role="presentation">{row.group}</div>}
                <div
                  id={`palette-${i}`}
                  className={`link-picker-row ${i === at ? 'is-selected' : ''}`}
                  role="option"
                  aria-selected={i === at}
                  onMouseMove={() => { if (i !== at) setSelected(i) }}
                  onClick={() => choose(row)}
                >
                  <span className={`link-picker-badge level-${target && !target.isDocument ? target.level : 'doc'}`}>
                    {command ? <Zap size={11} /> : row.create ? <FilePlus2 size={11} /> : target.isDocument ? <FileText size={11} /> : `H${target.level}`}
                  </span>
                  <span className="link-picker-main">
                    <span className="link-picker-title">{command ? command.label : target ? target.text : `Create paper “${row.create}”`}</span>
                    {crumbs.length > 0 && <span className="link-picker-crumbs">{crumbs.join(' › ')}</span>}
                  </span>
                  {command?.keys && <span className="block-context-menu-key">{command.keys}</span>}
                </div>
              </React.Fragment>
            )
          })}
        </div>

        <div className="link-picker-foot">
          <span>↑↓ to move · Enter to choose · Esc to close</span>
          <span>Type &gt; for actions only</span>
        </div>
      </div>
    </div>
  )
}

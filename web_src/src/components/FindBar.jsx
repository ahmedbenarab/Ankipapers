import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, forwardRef } from 'react'
import { ArrowDown, ArrowUp, CaseSensitive, ChevronDown, ChevronRight, WholeWord, X } from 'lucide-react'
import { findMatches, matchFrom, replaceMatches } from '../findReplace'
import { paintFind, clearFind } from '../findHighlight'

// What was last searched for, so reopening the bar picks up where it left off.
const last = { query: '', replacement: '', matchCase: false, wholeWord: false }

/**
 * Find and replace in the open paper (Ctrl+F / Ctrl+H), above the page in both
 * the Editor and Source view. `area` is the element holding the page,
 * `getEditor()` the view on screen, `onEdit(text, before, after)` applies a
 * replacement as one undo step.
 */
const FindBar = forwardRef(function FindBar({ paperId, content, source, area, getEditor, start, showReplace, onShowReplace, onEdit, onBeforeShow, onNotify, onClose, busy }, ref) {
  const [query, setQuery] = useState(last.query)
  const [replacement, setReplacement] = useState(last.replacement)
  const [matchCase, setMatchCase] = useState(last.matchCase)
  const [wholeWord, setWholeWord] = useState(last.wholeWord)
  // Where the search stands; the current match is the first one from here on.
  const [place, setPlace] = useState(start)
  const findRef = useRef(null)
  const replaceRef = useRef(null)

  const search = useMemo(() => ({ query, matchCase, wholeWord }), [query, matchCase, wholeWord])
  const matches = useMemo(() => findMatches(content, search), [content, search])
  const current = matchFrom(matches, place)
  useEffect(() => { Object.assign(last, search, { replacement }) }, [search, replacement])

  // Another paper: search it from the top, without scrolling it.
  const [searched, setSearched] = useState(paperId)
  if (searched !== paperId) { setSearched(paperId); setPlace({ line: 0, column: 0 }) }

  const show = useCallback((match) => {
    if (!match) return
    setPlace({ line: match.line, column: match.start })
    onBeforeShow()
    getEditor()?.showLine?.(match.line)
  }, [getEditor, onBeforeShow])

  /** Change what is searched for and go to the nearest match. */
  const searchFor = (change) => {
    const next = { ...search, ...change }
    if ('query' in change) setQuery(change.query)
    if ('matchCase' in change) setMatchCase(change.matchCase)
    if ('wholeWord' in change) setWholeWord(change.wholeWord)
    const found = findMatches(content, next)
    show(found[matchFrom(found, place)])
  }

  const go = (dir) => {
    if (matches.length) show(matches[(current + dir + matches.length) % matches.length])
  }

  const replaceOne = () => {
    const m = matches[current]
    if (!m || busy) return
    const text = replaceMatches(content, [m], replacement)
    const after = { line: m.line, column: m.start + replacement.length }
    onEdit(text, { line: m.line, column: m.end }, after)
    const left = findMatches(text, search)
    setPlace(after)
    show(left[matchFrom(left, after)])
  }

  const replaceAll = () => {
    if (!matches.length || busy) return
    const [first] = matches
    onEdit(replaceMatches(content, matches, replacement), { line: first.line, column: first.end },
      { line: first.line, column: first.start + replacement.length })
    const n = matches.length
    onNotify(`Replaced ${n} ${n === 1 ? 'match' : 'matches'}. Ctrl+Z puts ${n === 1 ? 'it' : 'them'} back.`, 'success')
  }

  const close = () => {
    onClose()
    // Carry on editing at the match, with it selected.
    if (matches[current]) getEditor()?.selectRange?.(matches[current])
  }

  useImperativeHandle(ref, () => ({
    // Ctrl+F / Ctrl+H, with the text selected on the page if there was any.
    open: (selected, replace) => {
      if (selected) searchFor({ query: selected })
      const el = replace && (selected || query) ? replaceRef.current : findRef.current
      el?.focus()
      el?.select()
    },
    go,
  }))

  // Paint the matches, again whenever the page redraws a line (folding,
  // editing, scrolling a picture in): the marks sit on its text nodes.
  useEffect(() => {
    const root = area.current
    if (!root) return
    const lines = content.split('\n')
    const paint = () => paintFind(root, { matches, current, search, source, lines })
    paint()
    let raf = 0
    const watch = new MutationObserver(() => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(paint)
    })
    watch.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] })
    return () => { watch.disconnect(); cancelAnimationFrame(raf); clearFind(root) }
  }, [area, content, matches, current, search, source])

  const onKeyDown = (e) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
    else if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
      e.preventDefault()
      if (e.target === findRef.current) go(e.shiftKey ? -1 : 1)
      else if (e.ctrlKey || e.metaKey) replaceAll()
      else replaceOne()
    }
  }

  const none = !!query && !matches.length
  return (
    <div className="find-bar" role="search" aria-label="Find and replace in this paper" onKeyDown={onKeyDown}>
      <button type="button" className="find-btn find-toggle" aria-expanded={showReplace}
        title={showReplace ? 'Hide replace' : 'Show replace (Ctrl+H)'} aria-label="Replace" onClick={() => onShowReplace(!showReplace)}>
        {showReplace ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
      </button>
      <div className="find-rows">
        <div className="find-row">
          <div className={`find-field${none ? ' is-none' : ''}`}>
            <input ref={findRef} value={query} placeholder="Find in this paper" aria-label="Find" spellCheck={false}
              onChange={(e) => searchFor({ query: e.target.value })} />
            <button type="button" className="find-btn" aria-pressed={matchCase} title="Match case" aria-label="Match case"
              onClick={() => searchFor({ matchCase: !matchCase })}><CaseSensitive size={16} /></button>
            <button type="button" className="find-btn" aria-pressed={wholeWord} title="Whole words only" aria-label="Whole words only"
              onClick={() => searchFor({ wholeWord: !wholeWord })}><WholeWord size={16} /></button>
          </div>
          <span className="find-count" aria-live="polite">
            {!query ? '' : none ? 'No matches' : `${current + 1} of ${matches.length}`}
          </span>
          <button type="button" className="find-btn" title="Previous match (Shift+Enter)" aria-label="Previous match"
            disabled={!matches.length} onClick={() => go(-1)}><ArrowUp size={15} /></button>
          <button type="button" className="find-btn" title="Next match (Enter)" aria-label="Next match"
            disabled={!matches.length} onClick={() => go(1)}><ArrowDown size={15} /></button>
          <button type="button" className="find-btn" title="Close (Esc)" aria-label="Close" onClick={close}><X size={15} /></button>
        </div>
        {showReplace && (
          <div className="find-row">
            <div className="find-field">
              <input ref={replaceRef} value={replacement} placeholder="Replace with" aria-label="Replace with" spellCheck={false}
                onChange={(e) => setReplacement(e.target.value)} />
            </div>
            <button type="button" className="find-action" title="Replace this match (Enter)"
              disabled={!matches.length || busy} onClick={replaceOne}>Replace</button>
            <button type="button" className="find-action" title="Replace every match in this paper (Ctrl+Enter)"
              disabled={!matches.length || busy} onClick={replaceAll}>Replace all</button>
          </div>
        )}
      </div>
    </div>
  )
})

export default FindBar

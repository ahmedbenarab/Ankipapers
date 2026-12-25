import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { BookmarkPlus, LayoutTemplate, Pencil, Eye, FileInput, FileText, Link2, ChevronLeft, ChevronRight, Sparkles, MessageCircle, Paperclip, BookOpen, Globe, Share, Search, Maximize2, MoreHorizontal, PanelRight, WalletCards } from 'lucide-react'
import FormattingButtons from './FormattingToolbar'
import ToolbarMenu from './ToolbarMenu'
import DeckPicker from './DeckPicker'
import ToolbarTimer from './ToolbarTimer'

// Lucide has no PDF icon, so this one is drawn to match its icons: a page in
// a 2px outline with a solid "PDF" label across its lower half. The letters
// are cut out of the label rather than painted in a color, so whatever is
// behind the button shows through them in both themes.
function PdfIcon({ size = 16 }) {
  const mask = `pdf-label-${useId().replace(/:/g, '')}`
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 9.5V4a2 2 0 0 1 2-2h8l5 5v2.5" />
      <path d="M15 2v5h5" />
      <path d="M5 21v.2A.8.8 0 0 0 5.8 22h13.4a.8.8 0 0 0 .8-.8V21" />
      <mask id={mask}>
        <rect x="0" y="0" width="24" height="24" fill="#fff" />
        <text x="12" y="18.3" textAnchor="middle" fontSize="8.6" fontWeight="800"
          fontFamily="Arial, Helvetica, sans-serif" fill="#000" stroke="none" letterSpacing="0.2">PDF</text>
      </mask>
      <rect x="0.5" y="10.5" width="23" height="10" rx="2" fill="currentColor" stroke="none" mask={`url(#${mask})`} />
    </svg>
  )
}

// The Feynman panel's F.
const FeynmanIcon = () => <b className="feynman-f" aria-hidden="true">F</b>

/**
 * How far the toolbar has to fold to keep to one row: 0 everything, 1 without
 * labels, 2 bold, italic and underline in the text menu, 3 the panels in a menu
 * and headings and lists under +. It depends on the deck's name, the timer and
 * which panels are on, so it is measured: start from 0, fold while it is too wide.
 */
function useFit(barRef, timerRef, contents) {
  const [size, setSize] = useState('')
  useLayoutEffect(() => {
    let fonts = 0
    const measure = () => setSize(`${barRef.current?.clientWidth} ${timerRef.current?.offsetWidth} ${fonts}`)
    const seen = new ResizeObserver(measure)
    seen.observe(barRef.current)
    seen.observe(timerRef.current)
    let gone = false
    document.fonts?.ready.then(() => { if (!gone) { fonts = 1; measure() } })
    return () => { gone = true; seen.disconnect() }
  }, [barRef, timerRef])

  const key = `${size} ${contents}`
  const [fit, setFit] = useState({ key, level: 0 })
  if (fit.key !== key) setFit({ key, level: 0 })
  useLayoutEffect(() => {
    const bar = barRef.current
    const wraps = bar.lastElementChild.offsetTop > bar.firstElementChild.offsetTop + 14 || bar.scrollWidth > bar.clientWidth + 1
    // eslint-disable-next-line react-hooks/set-state-in-effect -- measured, then folded, before it is painted
    if (wraps && fit.level < 3) setFit({ key: fit.key, level: fit.level + 1 })
  }, [barRef, fit])
  return fit.level
}

// The one toolbar under the tabs. Left: back/forward, the paper's deck, the
// timer. Middle: writing tools and card marks. Right: view, find, the panels,
// and a menu for renaming, import and export.
export default function EditorHeader({ canBack, canForward, onBack, onForward, deckName, decks, onDecksOpen, viewMode, showSourcePanel, showLinksPanel, showCardPreview = false, onToggleCardPreview, onFormat, onDeckChange, onViewChange, onToggleSource, onToggleLinks, onExportPdf, onExportMarkdown, onImportMarkdown, onShare, onRename, onSaveTemplate, onChooseTemplate, aiEnabled = true, onDraftCards, showAskPanel, onToggleAsk, showWebBrowser = false, onToggleWebBrowser, sourceCount = 0, scrollable = false, chapterBar = null, showFeynman = false, onToggleFeynman = null, findOpen = false, onToggleFind, onFocusMode }) {
  // Settings → Toolbar → Scroll sideways: one row that scrolls instead of
  // wrapping. A mouse wheel scrolls it too, like the tab strip.
  const barRef = useRef(null)
  useEffect(() => {
    const bar = barRef.current
    if (!bar || !scrollable) return
    const onWheel = (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      if (bar.scrollWidth <= bar.clientWidth) return
      e.preventDefault()
      bar.scrollLeft += e.deltaY
    }
    bar.addEventListener('wheel', onWheel, { passive: false })
    return () => bar.removeEventListener('wheel', onWheel)
  }, [scrollable])

  const timerRef = useRef(null)

  // Panels that open beside the paper. Feynman is off by default (Settings →
  // AI → Feynman panel), so its F is only here once it's turned on.
  const panels = [
    { on: showCardPreview, icon: WalletCards, label: 'Card preview', title: 'See the card this line makes (Ctrl+Shift+K)', keys: 'Ctrl+Shift+K', run: onToggleCardPreview },
    { on: showLinksPanel, icon: Link2, label: 'Links', title: 'Links to and from this document', run: onToggleLinks },
    { on: showSourcePanel, icon: Paperclip, label: 'Sources', title: 'Sources: files and web pages for this paper', run: onToggleSource, badge: sourceCount },
    aiEnabled && onToggleAsk && { on: showAskPanel, icon: MessageCircle, label: 'Ask', title: 'Ask about this paper (Ctrl+Shift+A)', keys: 'Ctrl+Shift+A', run: onToggleAsk },
    aiEnabled && onToggleFeynman && {
      on: showFeynman, icon: FeynmanIcon, label: 'Feynman', run: onToggleFeynman,
      title: showFeynman ? 'Close the Feynman panel' : 'Feynman: explain a heading out loud and see how much of it you covered',
    },
    onToggleWebBrowser && { on: showWebBrowser, icon: Globe, label: 'Web browser', title: showWebBrowser ? 'Close the web browser' : 'Open a web browser beside the editor', run: onToggleWebBrowser },
  ].filter(Boolean)
  const level = useFit(barRef, timerRef, `${deckName} ${panels.length} ${aiEnabled} ${scrollable}`)

  const more = [
    // The button goes in here when the toolbar is at its narrowest.
    ...(level >= 3 ? [{ icon: Maximize2, label: 'Focus mode', keys: 'Ctrl+Shift+F', run: onFocusMode }, 'sep'] : []),
    { icon: Pencil, label: 'Rename paper…', keys: 'F2', run: onRename },
    { icon: LayoutTemplate, label: 'Select a template…', run: onChooseTemplate },
    { icon: BookmarkPlus, label: 'Save as template…', run: onSaveTemplate }, 'sep',
    { icon: FileInput, label: 'Import Markdown or a shared paper…', run: onImportMarkdown },
    'sep',
    { icon: FileText, label: 'Export as Markdown', run: onExportMarkdown },
    { icon: PdfIcon, label: 'Export as PDF', run: onExportPdf },
    ...(onShare ? [{ icon: Share, label: 'Share with its pictures (.zip)', run: onShare }] : []),
    // Only on a paper that is a chapter of its folder's book or course. Grayed
    // out while Settings → Chapter Bar shows the bar on every paper.
    ...(chapterBar ? ['sep', {
      icon: BookOpen, label: 'Chapter bar on this paper', checked: !!chapterBar.on, disabled: chapterBar.global, run: chapterBar.onToggle,
      title: chapterBar.global ? 'On for every paper (Settings → Chapter Bar)' : undefined,
    }] : []),
  ]

  return (
    <div className={`editor-toolbar${scrollable ? ' scrollable' : ''}${level > 0 ? ' compact' : ''}`} ref={barRef}>
      <div className="tb-group">
        <button className="header-icon-btn" title="Back (Ctrl+Alt+←)" aria-label="Back"
          disabled={!canBack} onClick={onBack}>
          <ChevronLeft size={16} />
        </button>
        <button className="header-icon-btn" title="Forward (Ctrl+Alt+→)" aria-label="Forward"
          disabled={!canForward} onClick={onForward}>
          <ChevronRight size={16} />
        </button>
      </div>

      <div className="tb-group">
        <DeckPicker value={deckName} decks={decks} onChange={onDeckChange} onOpen={onDecksOpen}
          title={`Deck for this paper's cards: ${deckName.replaceAll('::', ' › ')}`} />
        <div ref={timerRef}><ToolbarTimer /></div>
      </div>

      <FormattingButtons onFormat={onFormat} fold={level - 1} />

      {aiEnabled && onDraftCards && (
        <button className="header-ai-btn" title="Draft cards from the selected lines (Ctrl+Shift+D)" aria-label="Draft cards" onClick={onDraftCards}>
          <Sparkles size={14} />
          <span className="tb-label">Draft cards</span>
        </button>
      )}

      {/* Pinned to the right end; wraps as one unit when there is no room. */}
      <div className="editor-toolbar-end">
        <div className="view-toggle" role="group" aria-label="View">
          <button className={`view-toggle-btn ${viewMode === 'blocks' ? 'active' : ''}`} title="Editor view (Ctrl+Shift+E switches)"
            aria-label="Editor view" aria-pressed={viewMode === 'blocks'} onClick={() => onViewChange('blocks')}>
            <Eye size={13} />
            <span className="tb-label">Editor</span>
          </button>
          <button className={`view-toggle-btn ${viewMode === 'source' ? 'active' : ''}`} title="Source view (Ctrl+Shift+E switches)"
            aria-label="Source view" aria-pressed={viewMode === 'source'} onClick={() => onViewChange('source')}>
            <Pencil size={13} />
            <span className="tb-label">Source</span>
          </button>
        </div>

        <div className="tb-group">
          <button className={`header-icon-btn ${findOpen ? 'active' : ''}`} title="Find and replace in this paper (Ctrl+F)"
            aria-label="Find and replace" aria-pressed={findOpen}
            onMouseDown={(e) => e.preventDefault()} onClick={onToggleFind}>
            <Search size={16} />
          </button>
          {level < 3 && (
            <button className="header-icon-btn" title="Focus mode: only the page (Ctrl+Shift+F)" aria-label="Focus mode"
              onMouseDown={(e) => e.preventDefault()} onClick={onFocusMode}>
              <Maximize2 size={15} />
            </button>
          )}
        </div>

        <div className="tb-group" role="group" aria-label="Panels">
          {level < 3 ? panels.map(({ on, icon: Icon, label, title, run, badge }) => (
            <button key={label} type="button" className={`header-icon-btn ${on ? 'active' : ''}`} title={title} aria-label={label} aria-pressed={!!on} onClick={run}>
              <Icon size={16} />
              {badge > 0 && <span className="badge">{badge}</span>}
            </button>
          )) : (
            <ToolbarMenu icon={PanelRight} title="Panels beside the paper" active={panels.some((p) => p.on)}
              items={panels.map(({ on, icon, label, keys, run }) => ({ icon, label, keys, run, checked: !!on }))} />
          )}
        </div>

        <div className="tb-group">
          <ToolbarMenu icon={MoreHorizontal} title="Rename, import, export and share" items={more} chevron={false} />
        </div>
      </div>
    </div>
  )
}

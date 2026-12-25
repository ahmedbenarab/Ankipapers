import React, { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo } from 'react'
import { Minimize2 } from 'lucide-react'
import { flushSync } from 'react-dom'
import { useSmoothState } from './smoothly'
import {
  initBridge, listPapers, loadPaper, savePaper, createPaper, deletePaper,
  generateCards, reviewChanges, checkAnkiEditConflicts, getDecks, createFolder, getFolders, movePaperToFolder,
  deleteFolder, renameFolder, moveFolder,
  pickImage, pasteImage, exportPdf, exportMarkdown, importMarkdown, getSettings, saveSettings as saveSettingsBridge,
  getMediaDir, getTextReplacements, convertEmphasisToTags, openInBrowser, moveCardsToDeck, saveSourceLink, loadSourceLink, openUrl,
  getNoteStats, unsuspendNote, setWebBrowser, getWebBrowser, sharePaper, sharePapers, shareFolder,
} from './bridge'
import { buildOutline } from './outline'
import { moveSection, dropSection, deleteSection, sectionMoves, headingWords, renameHeading } from './sectionMoves'
import { listLines, weakCardCount } from './listCards'
import { buildCardRefIndex, resolveNoteIdFromIndex } from './crossLink'
import Sidebar from './components/Sidebar'
import EditorHeader from './components/EditorHeader'
import TabBar from './components/TabBar'
import SourceEditor from './components/SourceEditor'
import TemplateGallery, { EmptyPaper } from './components/TemplateGallery'
import { isEmptyPaper, withTemplate } from './templates'
import { NewPaperDialog, RenameDialog, SaveTemplateDialog } from './components/NameDialog'
import BlockEditor from './components/BlockEditor'
import BottomToolbar from './components/BottomToolbar'
import WelcomeScreen from './components/WelcomeScreen'
import { resolveApTarget, parseApTarget, ensureApBlockId, findHeaderRenames, retitleLinks } from './docLinks'
import { renderPrintHtml } from './printDocument'
import { buildReplacementMap } from './blockFormat'
import LinkPicker from './components/LinkPicker'
import CommandPalette from './components/CommandPalette'
import LinksPanel from './components/LinksPanel'
import GraphView from './components/GraphView'
import ErrorBoundary from './components/ErrorBoundary'
import Toast from './components/Toast'
import Settings from './components/Settings'
import GuideWindow from './components/GuideWindow'
import TagShortcutsDialog from './components/TagShortcutsDialog'
import GenerateConflictModal from './components/GenerateConflictModal'
import ChangeReview from './components/ChangeReview'
import { TimerDonePopup } from './components/ToolbarTimer'
import CardPreview from './components/CardPreview'
import { timer } from './timerStore'
import GenerateWheel from './components/GenerateWheel'
import FolderGenerateDialog from './components/FolderGenerateDialog'
import TableDialog from './components/TableDialog'
import SourcesPanel from './components/SourcesPanel'
import { sourceKey } from './sourceKeys'
import ChapterStrip from './components/ChapterStrip'
import HeadingPath from './components/HeadingPath'
import FolderSourceDialog from './components/FolderSourceDialog'
import AskPanel from './components/AskPanel'
import FeynmanPanel from './components/FeynmanPanel'
import { setFeynmanMarks, feynmanDateStamp } from './feynman'
import {
  srcForPaper, srcAttachPaperFile, srcAttachPaperWeb, srcDetachPaper, srcCreateChapterPaper,
  srcFoldersSummary, srcFolderAttachFile, srcFolderDetach,
} from './aiBridge'
import { getApBlockId } from './docLinks'
import { createHistory } from './history'
import FindBar from './components/FindBar'
import useDrafts from './useDrafts'

// Sidebar sizing. SNAP is the width below which a drag stops resizing and
// collapses to the icon rail instead, so you can put the tree away with the
// same gesture you use to narrow it.
const IS_MAC = typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '')

const SIDEBAR_DEFAULT_WIDTH = 260

const TOAST_MS = 3000
// What Add to Anki did, or why it couldn't: long enough to read, with an x.
const RESULT_TOAST_MS = 60000

// Let the folder-Generate progress dialog paint before the next paper: each
// Generate holds Anki's main thread until it returns. Never waits on animation
// frames alone -- browsers stop them entirely while the window is hidden
// (minimized), which froze the whole run until the window came back. Whichever
// comes first: two frames, or 120ms.
const letPaint = () => Promise.race([
  new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  new Promise((r) => setTimeout(r, 120)),
]).then(() => new Promise((r) => setTimeout(r, 30)))
const SIDEBAR_MIN_WIDTH = 180
const SIDEBAR_MAX_WIDTH = 480
const SIDEBAR_SNAP_WIDTH = 120

const clampSidebarWidth = (w) =>
  Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, Math.round(w)))

// The Sources panel can take up to half the window, so a PDF can be read at
// a useful size while the editor keeps the other half.
const SOURCE_PANEL_MIN_WIDTH = 280
const clampSourcePanelWidth = (w) => {
  const max = Math.max(SOURCE_PANEL_MIN_WIDTH, Math.floor(window.innerWidth / 2))
  return Math.max(SOURCE_PANEL_MIN_WIDTH, Math.min(max, Math.round(w)))
}


function folderPathAfterRename(oldPath, newName) {
  const p = oldPath.includes('/') ? oldPath.slice(0, oldPath.lastIndexOf('/')) : ''
  const n = newName.trim()
  return p ? `${p}/${n}` : n
}

function folderPathAfterMove(folderPath, newParentPath) {
  const name = folderPath.includes('/') ? folderPath.slice(folderPath.lastIndexOf('/') + 1) : folderPath
  const p = (newParentPath || '').trim()
  return p ? `${p}/${name}` : name
}

function mapSelectedFolderAfterRename(selected, oldPath, newPath) {
  if (!selected) return selected
  if (selected === oldPath) return newPath
  if (selected.startsWith(oldPath + '/')) return newPath + selected.slice(oldPath.length)
  return selected
}

function mapPaperFolderAfterRename(fp, oldPath, newPath) {
  if (!fp) return fp
  if (fp === oldPath) return newPath
  if (fp.startsWith(oldPath + '/')) return newPath + fp.slice(oldPath.length)
  return fp
}

function mapSelectedFolderAfterDelete(selected, deletedPath) {
  if (!selected) return selected
  const parent = deletedPath.includes('/') ? deletedPath.slice(0, deletedPath.lastIndexOf('/')) : ''
  if (selected === deletedPath || selected.startsWith(deletedPath + '/')) {
    return parent || null
  }
  return selected
}

function mapPaperFolderAfterDelete(fp, deletedPath) {
  if (!fp) return fp
  const parent = deletedPath.includes('/') ? deletedPath.slice(0, deletedPath.lastIndexOf('/')) : ''
  if (fp === deletedPath || fp.startsWith(deletedPath + '/')) {
    return parent
  }
  return fp
}

export default function App() {
  const [papers, setPapers] = useState([])
  const [folders, setFolders] = useState({ name: 'Root', children: [] })
  const [activePaperId, setActivePaperId] = useState(null)
  // Open tabs: an ordered list of paper ids. Only one paper is ever loaded;
  // a tab is just a shortcut back to a paper you had open.
  const [openTabs, setOpenTabs] = useState([])
  const openTabsRef = useRef(openTabs)
  openTabsRef.current = openTabs
  const tabsLoadedRef = useRef(false)
  // What the open paper looked like when it was last saved, for the unsaved
  // dot on its tab. The tick forces a re-render when a save happens without a
  // state change (autosave).
  const savedRef = useRef({ id: null, content: '', title: '' })
  const [, setSavedTick] = useState(0)
  // The open paper's text as of the last backlink check (reconcileBacklinks).
  const linkBaselineRef = useRef({ id: null, content: '' })
  // Back / forward: the papers (and lines) you have visited, in order.
  const navRef = useRef({ stack: [], index: -1 })
  const [navState, setNavState] = useState({ canBack: false, canForward: false })
  const [paper, setPaper] = useState(null)
  const [decks, setDecks] = useState([])
  const [viewMode, setViewMode] = useState('blocks') // 'blocks' or 'source'
  const [toast, setToast] = useState(null)
  // Add to Anki's outcome has a box of its own, so a passing "Saved" message
  // neither replaces it nor cuts its time short.
  const [resultToast, setResultToast] = useState(null)
  // The loading wheel: null | { phase: 'checking' | 'adding' | 'finishing', done, total }
  const [genProgress, setGenProgress] = useState(null)
  const [cardCounts, setCardCounts] = useState({ basic: 0, reversible: 0, cloze: 0 })
  const [showSettings, setShowSettings] = useState(false)
  // The guide's window, and the topic it reopens on.
  const [showGuide, setShowGuide] = useState(false)
  const [guideTopic, setGuideTopic] = useState('start')
  const [settings, setSettings] = useState({})
  const [selectedFolder, setSelectedFolder] = useState(null)
  const [mediaDir, setMediaDir] = useState('')
  const [generateConflict, setGenerateConflict] = useState(null)
  const [changeReview, setChangeReview] = useState(null) // {paperId, policy, review}
  const [tableDialog, setTableDialog] = useState(null)
  const [showSourcePanel, setShowSourcePanel] = useSmoothState(false)
  const [sourcePanelWidth, setSourcePanelWidth] = useState(360)
  // Sidebar width and collapsed state. Both are restored from settings once
  // they load, so the layout you left behind is the one you come back to.
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_DEFAULT_WIDTH)
  const [sidebarCollapsed, setSidebarCollapsed] = useSmoothState(false)
  
  // ─── UI Operation Lock ───────────────────────────
  const [isBusy, setIsBusy] = useState(false)
  const isBusyRef = useRef(false)
  const keyboardLockUntilRef = useRef(0)
  
  // What the lock is currently held for, so the window can say what it is
  // waiting on if you close it mid-operation. 'saving' | 'generating' | null.
  const busyKindRef = useRef(null)

  const setBusy = useCallback((state, kind = 'saving') => {
    if (state) keyboardLockUntilRef.current = Date.now() + 600
    setIsBusy(state)
    isBusyRef.current = state
    busyKindRef.current = state ? kind : null
  }, [])

  const editorRef = useRef(null)
  const blockEditorRef = useRef(null)

  // Always the currently-open paper. Read this (never a captured `paper`)
  // anywhere that writes to storage.
  const paperRef = useRef(null)
  paperRef.current = paper

  // Draft cards (AI). showToast is defined further down; read it through a ref.
  const toastRef = useRef(null)
  const aiOnRef = useRef(true)
  const drafts = useDrafts({ paperRef, onError: (m) => toastRef.current?.(m, 'error') })
  const [settingsSection, setSettingsSection] = useState(null)
  const openAiSettings = useCallback(() => { setSettingsSection('ai'); setShowSettings(true) }, [])
  const viewModeRef = useRef(viewMode)
  viewModeRef.current = viewMode

  // The papers list, readable from callbacks without depending on it.
  const papersRef = useRef(papers)
  papersRef.current = papers

  // Undo / redo steps, kept per paper while the window is open (history.js).
  const [history] = useState(createHistory)
  const historyTimerRef = useRef(null)
  // Records the open paper's text now instead of after the typing pause. An
  // editor passes the text itself right after an edit that isn't drawn yet.
  const handleHistoryCheckpoint = useCallback((text, carets) => {
    clearTimeout(historyTimerRef.current)
    if (paperRef.current) history.push(text ?? paperRef.current.content, carets)
  }, [history])

  // ─── Initialize ──────────────────────────────────
  useEffect(() => {
    initBridge().then(async () => {
      await refreshPapers()
      await refreshDecks()
      await refreshFolders()
      const s = await getSettings()
      setSettings(s)
      // Restore open tabs, dropping ids for papers that no longer exist.
      const known = new Set(papersRef.current.map((p) => p.id))
      const stored = Array.isArray(s.open_tabs) ? s.open_tabs : []
      setOpenTabs(stored.filter((id) => known.has(id)))
      tabsLoadedRef.current = true
      if (Number.isFinite(s.sidebar_width)) setSidebarWidth(clampSidebarWidth(s.sidebar_width))
      setSidebarCollapsed(!!s.sidebar_collapsed, { now: true })
      // Apply theme and color scheme
      document.documentElement.dataset.theme = s.editor_theme || 'dark'
      document.documentElement.dataset.scheme = s.color_scheme || 'mono'
      const md = await getMediaDir()
      setMediaDir(md.base_url || '')
    })
  }, [setSidebarCollapsed])

  const refreshPapers = useCallback(async () => {
    const list = await listPapers()
    papersRef.current = list
    setPapers(list)
  }, [])
  const refreshDecks = useCallback(async () => { setDecks(await getDecks()) }, [])
  const refreshFolders = useCallback(async () => { setFolders(await getFolders()) }, [])

  // ─── Paper Operations ────────────────────────────
  const markSaved = useCallback((p) => {
    if (!p) return
    savedRef.current = { id: p.id, content: p.content, title: p.title }
    setSavedTick((t) => t + 1)
  }, [])

  // Saves a paper and, when it is the open one, records the snapshot the
  // unsaved indicator compares against. Same contract as savePaper.
  const persistPaper = useCallback(async (p) => {
    const res = await savePaper(p)
    if (!(res && res.error) && p.id === paperRef.current?.id) markSaved(p)
    return res
  }, [markSaved])

  // ─── Backlink-aware rename ───────────────────────
  // Runs on an explicit save and whenever you leave a paper (not on autosave,
  // which would interrupt mid-word). Compares the paper against its text at
  // the last check; for each anchored heading whose text changed, offers to
  // rewrite links elsewhere that still quote the old heading verbatim.
  // Returns the paper to save — with its own links updated if it had any.
  const reconcileBacklinks = useCallback(async (current) => {
    if (!current) return current
    const base = linkBaselineRef.current
    const baseline = base.id === current.id ? base.content : null
    linkBaselineRef.current = { id: current.id, content: current.content }
    if (baseline == null || baseline === current.content) return current
    const renames = findHeaderRenames(baseline, current.content)
      .filter((r) => !/[\][]/.test(r.newText))
    if (!renames.length) return current

    // Read links from the papers list, with the open paper's live text in
    // place of its (possibly stale) listing.
    const live = new Map([[current.id, current.content]])
    const corpus = () => papersRef.current.map((p) =>
      live.has(p.id) ? { ...p, content: live.get(p.id) } : p)
    const touched = new Set()
    for (const r of renames) {
      const hits = retitleLinks(corpus(), r.blockId, r.oldText, r.newText)
      if (!hits.length) continue
      const n = hits.reduce((sum, h) => sum + h.count, 0)
      const ok = window.confirm(
        `The heading "${r.oldText}" is now "${r.newText}".\n\n` +
        `Update ${n} link${n === 1 ? '' : 's'} in ${hits.length} paper${hits.length === 1 ? '' : 's'} ` +
        `that still read "${r.oldText}"?`
      )
      if (!ok) continue
      for (const h of hits) { live.set(h.paperId, h.content); touched.add(h.paperId) }
    }
    if (!touched.size) return current

    let result = current
    for (const pid of touched) {
      const content = live.get(pid)
      if (pid === current.id) {
        result = { ...current, content }
        setPaper((prev) => (prev && prev.id === pid ? { ...prev, content } : prev))
        linkBaselineRef.current = { id: pid, content }
        clearTimeout(historyTimerRef.current)
        history.reset(pid, content)
      } else {
        const p = papersRef.current.find((x) => x.id === pid)
        if (p) await savePaper({ ...p, content })
      }
    }
    await refreshPapers()
    showToast('Links updated', 'success')
    return result
  }, [refreshPapers, history])

  // ─── Back / forward ──────────────────────────────
  const syncNav = useCallback(() => {
    const { stack, index } = navRef.current
    setNavState({ canBack: index > 0, canForward: index < stack.length - 1 })
  }, [])

  const pushNav = useCallback((paperId, lineIndex = -1) => {
    const nav = navRef.current
    const top = nav.stack[nav.index]
    if (top && top.paperId === paperId && top.lineIndex === lineIndex) return
    nav.stack = nav.stack.slice(0, nav.index + 1)
    nav.stack.push({ paperId, lineIndex })
    if (nav.stack.length > 100) nav.stack.shift()
    nav.index = nav.stack.length - 1
    syncNav()
  }, [syncNav])

  // Adds `id` to the tab strip if it isn't there, right after `afterId` (the
  // tab you came from) so papers reached by following links sit together.
  const addTab = useCallback((id, afterId) => {
    setOpenTabs((prev) => {
      if (prev.includes(id)) return prev
      const at = prev.indexOf(afterId)
      if (at === -1) return [...prev, id]
      return [...prev.slice(0, at + 1), id, ...prev.slice(at + 1)]
    })
  }, [])

  // Options: skipSave — leave the current paper unsaved (it was deleted);
  // fromHistory — a back/forward move, so don't record it; lineIndex — the
  // line this visit lands on, remembered for back/forward.
  const handleSelectPaper = useCallback(async (id, { skipSave = false, fromHistory = false, lineIndex = -1 } = {}) => {
    let current = paperRef.current
    if (current && current.id !== id && !skipSave) {
      current = await reconcileBacklinks(current)
      await persistPaper(current)
    }
    const loaded = await loadPaper(id)
    if (loaded) {
      addTab(id, current?.id)
      if (!fromHistory) pushNav(id, lineIndex)
      setPaper(loaded)
      setActivePaperId(id)
      markSaved(loaded)
      linkBaselineRef.current = { id, content: loaded.content }
      handleHistoryCheckpoint()
      history.open(id, loaded.content)
    }
  }, [addTab, reconcileBacklinks, persistPaper, markSaved, pushNav, history, handleHistoryCheckpoint])

  const goHistory = useCallback(async (step) => {
    const nav = navRef.current
    const to = nav.index + step
    if (to < 0 || to >= nav.stack.length) return
    nav.index = to
    syncNav()
    const entry = nav.stack[to]
    const alreadyOpen = paperRef.current?.id === entry.paperId
    if (!alreadyOpen) await handleSelectPaper(entry.paperId, { fromHistory: true })
    if (entry.lineIndex >= 0) {
      setTimeout(() => blockEditorRef.current?.revealBlock?.(entry.lineIndex), alreadyOpen ? 30 : 320)
    }
  }, [handleSelectPaper, syncNav])

  const cycleTab = useCallback((dir) => {
    const tabs = openTabsRef.current
    if (!tabs.length) return
    const at = tabs.indexOf(paperRef.current?.id)
    const next = at === -1 ? (dir > 0 ? 0 : tabs.length - 1) : (at + dir + tabs.length) % tabs.length
    if (tabs[next] !== paperRef.current?.id) handleSelectPaper(tabs[next])
  }, [handleSelectPaper])

  const handleCreatePaper = useCallback(async (title, folderPath = '') => {
    // Save what's open first, as switching papers does — otherwise unsaved
    // edits (and the title shown on its tab) would be lost.
    const current = paperRef.current
    if (current) await persistPaper(await reconcileBacklinks(current))
    const newPaper = await createPaper(title, folderPath)
    if (newPaper?.error) { showToast(`Couldn't create the paper: ${newPaper.error}`, 'error'); return }
    await refreshPapers()
    addTab(newPaper.id, current?.id)
    pushNav(newPaper.id)
    handleHistoryCheckpoint()
    history.open(newPaper.id, newPaper.content)
    setPaper(newPaper)
    setActivePaperId(newPaper.id)
    markSaved(newPaper)
    linkBaselineRef.current = { id: newPaper.id, content: newPaper.content }
  }, [refreshPapers, addTab, persistPaper, reconcileBacklinks, pushNav, markSaved, history, handleHistoryCheckpoint])

  // The box that asks for a name: { folder } for a new paper, { id, name } to
  // rename one, { template: paper } to save one as a template.
  const [naming, setNaming] = useState(null)
  const closeNaming = useCallback(() => setNaming(null), [])
  const askNewPaper = useCallback((folder = '') => setNaming({ folder: folder || '' }), [])
  const askRename = useCallback((id) => {
    const current = paperRef.current
    const target = current && (!id || current.id === id) ? current : papersRef.current.find((p) => p.id === id)
    if (target) setNaming({ id: target.id, name: target.title || '' })
  }, [])

  const askSaveTemplate = useCallback((id) => {
    const current = paperRef.current
    const template = current && (!id || current.id === id) ? current : papersRef.current.find((p) => p.id === id)
    if (template) setNaming({ template })
  }, [])

  // The template gallery, for the open paper.
  const [showTemplates, setShowTemplates] = useState(false)
  const openTemplates = useCallback(() => setShowTemplates(true), [])
  const closeTemplates = useCallback(() => setShowTemplates(false), [])

  // Removes a tab from the strip and returns the tab that should take its
  // place when it was the active one (the right-hand neighbor, else the
  // left), or null when it was the last tab.
  const removeTab = useCallback((id) => {
    const tabs = openTabsRef.current
    const at = tabs.indexOf(id)
    if (at === -1) return null
    const next = tabs.filter((t) => t !== id)
    openTabsRef.current = next
    setOpenTabs(next)
    return next[at] ?? next[at - 1] ?? null
  }, [])

  const handleDeletePapers = useCallback(async (ids) => {
    // The open paper goes last, so the tab that takes its place is one that stays.
    const order = [...ids].sort((a, b) => (a === activePaperId) - (b === activePaperId))
    const nav = navRef.current
    const failed = []
    for (const id of order) {
      const res = await deletePaper(id)
      if (res?.error) { failed.push(res.error); continue }
      history.forget(id)
      const neighbor = removeTab(id)
      nav.stack = nav.stack.filter((e) => e.paperId !== id)
      nav.index = Math.min(nav.index, nav.stack.length - 1)
      syncNav()
      if (activePaperId === id) {
        setPaper(null); setActivePaperId(null)
        // The deleted paper must not be saved on the way out — that would
        // quietly recreate it.
        if (neighbor) await handleSelectPaper(neighbor, { skipSave: true })
      }
    }
    await refreshPapers()
    const done = ids.length - failed.length
    if (failed.length) showToast(`${failed.length} of ${ids.length} could not be deleted: ${failed[0]}`, 'error')
    else showToast(done === 1 ? 'Paper deleted' : `${done} papers deleted`, 'success')
  }, [activePaperId, refreshPapers, removeTab, handleSelectPaper, syncNav, history])

  const handleCreateFolder = useCallback(async (name, parentPath = '') => {
    await createFolder(name, parentPath)
    await refreshFolders()
  }, [refreshFolders])

  const handleMovePapers = useCallback(async (ids, folderPath) => {
    const moving = ids.filter((id) => (papersRef.current.find((p) => p.id === id)?.folder_path || '') !== folderPath)
    if (!moving.length) return
    const failed = []
    for (const id of moving) {
      const res = await movePaperToFolder(id, folderPath)
      if (res?.error) failed.push(res.error)
      else setPaper((prev) => (prev && prev.id === id ? { ...prev, folder_path: folderPath } : prev))
    }
    await refreshPapers()
    const where = folderPath || 'the top level'
    if (failed.length) showToast(`${failed.length} of ${moving.length} could not be moved: ${failed[0]}`, 'error')
    else showToast(moving.length === 1 ? `Moved to ${where}` : `Moved ${moving.length} papers to ${where}`, 'success')
  }, [refreshPapers])

  // ─── Content Changes + Undo History ─────────────
  // Editors call handleHistoryCheckpoint (above) just before an edit that
  // should be an undo step of its own: moving or deleting lines, or swapping a
  // text-replacement shortcut for its phrase, where the first Ctrl+Z brings
  // the typed shortcut back, the way macOS does. The 400ms typing pause would
  // otherwise fold it into the typing before it.

  // ─── macOS Text Replacements ─────────────────────
  // On by default on a Mac (Settings can turn it off). Re-read whenever the
  // window comes back to the front, so edits made in System Settings show up
  // without restarting. See gui/text_replacements.py for why this is needed.
  const textReplacementsOn = IS_MAC && settings.text_replacements_enabled !== false
  const [textReplacements, setTextReplacements] = useState(null)
  useEffect(() => {
    if (!textReplacementsOn) { setTextReplacements(null); return }
    let alive = true
    const load = async () => {
      try {
        const res = await getTextReplacements()
        if (alive) setTextReplacements(buildReplacementMap(res?.items))
      } catch { /* keep whatever list we already had */ }
    }
    load()
    window.addEventListener('focus', load)
    return () => { alive = false; window.removeEventListener('focus', load) }
  }, [textReplacementsOn])

  // `paper` is replaced with a new object on every keystroke, so depending on
  // it here gave this callback a new identity every keystroke. That flowed
  // down as BlockEditor's `onChange`, rebuilding every callback that lists it
  // as a dependency, which handed every <Block/> new props and defeated their
  // React.memo — re-rendering the entire document on each character typed.
  // Read the paper from a ref instead so the identity stays stable; the state
  // update below already uses the functional form, so it never needs `paper`.
  //
  // paperRef is also what save/autosave/flush read, so they can never write a
  // stale snapshot captured in an old closure.
  const handleContentChange = useCallback((newContent) => {
    if (!paperRef.current) return
    setPaper(prev => ({ ...prev, content: newContent, modified_at: Date.now() / 1000 }))
    clearTimeout(historyTimerRef.current)
    historyTimerRef.current = setTimeout(() => history.push(newContent), 400)
  }, [history])

  const handleUseTemplate = useCallback((template) => {
    const current = paperRef.current
    if (!current) return
    handleHistoryCheckpoint()
    const content = withTemplate(current.content, current.title, template.content)
    handleContentChange(content)
    handleHistoryCheckpoint(content)
    showToast(`Added the template “${template.name}”`, 'success')
  }, [handleContentChange, handleHistoryCheckpoint])

  const stepHistory = useCallback((dir) => {
    handleHistoryCheckpoint()
    const to = history.step(dir)
    if (!to || !paperRef.current) return
    const next = { ...paperRef.current, content: to.content, modified_at: Date.now() / 1000 }
    paperRef.current = next
    setPaper(next)
    const ed = viewModeRef.current === 'source' ? editorRef.current : blockEditorRef.current
    ed?.restoreCaret?.(to.caret, to.content)
  }, [history, handleHistoryCheckpoint])
  const handleUndo = useCallback(() => stepHistory(-1), [stepHistory])
  const handleRedo = useCallback(() => stepHistory(1), [stepHistory])

  // Links point at paper ids, not titles, so they need no rewriting. A first
  // heading that is the paper's old name follows it. The open paper is saved right
  // away (with whatever else is unsaved in it, as autosave would) so the
  // sidebar picks up the new name; any other paper is saved on its own.
  const handleRenamePaper = useCallback(async (id, newTitle) => {
    const title = (newTitle || '').trim()
    if (!title) return
    const current = paperRef.current
    const target = current && current.id === id
      ? current
      : papersRef.current.find((p) => p.id === id)
    if (!target || target.title === title) return
    const isOpen = !!current && current.id === id
    const lines = (target.content || '').split('\n')
    const follows = !(isOpen && isBusyRef.current) && /^#\s/.test(lines[0]) && headingWords(lines[0]) === (target.title || '').trim()
    if (follows) lines[0] = renameHeading(lines[0], title)
    const updated = { ...target, title, content: follows ? lines.join('\n') : target.content }
    if (isOpen) {
      if (follows) {
        handleHistoryCheckpoint()
        history.push(updated.content)
      }
      setPaper((prev) => (prev && prev.id === id ? { ...prev, title, content: follows ? updated.content : prev.content } : prev))
      paperRef.current = updated
      if (isBusyRef.current) return  // saved with the paper once Generate/Save finishes
    }
    const res = await (isOpen ? persistPaper(updated) : savePaper(updated))
    if (res && res.error) {
      showToast(`Rename failed: ${res.error}`, 'error')
      return
    }
    await refreshPapers()
  }, [persistPaper, refreshPapers, history, handleHistoryCheckpoint])

  const handleDeckChange = useCallback(async (deckName) => {
    if (!paper) return
    const result = await moveCardsToDeck(paper.id, deckName)
    if (result.ok) {
      setPaper(prev => ({ ...prev, deck_name: deckName }))
      showToast(`Moved cards to ${deckName}`, 'success')
      refreshDecks()
    } else {
      showToast(`Error moving cards: ${result.error}`, 'error')
    }
  }, [paper, refreshDecks])

  // ─── Save ────────────────────────────────────────
  // Saves whatever is currently open. While this runs, isBusy is true, which
  // disables BOTH toolbar buttons — so Generate cannot start mid-save — and it
  // is cleared in `finally` so the buttons always come back, even on failure.
  const handleSave = useCallback(async () => {
    const current = paperRef.current
    if (!current || isBusyRef.current) return
    setBusy(true)
    try {
      const res = await persistPaper(await reconcileBacklinks(current))
      if (res && res.error) {
        showToast(`Save failed: ${res.error}`, 'error')
        return
      }
      await refreshPapers()
      showToast('Saved ✓', 'success')
    } catch (e) {
      showToast(`Save failed: ${e?.message || e}`, 'error')
    } finally {
      setBusy(false)
    }
  }, [refreshPapers, setBusy, persistPaper, reconcileBacklinks])

  // ─── Auto-save ───────────────────────────────────
  // Reads paperRef rather than closing over `paper`, for two reasons:
  //   - it can never persist a stale snapshot from an old closure, and
  //   - the timer no longer restarts on every keystroke (it used to depend on
  //     `paper`, so while you were typing it was cleared and recreated
  //     constantly and effectively never fired until you paused).
  useEffect(() => {
    const interval = (settings.auto_save_interval_seconds || 30) * 1000
    const timer = setInterval(async () => {
      const current = paperRef.current
      // Respect the UI lock for autosaves too!
      if (current && !isBusyRef.current) {
        try { await persistPaper(current) } catch { /* keep the timer alive */ }
      }
    }, interval)
    return () => clearInterval(timer)
  }, [settings.auto_save_interval_seconds, persistPaper])

  // ─── Document links ──────────────────────────────
  // Resolve a link target and go there. Anchors are resolved against the
  // papers list (paperId is only a hint; a header moved to another document
  // still resolves). Dangling links are reported rather than failing silently.
  const handleOpenDocLink = useCallback(async (target) => {
    if (!target) return
    const resolved = resolveApTarget(target, papersRef.current)
    if (!resolved) {
      const { blockId } = parseApTarget(target)
      showToast(
        blockId ? 'That link target no longer exists' : 'That linked document no longer exists',
        'error'
      )
      return
    }
    const alreadyOpen = paperRef.current && paperRef.current.id === resolved.paperId
    if (alreadyOpen) pushNav(resolved.paperId, resolved.lineIndex)
    else await handleSelectPaper(resolved.paperId, { lineIndex: resolved.lineIndex })
    if (resolved.lineIndex >= 0) {
      // Give the editor a beat to mount the newly opened document.
      setTimeout(() => {
        blockEditorRef.current?.revealBlock?.(resolved.lineIndex)
      }, alreadyOpen ? 30 : 320)
    }
  }, [handleSelectPaper, pushNav])

  // ─── Creating a link ─────────────────────────────
  // BlockEditor hands us the highlighted phrase; we pick a target, make sure
  // that target has a stable anchor, then let BlockEditor write the link.
  const [linkRequest, setLinkRequest] = useState(null)
  const [showLinksPanel, setShowLinksPanel] = useSmoothState(false)
  const [showCardPreview, setShowCardPreview] = useSmoothState(false)
  const [showAskPanel, setShowAskPanel] = useSmoothState(false)
  const [showFeynman, setShowFeynman] = useSmoothState(false)
  const [feynmanTopic, setFeynmanTopic] = useState(null) // heading line the Feynman panel is on
  const [showGraph, setShowGraph] = useState(false)

  // ─── Web browser ─────────────────────────────────
  // A native Qt view docked to the right of this whole page (see
  // gui/web_browser.py), so the page only switches it and sends it colors.
  // The pane's own close button reports back through
  // window.ankiPapersSetWebBrowserOpen.
  const [showWebBrowser, setShowWebBrowser] = useState(false)
  useEffect(() => {
    window.ankiPapersSetWebBrowserOpen = (open) => setShowWebBrowser(!!open)
    // A reloaded page (after a renderer crash) finds the pane already open.
    getWebBrowser().then((r) => { if (r?.open) setShowWebBrowser(true) })
    return () => { delete window.ankiPapersSetWebBrowserOpen }
  }, [])
  const toggleWebBrowser = useCallback(() => {
    setShowWebBrowser((v) => !v)
  }, [])
  const webBrowserUsedRef = useRef(false)
  useEffect(() => {
    // Nothing to tell the pane until it has been opened once.
    if (showWebBrowser) webBrowserUsedRef.current = true
    if (!webBrowserUsedRef.current) return
    const css = getComputedStyle(document.documentElement)
    const v = (name) => css.getPropertyValue(name).trim()
    const theme = {
      bg: v('--bg-secondary'), field: v('--bg-tertiary'), fg: v('--text-primary'),
      muted: v('--text-muted'), border: v('--border'), hover: v('--bg-hover'), accent: v('--accent'),
    }
    setWebBrowser(showWebBrowser, theme).then((r) => {
      if (r && !r.error && !!r.open !== showWebBrowser) setShowWebBrowser(!!r.open)
    })
  }, [showWebBrowser, settings?.editor_theme, settings?.color_scheme])

  // Open a document and reveal one of its lines. Used by the backlinks panel,
  // the graph and sidebar search, so all of them land the same way a link
  // does — in Source view too, where the caret moves to that line. Search
  // passes expandAll to unfold the whole paper; the others unfold only the
  // sections the line sits inside.
  const handleGoToLine = useCallback(async (paperId, lineIndex, { expandAll = false, align = 'center' } = {}) => {
    if (!paperId) return
    const alreadyOpen = paperRef.current?.id === paperId
    const line = lineIndex != null && lineIndex >= 0 ? lineIndex : -1
    if (alreadyOpen) pushNav(paperId, line)
    else await handleSelectPaper(paperId, { lineIndex: line })
    if (line >= 0) {
      setTimeout(() => {
        if (viewModeRef.current === 'source') editorRef.current?.goToLine?.(line, { align })
        else blockEditorRef.current?.revealBlock?.(line, { expandAll, align })
      }, alreadyOpen ? 30 : 320)
    }
  }, [handleSelectPaper, pushNav])

  const handleRequestCreateLink = useCallback((req) => {
    if (req?.phrase) setLinkRequest(req)
  }, [])

  const linkTo = useCallback(async (req, pick) => {
    const openId = paperRef.current?.id
    const sameDocument = pick.paperId === openId

    // A header in ANOTHER document needs its anchor written over there first.
    // Same-document targets are anchored by BlockEditor in the same edit, so
    // the whole thing lands as one change.
    let targetBlockId = ''
    if (!pick.isDocument && pick.lineIndex >= 0 && !sameDocument) {
      const target = papersRef.current.find((p) => p.id === pick.paperId)
      if (!target) { showToast('That document could not be found', 'error'); return }
      const lines = String(target.content || '').split('\n')
      const anchored = ensureApBlockId(lines[pick.lineIndex] ?? '')
      targetBlockId = anchored.blockId
      if (anchored.changed) {
        lines[pick.lineIndex] = anchored.line
        const res = await savePaper({ ...target, content: lines.join('\n') })
        if (res && res.error) { showToast(`Could not anchor the target: ${res.error}`, 'error'); return }
        await refreshPapers()
      }
    }

    const written = blockEditorRef.current?.insertDocLink({
      index: req.index,
      selStart: req.selStart,
      selEnd: req.selEnd,
      phrase: req.typed && req.phrase,
      typed: req.typed,
      targetPaperId: pick.paperId,
      targetBlockId,
      targetLineIndex: (!pick.isDocument && sameDocument) ? pick.lineIndex : null,
    })
    if (!written) showToast('Could not create the link', 'error')
    else if (!req.typed) showToast(`Linked to ${pick.label}`, 'success')
  }, [refreshPapers])

  const handlePickLinkTarget = useCallback((pick) => {
    const req = linkRequest
    setLinkRequest(null)
    if (req && pick) linkTo(req, pick)
  }, [linkRequest, linkTo])

  // ─── Final save on window close ──────────────────
  // When you close the window, gui/webview.py asks this page — repeatedly —
  // whether it is safe to go yet, and only tears the page down once the answer
  // is 'done'.
  //
  // It has to work by asking rather than by waiting, because Qt's
  // runJavaScript() cannot wait for a Promise: it hands the return value back
  // through a plain value conversion, and a Promise converts to "finished, no
  // result" instantly. That is exactly what went wrong before. The old
  // window.ankiPapersFlush() was an async function, so Qt treated the very
  // first call as complete, closed the window, and cut the bridge out from
  // under a save that had barely started — losing whatever had not reached
  // storage yet.
  //
  // So this returns a plain string, every time, immediately:
  //   'generating' — cards are being written to Anki; interrupting is worst
  //   'saving'     — the document is being written to storage
  //   'done'       — everything is on disk, the window can close
  const closeFlushRef = useRef(null)  // null = not started | 'running' | 'done'
  useEffect(() => {
    window.ankiPapersCloseState = () => {
      // 1. Anything you started yourself finishes first.
      if (isBusyRef.current) return busyKindRef.current || 'saving'
      // 2. Then the state of the one final save, if it has been started.
      if (closeFlushRef.current === 'running') return 'saving'
      if (closeFlushRef.current === 'done') return 'done'
      // 3. Nothing open means nothing to write. Answered fresh every time
      //    rather than latched, so this can never be remembered as 'done'
      //    from an earlier moment when no document happened to be open.
      const current = paperRef.current
      if (!current) return 'done'
      // 4. Start that final save — once, however many times this is called.
      closeFlushRef.current = 'running'
      Promise.resolve()
        .then(() => savePaper(current))
        .catch(() => { /* closing anyway; never strand the window */ })
        .finally(() => { closeFlushRef.current = 'done' })
      return 'saving'
    }

    // Kept for an older gui/webview.py that still calls the flush — the two
    // halves of the add-on are copied into place separately, so a new web/
    // build has to stay compatible with a webview.py that has not been
    // replaced yet.
    window.ankiPapersFlush = async () => {
      const current = paperRef.current
      if (!current) return true
      try {
        await savePaper(current)
      } catch { /* closing anyway — never block the window */ }
      return true
    }

    // A page-level backstop for any teardown that doesn't ask at all.
    const onPageHide = () => {
      const current = paperRef.current
      if (current) { try { savePaper(current) } catch { /* ignore */ } }
    }
    window.addEventListener('pagehide', onPageHide)
    return () => {
      delete window.ankiPapersCloseState
      delete window.ankiPapersFlush
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [])

  // ─── Format Actions ──────────────────────────────
  const openTableDialog = useCallback((mode = 'insert', preset = null) => {
    setTableDialog({
      mode,
      rows: preset?.rows || 2,
      cols: preset?.cols || 2,
    })
  }, [])

  /** Source view, at this line (a picture's "Show in Source view"). */
  const showInSource = useCallback((line) => {
    setViewMode('source')
    setTimeout(() => editorRef.current?.goToLine?.(line), 60)
  }, [])

  const applyTableDialog = useCallback((payload) => {
    if (viewMode === 'source') {
      if (editorRef.current) editorRef.current.applyFormat('tableApply', payload)
    } else if (viewMode === 'blocks') {
      if (blockEditorRef.current) blockEditorRef.current.applyFormat('tableApply', payload)
    }
    setTableDialog(null)
  }, [viewMode])

  const handleFormat = useCallback(async (action) => {
    if (action === 'insertTable') {
      const ctx = viewMode === 'source'
        ? editorRef.current?.getTableContext?.()
        : blockEditorRef.current?.getTableContext?.()
      openTableDialog(ctx ? 'edit' : 'insert', ctx || undefined)
      return
    }

    if (action === 'insertImage') {
      const result = await pickImage()
      if (!result.canceled && result.markdown) {
        if (viewMode === 'source' && editorRef.current) {
          editorRef.current.applyFormat('insertImageMd', result.markdown)
        } else if (viewMode === 'blocks' && blockEditorRef.current) {
          blockEditorRef.current.applyFormat('insertImageMd', result.markdown)
        }
      }
      return
    }

    const editor = viewMode === 'source' ? editorRef.current : blockEditorRef.current
    const problem = editor?.applyFormat(action)
    if (typeof problem === 'string') showToast(problem, 'error')
  }, [viewMode, paper, handleContentChange, openTableDialog])

  // ─── Home ───────────────────────────────────────
  const handleGoHome = useCallback(async () => {
    if (paper) await persistPaper(await reconcileBacklinks(paper))
    setPaper(null)
    setActivePaperId(null)
  }, [paper, persistPaper, reconcileBacklinks])

  // ─── Tabs ───────────────────────────────────────
  const handleCloseTab = useCallback(async (id) => {
    drafts.dropPaper(id)
    const neighbor = removeTab(id)
    if (paperRef.current?.id !== id) return
    if (neighbor) await handleSelectPaper(neighbor)
    else await handleGoHome()
  }, [removeTab, handleSelectPaper, handleGoHome, drafts])

  // ─── PDF Export ──────────────────────────────────
  const handleExportPdf = useCallback(async () => {
    if (!paper || isBusyRef.current) return
    setBusy(true)
    try {
      await persistPaper(paper)
      // Build the printable document here rather than in Python, so the PDF
      // and the document view share one renderer and cannot drift apart.
      let html = ''
      try {
        html = renderPrintHtml(paper, { mediaDir })
      } catch (e) {
        // Never block the export on a rendering fault; Python's older
        // converter still produces something.
        console.error('[Anki Papers] print rendering failed', e)
      }
      const result = await exportPdf(paper.id, html)
      if (result.canceled) return
      if (result.ok) showToast('PDF exported successfully', 'success')
      else if (result.error) showToast(`Export failed: ${result.error}`, 'error')
    } finally {
      setBusy(false)
    }
  }, [paper, mediaDir, setBusy, persistPaper])

  // ─── Markdown Import/Export ─────────────────────
  const handleImportMarkdown = useCallback(async () => {
    const result = await importMarkdown()
    if (result.canceled) return
    if (result.error) { showToast(`Import failed: ${result.error}`, 'error'); return }
    if (result.share) await refreshFolders()
    await refreshPapers()
    setPaper(result)
    setActivePaperId(result.id)
    if (!result.share) { showToast('Markdown imported', 'success'); return }
    const pics = `${result.pictures} picture${result.pictures === 1 ? '' : 's'}`
    const missing = result.missing?.length
      ? ` (${result.missing.length} picture${result.missing.length === 1 ? ' was' : 's were'} missing on the sender's computer)`
      : ''
    showToast(result.kind === 'folder'
      ? `Imported the folder “${result.folder}”: ${result.papers} paper${result.papers === 1 ? '' : 's'}, ${pics}${missing}`
      : `Imported “${result.title}” with ${pics}${missing}`, 'success')
  }, [refreshPapers, refreshFolders])

  // Share: the paper or folder plus every picture it shows, as one .zip.
  const reportShare = useCallback((result, what) => {
    if (!result || result.canceled) return
    if (result.error) { showToast(`Share failed: ${result.error}`, 'error'); return }
    const pics = `${result.pictures} picture${result.pictures === 1 ? '' : 's'}`
    if (result.missing?.length) {
      // It worked; a picture already missing here just couldn't come along.
      showToast(`Shared ${what} with ${pics}. Not found, so left out: ${result.missing.join(', ')}`, 'success')
    } else {
      showToast(`Shared ${what} with ${pics}`, 'success')
    }
  }, [])

  const handleSharePaper = useCallback(async () => {
    if (!paper || isBusyRef.current) return
    setBusy(true)
    try {
      await persistPaper(paper)
      reportShare(await sharePaper(paper.id), `“${paper.title}”`)
    } finally {
      setBusy(false)
    }
  }, [paper, setBusy, persistPaper, reportShare])

  const handleSharePapers = useCallback(async (ids) => {
    if (paper) await persistPaper(paper)
    reportShare(await sharePapers(ids), ids.length === 1 ? 'the paper' : `${ids.length} papers`)
  }, [paper, persistPaper, reportShare])

  const handleShareFolder = useCallback(async (folderPath) => {
    if (paper) await persistPaper(paper)
    reportShare(await shareFolder(folderPath), `the folder “${folderPath.split('/').pop()}”`)
  }, [paper, persistPaper, reportShare])

  const handleExportMarkdown = useCallback(async () => {
    if (!paper || isBusyRef.current) return
    setBusy(true)
    try {
      await persistPaper(paper)
      const result = await exportMarkdown(paper.id)
      if (result.canceled) return
      if (result.ok) showToast('Markdown exported', 'success')
      else if (result.error) showToast(`Export failed: ${result.error}`, 'error')
    } finally {
      setBusy(false)
    }
  }, [paper, setBusy, persistPaper])

  // ─── Settings ────────────────────────────────────
  // ─── One-time **bold** / *italic* → <b> / <i> conversion ───
  // Settings → "Convert old bold & italic". Runs in Python through the normal
  // save path (disk file and collection copy together), after a backup of
  // every paper. The open paper is saved first and reloaded after, so the
  // editor never holds -- or autosaves -- the pre-conversion text.
  const handleConvertEmphasis = useCallback(async () => {
    if (isBusyRef.current) return
    const open = paperRef.current
    if (open) {
      const res = await persistPaper(await reconcileBacklinks(open))
      if (res?.error) { showToast(`Save failed, nothing converted: ${res.error}`, 'error'); return }
    }
    const plan = await convertEmphasisToTags(true)
    if (plan?.error) { showToast(`Could not check your papers: ${plan.error}`, 'error'); return }
    if (!plan.papers) {
      window.alert('Nothing to convert: none of your papers use ** or * for bold or italic any more.')
      return
    }
    const n = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`
    const ok = window.confirm(
      `Convert ${n(plan.bold, 'bold span')} and ${n(plan.italic, 'italic span')} in ${plan.papers} of your ${n(plan.scanned, 'paper')} ` +
      'from ** and * to <b> and <i> tags?\n\n' +
      'A backup of every paper is saved first. Your cards and the editor will look exactly the same; ' +
      'code and maths are left untouched.'
    )
    if (!ok) return
    setBusy(true, 'saving')
    let res
    try { res = await convertEmphasisToTags(false) } finally { setBusy(false) }
    if (res?.error) { showToast(`Conversion failed: ${res.error}`, 'error'); return }
    await refreshPapers()
    if (open) {
      const reloaded = await loadPaper(open.id)
      if (reloaded) {
        setPaper(reloaded)
        markSaved(reloaded)
        linkBaselineRef.current = { id: reloaded.id, content: reloaded.content }
        clearTimeout(historyTimerRef.current)
        history.reset(reloaded.id, reloaded.content)
      }
    }
    const failed = res.failures || []
    window.alert(
      (failed.length
        ? `Converted ${res.papers - failed.length} of ${res.papers} papers. These could not be saved:\n` +
          failed.map((f) => `• ${f.title}: ${f.error}`).join('\n')
        : `Done: converted ${n(res.bold, 'bold span')} and ${n(res.italic, 'italic span')} in ${n(res.papers, 'paper')}.`) +
      `\n\nBackup of every paper before the change:\n${res.backup}`
    )
  }, [persistPaper, reconcileBacklinks, setBusy, refreshPapers, markSaved, history])

  const handleSaveSettings = useCallback(async (newSettings) => {
    const res = await saveSettingsBridge(newSettings)
    if (res?.error) { showToast(`Settings not saved: ${res.error}`, 'error'); return }
    setSettings(newSettings)
    document.documentElement.dataset.theme = newSettings.editor_theme || 'dark'
    document.documentElement.dataset.scheme = newSettings.color_scheme || 'mono'
    if (res?.card_style_error) showToast(`Settings saved, but the card style could not be applied: ${res.card_style_error}`, 'error')
    else if (res?.card_style_applied) showToast('Settings saved — card colors and style applied to all your cards', 'success')
    else showToast('Settings saved', 'success')
  }, [])

  // Sidebar preferences are written straight through rather than via
  // handleSaveSettings, which raises a "Settings saved" toast — nobody wants a
  // toast every time they drag a panel edge.
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const persistSidebarPrefs = useCallback((next) => {
    const merged = { ...settingsRef.current, ...next }
    setSettings(merged)
    Promise.resolve(saveSettingsBridge(merged)).catch(() => {})
  }, [])

  // Remember which tabs are open across restarts. Skipped until the stored
  // list has been restored, so an empty initial state never overwrites it.
  useEffect(() => {
    if (!tabsLoadedRef.current) return
    if (JSON.stringify(settingsRef.current.open_tabs || []) === JSON.stringify(openTabs)) return
    persistSidebarPrefs({ open_tabs: openTabs })
  }, [openTabs, persistSidebarPrefs])

  // The toolbar timer remembers the last time started, across restarts.
  useEffect(() => { timer.setLast(settings?.timer_last) }, [settings?.timer_last])
  useEffect(() => {
    timer.onLastChange((mmss) => persistSidebarPrefs({ timer_last: mmss }))
    return () => timer.onLastChange(null)
  }, [persistSidebarPrefs])

  const toggleSidebar = useCallback(() => {
    const collapsed = !settingsRef.current.sidebar_collapsed
    setSidebarCollapsed(collapsed)
    persistSidebarPrefs({ sidebar_collapsed: collapsed })
  }, [persistSidebarPrefs, setSidebarCollapsed])

  // Mirror of handleSourcePanelResizeStart, dragging the other way. Below
  // SNAP the drag stops narrowing and collapses instead.
  const handleSidebarResizeStart = useCallback((e) => {
    e.preventDefault()
    const startX = e.clientX
    const startWidth = sidebarWidth
    let latest = startWidth
    let collapse = false
    const onMove = (ev) => {
      const raw = startWidth + (ev.clientX - startX)
      collapse = raw < SIDEBAR_SNAP_WIDTH
      if (!collapse) {
        latest = clampSidebarWidth(raw)
        setSidebarWidth(latest)
      }
      document.body.classList.toggle('is-sidebar-snapping', collapse)
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      document.body.classList.remove('is-resizing-sidebar', 'is-sidebar-snapping')
      if (collapse) {
        // Keep the width it had before the drag, not the squeezed-down value
        // it passed through on the way to the threshold — dragging it away
        // should not also resize it, so it comes back the size you left it.
        setSidebarWidth(startWidth)
        setSidebarCollapsed(true)
        persistSidebarPrefs({ sidebar_collapsed: true, sidebar_width: startWidth })
      } else {
        persistSidebarPrefs({ sidebar_width: latest })
      }
    }
    document.body.classList.add('is-resizing-sidebar')
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }, [sidebarWidth, persistSidebarPrefs, setSidebarCollapsed])

  const handleCardCountChange = useCallback((counts) => { setCardCounts(counts) }, [])

  // Each message is a new object, so its timer starts over with it and an
  // earlier message's timer can't close a later one.
  const showToast = (message, type = 'success') => setToast({ message, type })
  const showResult = (message, type = 'success') => setResultToast({ message, type })
  useEffect(() => {
    if (!toast) return undefined
    const t = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(t)
  }, [toast])
  useEffect(() => {
    if (!resultToast) return undefined
    const t = setTimeout(() => setResultToast(null), RESULT_TOAST_MS)
    return () => clearTimeout(t)
  }, [resultToast])

  // Called by gui/bridge.py as each card is written.
  useEffect(() => {
    window.ankiPapersGenerateProgress = (done, total) => setGenProgress((p) => (
      p && { phase: done < total ? 'adding' : 'finishing', done, total }))
    return () => { delete window.ankiPapersGenerateProgress }
  }, [])
  toastRef.current = showToast

  const handleDraftFromEditor = useCallback(() => {
    if (viewModeRef.current === 'source') {
      showToast('Switch to the Editor view to draft cards.', 'error')
      return
    }
    const ctx = blockEditorRef.current?.getDraftContext?.()
    if (!ctx) {
      showToast('Click into a line, or select some lines, to draft cards from.', 'error')
      return
    }
    drafts.startDraft(ctx)
  }, [drafts])

  const handleDeleteFolder = useCallback(async (folderPath) => {
    if (paper) await persistPaper(paper)
    const result = await deleteFolder(folderPath)
    if (result.error) {
      showToast(result.error, 'error')
      return
    }
    setSelectedFolder((prev) => mapSelectedFolderAfterDelete(prev, folderPath))
    setPaper((prev) => {
      if (!prev) return prev
      return { ...prev, folder_path: mapPaperFolderAfterDelete(prev.folder_path || '', folderPath) }
    })
    await refreshFolders()
    await refreshPapers()
    showToast('Folder removed', 'success')
  }, [paper, refreshFolders, refreshPapers, persistPaper])

  const handleRenameFolder = useCallback(async (oldPath, newName) => {
    if (paper) await persistPaper(paper)
    const result = await renameFolder(oldPath, newName)
    if (result.error) {
      showToast(result.error, 'error')
      return
    }
    const newPath = folderPathAfterRename(oldPath, newName)
    setSelectedFolder((prev) => mapSelectedFolderAfterRename(prev, oldPath, newPath))
    setPaper((prev) => {
      if (!prev) return prev
      return { ...prev, folder_path: mapPaperFolderAfterRename(prev.folder_path || '', oldPath, newPath) }
    })
    await refreshFolders()
    await refreshPapers()
    showToast('Folder renamed', 'success')
  }, [paper, refreshFolders, refreshPapers, persistPaper])

  const handleMoveFolder = useCallback(async (folderPath, newParentPath) => {
    if (paper) await persistPaper(paper)
    const result = await moveFolder(folderPath, newParentPath)
    if (result.error) {
      showToast(result.error, 'error')
      return
    }
    const newPath = folderPathAfterMove(folderPath, newParentPath)
    setSelectedFolder((prev) => mapSelectedFolderAfterRename(prev, folderPath, newPath))
    setPaper((prev) => {
      if (!prev) return prev
      return { ...prev, folder_path: mapPaperFolderAfterRename(prev.folder_path || '', folderPath, newPath) }
    })
    await refreshFolders()
    await refreshPapers()
    showToast('Folder moved', 'success')
  }, [paper, refreshFolders, refreshPapers, persistPaper])

  // Generate always saves first, then generates. The busy lock keeps the Save
  // button disabled for the whole operation.
  const runGenerateWithPolicy = useCallback(async (policy) => {
    if (!paperRef.current || isBusyRef.current) return
    setBusy(true, 'generating')
    setResultToast(null)
    setGenProgress({ phase: 'checking', done: 0, total: 0 })
    try {
      await letPaint()
      const paper = paperRef.current
      const saved = await persistPaper(await reconcileBacklinks(paper))
      if (saved && saved.error) {
        showResult(`Save failed, so no cards were added: ${saved.error}`, 'error')
        return
      }
      const result = await generateCards(paper.id, policy, true)
      await refreshPapers()
      if (result.error === 'anki_edit_conflicts') {
        showResult(
          `Cards not added: ${result.conflicts?.length ?? 0} card(s) edited in Anki (Settings: stop on conflict)`,
          'error'
        )
        return
      }
      if (result.error) {
        showResult(`Error: ${result.error}`, 'error')
        return
      }
      const reloaded = await loadPaper(paper.id)
      if (reloaded) {
        handleHistoryCheckpoint()
        history.rebase(reloaded.content)
        setPaper(reloaded)
        markSaved(reloaded)
        linkBaselineRef.current = { id: reloaded.id, content: reloaded.content }
      }
      const parts = [`${result.created} created`]
      if (result.updated) parts.push(`${result.updated} updated`)
      if (result.deleted) parts.push(`${result.deleted} removed`)
      if (result.flags_changed) parts.push(`${result.flags_changed} flagged or unflagged`)
      // "+ " lines that were cards before list cards existed: turned into
      // "- " bullets so they keep their cards (card_manager.migrate_plus_card_lines).
      const kept = result.kept_as_cards || []
      if (kept.length) {
        parts.push(`${kept.length === 1 ? `“${kept[0]}” starts` : `${kept.length} card lines start`} with "- " now instead of "+ ", so ${kept.length === 1 ? 'it stays a card' : 'they stay cards'} ("+ " makes list items)`)
      }
      // Lines (headings or cards) whose <!--flag:...--> came off because every
      // card they flag was unflagged in Anki (core/flags.py).
      const unflagged = result.unflagged_headings || []
      if (unflagged.length) {
        parts.push(`flag removed from ${unflagged.length === 1 ? `“${unflagged[0]}”` : `${unflagged.length} lines`} (cleared in Anki)`)
      }
      // Lines with a uw::-style mark whose shortcut isn't in Settings ->
      // Cards -> Tag Shortcuts: they tagged nothing (core/qbank.py).
      const unknown = result.unknown_tag_lines || []
      if (unknown.length) {
        parts.push(`${unknown.length === 1 ? `“${unknown[0]}” uses a tag shortcut` : `${unknown.length} lines use tag shortcuts`} not in Settings, so ${unknown.length === 1 ? 'it was' : 'they were'} not tagged`)
      }
      showResult(parts.join(', '), unknown.length ? 'error' : 'success')
    } catch (e) {
      showResult(`Adding cards to Anki failed: ${e?.message || e}`, 'error')
    } finally {
      setBusy(false)
      setGenProgress(null)
    }
  }, [refreshPapers, setBusy, persistPaper, reconcileBacklinks, markSaved, history, handleHistoryCheckpoint])

  // ─── Weak spots and the outline ─────────────────
  // Review stats for the open paper's notes, straight from Anki (read-only).
  // Re-read whenever the paper or its card links change (e.g. after Generate).
  const [noteStats, setNoteStats] = useState(null)
  const [weakOnly, setWeakOnly] = useState(false)
  const [visibleLine, setVisibleLine] = useState(0)
  const visibleLineRef = useRef(0)
  visibleLineRef.current = visibleLine
  const weakMarkersOn = settings.weak_spot_markers !== false
  const paperNoteIds = useMemo(
    () => (paper?.card_refs || []).map((r) => r.anki_note_id).filter((n) => n != null),
    [paper?.card_refs],
  )
  // Read whether or not weak-spot markers are on: the same stats carry each
  // card's flag and suspension, which the editor and Outline always show.
  const refreshNoteStats = useCallback(async () => {
    if (!paperNoteIds.length) { setNoteStats(null); return }
    const res = await getNoteStats(paperNoteIds)
    setNoteStats(res?.stats || null)
  }, [paperNoteIds])
  useEffect(() => { refreshNoteStats() }, [refreshNoteStats])
  // Back from Anki's Browser (suspended or unflagged something there): read
  // again, so the gutter rule, ⓢ and counts are current without a Generate.
  useEffect(() => {
    window.addEventListener('focus', refreshNoteStats)
    return () => window.removeEventListener('focus', refreshNoteStats)
  }, [refreshNoteStats])
  // Settings → Suspended Card Opacity, for the editor and the Outline alike.
  useEffect(() => {
    const pct = Math.min(100, Math.max(30, Number(settings.suspended_card_opacity) || 85))
    document.documentElement.style.setProperty('--suspended-opacity', String(pct / 100))
  }, [settings.suspended_card_opacity])
  useEffect(() => { setWeakOnly(false); setVisibleLine(0) }, [paper?.id])

  const weakCount = useMemo(
    () => (weakMarkersOn && noteStats ? weakCardCount(noteStats) : 0),
    [noteStats, weakMarkersOn],
  )
  useEffect(() => { if (weakCount === 0) setWeakOnly(false) }, [weakCount])

  const handleUnsuspendNote = useCallback(async (noteId) => {
    const res = await unsuspendNote(noteId)
    if (res?.error) showToast(`Could not unsuspend: ${res.error}`, 'error')
    else showToast('Card unsuspended', 'success')
    refreshNoteStats()
  }, [refreshNoteStats])

  // The sidebar outline: headings with card counts and weak-spot dots.
  const outline = useMemo(() => {
    if (!paper) return null
    const idx = buildCardRefIndex(paper.card_refs)
    // List items have no card_refs entry of their own (listCards.js).
    const lists = listLines(paper.content.split('\n'), idx, noteStats)
    const statsAt = (i, line) => {
      if (!noteStats) return null
      const L = lists.get(i)
      if (L?.kind === 'item') return L.stats
      const nid = resolveNoteIdFromIndex(i, line, idx)
      return nid != null ? noteStats[String(nid)] || null : null
    }
    const statusOf = (i, line) => (weakMarkersOn ? statsAt(i, line)?.status || null : null)
    const suspendedOf = (i, line) => {
      const st = statsAt(i, line)
      return st ? { cards: st.cards || 0, suspended: st.suspended_cards || 0 } : null
    }
    const showSuspended = settings.show_suspended_cards !== false
    return buildOutline(paper.content, statusOf, suspendedOf)
      .map((it) => ({ ...it, faded: showSuspended && it.allSuspended }))
  }, [paper, noteStats, weakMarkersOn, settings.show_suspended_cards])

  const handleGenerate = useCallback(async () => {
    if (!paperRef.current || isBusyRef.current) return

    // The wheel covers the page while the cards are checked. It steps aside for
    // the review or a question, and runGenerateWithPolicy brings it back.
    const startChecking = async () => {
      setBusy(true, 'generating')
      setResultToast(null)
      setGenProgress({ phase: 'checking', done: 0, total: 0 })
      await letPaint()
    }
    const stopChecking = () => { setBusy(false); setGenProgress(null) }

    const mode = settings.anki_edit_conflict || 'ask'
    // Show what would change first (core/change_review.py), unless there is
    // nothing to show or Settings asks for it only when cards would go.
    const when = settings.review_before_adding || 'always'
    if (when !== 'never') {
      try {
        await startChecking()
        const paper = paperRef.current
        const saved = await persistPaper(paper)
        if (saved?.error) {
          showResult(`Save failed, so no cards were added: ${saved.error}`, 'error')
          return
        }
        const review = await reviewChanges(paper.id)
        if (review.error) {
          showResult(`Could not review the changes, so no cards were added: ${review.error}`, 'error')
          return
        }
        const removes = review.removed.length > 0 || review.updated.some((u) => u.cards_removed)
        const conflicts = review.updated.some((u) => u.conflict)
        const any = removes || review.created.length > 0 || review.updated.length > 0
        if ((when === 'always' ? any : removes) && !(mode === 'abort' && conflicts)) {
          setChangeReview({ paperId: paper.id, policy: mode, review })
          return
        }
      } catch (e) {
        showResult(`Could not review the changes, so no cards were added: ${e?.message || e}`, 'error')
        return
      } finally {
        stopChecking()
      }
    }
    if (mode === 'ask') {
      let hasConflict = false
      try {
        await startChecking()
        const paper = paperRef.current
        await persistPaper(paper)
        const chk = await checkAnkiEditConflicts(paper.id)
        if (chk.error) {
          showResult(`Error: ${chk.error}`, 'error')
          return
        }
        if (chk.conflicts?.length > 0) {
          setGenerateConflict(chk.conflicts)
          hasConflict = true
        }
      } catch (e) {
        showResult(`Adding cards to Anki failed: ${e?.message || e}`, 'error')
        return
      } finally {
        stopChecking() // Must unlock here so the user can click the modal
      }
      
      if (hasConflict) return // Stop execution, wait for modal interaction
      
      await runGenerateWithPolicy('preserve')
      return
    }
    
    // If not 'ask', run policy directly (it has its own lock)
    await runGenerateWithPolicy(mode)
  }, [settings.anki_edit_conflict, settings.review_before_adding, runGenerateWithPolicy, setBusy, persistPaper])

  // ─── Generate a whole folder ─────────────────────
  // Right-click a folder → "Add all cards in folder to Anki". Runs the same
  // per-paper Generate on every paper in the folder and its subfolders, one at
  // a time, after one confirmation and -- with the "Ask" policy -- one combined
  // conflict choice for the whole folder. busy stays 'generating' for the whole
  // run, so autosave is held off and closing the window waits, exactly as it
  // does for a single Generate.
  const [folderGen, setFolderGen] = useState(null)
  const folderGenPapersRef = useRef([])

  const handleGenerateFolder = useCallback((folderPath) => {
    if (isBusyRef.current) return
    const inFolder = (p) => {
      const f = p.folder_path || ''
      return f === folderPath || f.startsWith(folderPath + '/')
    }
    const list = papersRef.current.filter(inFolder).sort((a, b) =>
      (a.folder_path || '').localeCompare(b.folder_path || '') ||
      (a.title || '').localeCompare(b.title || ''))
    folderGenPapersRef.current = list
    if (!list.length) { setFolderGen({ phase: 'empty', folder: folderPath }); return }
    setFolderGen({
      phase: 'confirm', folder: folderPath, papers: list,
      includesSubfolders: list.some((p) => (p.folder_path || '') !== folderPath),
    })
  }, [])

  /** The same, for papers selected in the sidebar. */
  const handleGeneratePapers = useCallback((ids) => {
    if (isBusyRef.current) return
    const list = ids.map((id) => papersRef.current.find((p) => p.id === id)).filter(Boolean)
    folderGenPapersRef.current = list
    if (list.length) setFolderGen({ phase: 'confirm', folder: null, papers: list, includesSubfolders: false })
  }, [])

  const runFolderGenerate = useCallback(async (folder, policy) => {
    const list = folderGenPapersRef.current
    const totals = { created: 0, updated: 0, deleted: 0, flagsChanged: 0, unflagged: 0, keptAsCards: 0, unknownTags: 0 }
    const failures = []
    setBusy(true, 'generating')
    try {
      for (let i = 0; i < list.length; i++) {
        const p = list[i]
        const title = p.title || 'Untitled'
        setFolderGen({ phase: 'running', folder, index: i, total: list.length, title })
        await letPaint()
        try {
          const res = await generateCards(p.id, policy)
          if (res?.error === 'anki_edit_conflicts') {
            failures.push({ id: p.id, title, reason: `stopped: ${res.conflicts?.length ?? 0} card(s) edited in Anki (Settings: abort on conflict)` })
          } else if (res?.error) {
            failures.push({ id: p.id, title, reason: res.error })
          } else {
            totals.created += res?.created || 0
            totals.updated += res?.updated || 0
            totals.deleted += res?.deleted || 0
            totals.flagsChanged += res?.flags_changed || 0
            totals.unflagged += (res?.unflagged_headings || []).length
            totals.unknownTags += (res?.unknown_tag_lines || []).length
            totals.keptAsCards += (res?.kept_as_cards || []).length
          }
        } catch (e) {
          failures.push({ id: p.id, title, reason: e?.message || String(e) })
        }
      }
      await refreshPapers()
      // Generate rewrites a paper on disk (new card links, anchors). If the
      // open paper was in the folder, reload it so the editor -- and its next
      // save -- carry the generated version, not the stale one.
      const open = paperRef.current
      if (open && list.some((p) => p.id === open.id)) {
        const reloaded = await loadPaper(open.id)
        if (reloaded) {
          handleHistoryCheckpoint()
          history.rebase(reloaded.content)
          setPaper(reloaded)
          markSaved(reloaded)
          linkBaselineRef.current = { id: reloaded.id, content: reloaded.content }
        }
      }
    } finally {
      setBusy(false)
    }
    setFolderGen({ phase: 'done', folder, total: list.length, ...totals, failures })
  }, [setBusy, refreshPapers, markSaved, history, handleHistoryCheckpoint])

  const handleConfirmFolderGenerate = useCallback(async () => {
    if (!folderGen || folderGen.phase !== 'confirm') return
    const folder = folderGen.folder
    const list = folderGenPapersRef.current
    document.activeElement?.blur?.()
    // Save the open paper first, so the run uses exactly what is on screen.
    const open = paperRef.current
    if (open) {
      try { await persistPaper(await reconcileBacklinks(open)) } catch { /* its own Generate will report it */ }
    }
    const mode = settingsRef.current.anki_edit_conflict || 'ask'
    if (mode !== 'ask') { await runFolderGenerate(folder, mode); return }

    // "Ask": check every paper first, then offer one combined choice.
    const conflicts = []
    setBusy(true, 'generating')
    try {
      for (let i = 0; i < list.length; i++) {
        setFolderGen({ phase: 'checking', folder, index: i, total: list.length })
        await letPaint()
        try {
          const chk = await checkAnkiEditConflicts(list[i].id)
          for (const c of chk?.conflicts || []) conflicts.push({ ...c, paper_title: list[i].title || 'Untitled' })
        } catch { /* a paper that can't be checked is still generated, and reports its own error */ }
      }
    } finally {
      // Unlocked while the choice is on screen: nothing is running, so
      // closing the window must not be held up by an open dialog.
      setBusy(false)
    }
    if (conflicts.length) { setFolderGen({ phase: 'conflicts', folder, conflicts }); return }
    await runFolderGenerate(folder, 'preserve')
  }, [folderGen, persistPaper, reconcileBacklinks, setBusy, runFolderGenerate])


  // ─── Sources (files and web pages for this paper and its folders) ───
  const [paperSources, setPaperSources] = useState({ paperId: null, list: [] })
  const [sourcesLoading, setSourcesLoading] = useState(false)
  const [activeSourceKeys, setActiveSourceKeys] = useState({}) // paperId -> key
  const [sourceJump, setSourceJump] = useState(null) // { key, page, url, quote, nonce }
  const [legacySource, setLegacySource] = useState(null)
  const sourcesPanelRef = useRef(null)

  const refreshSources = useCallback(async (paperId = paperRef.current?.id) => {
    if (!paperId) return
    setSourcesLoading(true)
    const r = await srcForPaper(paperId)
    setSourcesLoading(false)
    if (paperRef.current?.id !== paperId) return
    setPaperSources({ paperId, list: r?.sources || [] })
  }, [])
  useEffect(() => { setLegacySource(null); refreshSources(paper?.id) }, [paper?.id, paper?.folder_path, paper?.title, refreshSources])

  const sourcesList = useMemo(() => {
    const list = paper && paperSources.paperId === paper.id ? paperSources.list : []
    return legacySource ? [...list, legacySource] : list
  }, [paper, paperSources, legacySource])
  const chapterEntry = useMemo(() => sourcesList.find((s) => s.chapter) || null, [sourcesList])
  // The chapter bar: everywhere when Settings → Chapter bar is on; otherwise
  // only on papers where the toolbar's ⋯ menu turned it on.
  const chapterBarGlobal = settings?.show_chapter_bar === true
  const showChapterBar = !!chapterEntry && (chapterBarGlobal || paper?.show_chapter_bar === true)
  const toggleChapterBar = useCallback(async () => {
    const p = paperRef.current
    if (!p) return
    const next = { ...p, show_chapter_bar: !p.show_chapter_bar }
    setPaper(next)
    setPapers((list) => list.map((x) => (x.id === next.id ? { ...x, show_chapter_bar: next.show_chapter_bar } : x)))
    const r = await persistPaper(next)
    if (r?.error) showToast(r.error, 'error')
  }, [persistPaper])

  // ─── Question-tag prefix (sidebar right-click on a paper or folder) ───
  // Right-click a paper or folder -> "Tag shortcuts…": its own tags for the
  // Tag Shortcuts (TagShortcutsDialog, core/qbank.py).
  const [tagOverridesTarget, setTagOverridesTarget] = useState(null)

  const activeSourceKey = paper ? activeSourceKeys[paper.id] : null
  const selectSource = useCallback((key) => {
    const pid = paperRef.current?.id
    if (pid) setActiveSourceKeys((m) => ({ ...m, [pid]: key }))
  }, [])

  const handleAttachFile = useCallback(async () => {
    const p = paperRef.current
    if (!p) return
    const r = await srcAttachPaperFile(p.id)
    if (r?.error) { showToast(r.error, 'error'); return }
    if (r?.canceled) return
    await refreshSources(p.id)
    selectSource(`paper::${r.source.id}`)
    setShowSourcePanel(true)
  }, [refreshSources, selectSource, setShowSourcePanel])

  const handleAttachWeb = useCallback(async (url) => {
    const p = paperRef.current
    if (!p) return { error: 'No paper open' }
    const r = await srcAttachPaperWeb(p.id, url)
    if (r?.error) return r
    await refreshSources(p.id)
    if (r?.source) selectSource(`paper::${r.source.id}`)
    return r
  }, [refreshSources, selectSource])

  const handleDetachSource = useCallback(async (entry) => {
    const p = paperRef.current
    if (!p) return
    await srcDetachPaper(p.id, entry.source.id)
    await refreshSources(p.id)
  }, [refreshSources])

  const handleCreateChapterPaper = useCallback(async (entry, chapter) => {
    const r = await srcCreateChapterPaper(entry.folder, entry.source.id, chapter.key)
    if (!r || r.error) { showToast(r?.error || 'Couldn’t create the paper', 'error'); return }
    await refreshPapers()
    await handleSelectPaper(r.id)
  }, [refreshPapers, handleSelectPaper])

  const handleChapterStep = useCallback(async (entry, chapter) => {
    if (chapter.paper_id) await handleSelectPaper(chapter.paper_id)
    else await handleCreateChapterPaper(entry, chapter)
  }, [handleSelectPaper, handleCreateChapterPaper])

  // Folder sources: books, web sources and files attached to a folder.
  const [folderSources, setFolderSources] = useState({ folders: {}, waiting: {} })
  const [folderDialog, setFolderDialog] = useState(null) // { mode, folder }
  const refreshFolderSources = useCallback(async () => {
    const r = await srcFoldersSummary()
    if (r?.folders) setFolderSources({ folders: r.folders, waiting: r.waiting || {} })
  }, [])
  useEffect(() => { refreshFolderSources() }, [refreshFolderSources, folders, papers])

  const handleFolderSource = useCallback(async (mode, folder, src) => {
    if (mode === 'remove') {
      const name = folder.split('/').pop()
      if (!window.confirm(`Remove “${src.title}” from ${name}?\n\nYour papers and their cards aren’t changed; they just stop showing this source.`)) return
      const r = await srcFolderDetach(folder, src.id)
      if (r?.error) { showToast(r.error, 'error'); return }
      await refreshFolderSources()
      await refreshSources()
      showToast(`Removed “${src.title}”`, 'success')
      return
    }
    if (mode === 'file') {
      const r = await srcFolderAttachFile(folder)
      if (r?.error) { showToast(r.error, 'error'); return }
      if (r?.canceled) return
      await refreshFolderSources()
      await refreshSources()
      showToast(`Attached to ${folder.split('/').pop()}`, 'success')
      return
    }
    setFolderDialog({ mode, folder })
  }, [refreshFolderSources, refreshSources])

  const handleFolderDialogDone = useCallback(async (result) => {
    const mode = folderDialog?.mode
    if (mode !== 'manage') setFolderDialog(null)
    await refreshFolders()
    await refreshPapers()
    await refreshFolderSources()
    await refreshSources()
    if (result?.source) {
      const made = result.created ? ` · ${result.created} new ${result.created === 1 ? 'paper' : 'papers'}` : ''
      showToast(`Attached “${result.source.title}”${made}`, 'success')
    }
  }, [folderDialog, refreshFolders, refreshPapers, refreshFolderSources, refreshSources])

  const handleCreateWaitingChapter = useCallback(async (folder, w) => {
    const r = await srcCreateChapterPaper(folder, w.source_id, w.key)
    if (!r || r.error) { showToast(r?.error || 'Couldn’t create the paper', 'error'); return }
    await refreshPapers()
    await refreshFolderSources()
    await handleSelectPaper(r.id)
  }, [refreshPapers, refreshFolderSources, handleSelectPaper])

  // Text selected in the Sources panel: Add to notes / Draft cards / Ask.
  const [askSeed, setAskSeed] = useState(null)
  const handleSourceAction = useCallback(async (kind, info) => {
    const p = paperRef.current
    if (!p) return
    const entry = info.sourceEntry
    const flat = (info.text || '').replace(/\r\n/g, '\n').replace(/\s*\n+\s*/g, ' ').replace(/ +/g, ' ').trim()
    const kindOf = entry.source.kind
    const pageLabel = kindOf === 'pptx' && info.page ? `slide ${info.page}`
      : (kindOf === 'pdf' || kindOf === 'legacy-pdf') && info.printedPage ? `p. ${info.printedPage}` : null
    const srcMeta = {
      source_id: entry.source.id, kind: kindOf, page: info.page || null, pageLabel,
      url: info.url || null, quote: flat.slice(0, 400), title: entry.source.title,
    }
    if (kind === 'ask') {
      setAskSeed({ quote: flat, label: info.label, nonce: Date.now() })
      setShowAskPanel(true)
      return
    }
    if (viewModeRef.current === 'source') {
      showToast('Switch to the Editor view first.', 'error')
      return
    }
    const anchor = blockEditorRef.current?.getDraftAnchor?.(visibleLineRef.current)
    if (!anchor) return
    if (kind === 'draft') {
      drafts.startDraft({
        text: flat, headingPath: anchor.headingPath, existing: [], anchorId: anchor.anchorId,
        label: pageLabel ? `${entry.source.title}, ${pageLabel}` : info.label,
        source: srcMeta,
      })
      return
    }
    const ids = blockEditorRef.current?.insertLinesAfter?.(anchor.anchorId, [flat]) || []
    if (ids[0]) {
      await saveSourceLink(p.id, ids[0], {
        source_type: 'attached', source_uri: entry.source.id,
        locator: { page: info.page || null, url: info.url || null }, captured_text: flat,
      })
    }
    showToast('Added to your notes', 'success')
  }, [drafts, setShowAskPanel])

  // Ask panel: put an answer into the paper, or draft cards from it.
  const answerAnchor = useCallback((lineIndex) => {
    const ed = blockEditorRef.current
    if (!ed || viewModeRef.current === 'source') { showToast('Switch to the Editor view first.', 'error'); return null }
    return (lineIndex != null && ed.getAnchorForLine?.(lineIndex)) || ed.getDraftAnchor?.(visibleLineRef.current) || null
  }, [])
  const handleInsertSupplement = useCallback((text, lineIndex) => {
    const anchor = answerAnchor(lineIndex)
    if (!anchor || !text) return
    blockEditorRef.current.insertLinesAfter(anchor.anchorId, [`&& ${text.replace(/\s*\n+\s*/g, ' ')}`])
    showToast('Added as an && supplement', 'success')
  }, [answerAnchor])
  // Next topic in the Feynman panel: the session's date and score go onto
  // the heading line as hidden marks (feynman.js), replacing the last ones.
  // The heading is checked by its text before writing: if lines moved and the
  // line number now holds another heading, the nearest heading with the
  // session's text gets the marks; if there's none, nothing is written.
  const handleFeynmanSave = useCallback((lineIndex, score, headingText) => {
    const p = paperRef.current
    if (!p) return
    const content = p.content || ''
    const lines = content.split('\n')
    let at = lineIndex
    if (headingText != null) {
      const heads = buildOutline(content).filter((h) => h.text === headingText)
      if (!heads.some((h) => h.index === lineIndex)) {
        heads.sort((a, b) => Math.abs(a.index - lineIndex) - Math.abs(b.index - lineIndex))
        if (!heads.length) return
        at = heads[0].index
      }
    }
    if (!/^\s*#{1,6}\s/.test(lines[at] || '')) return
    lines[at] = setFeynmanMarks(lines[at], feynmanDateStamp(), score)
    handleContentChange(lines.join('\n'))
  }, [handleContentChange])
  const handleDraftFromAnswer = useCallback((text, lineIndex) => {
    const anchor = answerAnchor(lineIndex)
    if (!anchor || !text) return
    drafts.startDraft({ text, headingPath: anchor.headingPath, existing: [], anchorId: anchor.anchorId, label: 'the answer' })
  }, [answerAnchor, drafts])
  const handleOpenSourceAt = useCallback((entry, page) => {
    const key = sourceKey(entry)
    selectSource(key)
    setSourceJump({ key, page: page || null, url: null, quote: null, nonce: Date.now() })
    setShowSourcePanel(true)
  }, [selectSource, setShowSourcePanel])

  const handleGoToSource = useCallback(async ({ lineIndex }) => {
    const p = paperRef.current
    if (!p) return
    const line = (p.content || '').split('\n')[lineIndex] || ''
    const blockId = getApBlockId(line)
    const link = blockId ? await loadSourceLink(p.id, blockId) : null
    if (!link || link.error) {
      showToast('This line wasn’t added from a source.', 'error')
      return
    }
    const quote = (link.captured_text || '').trim() || null
    if (link.source_type === 'attached') {
      const entry = sourcesList.find((s) => s.source.id === link.source_uri)
      if (!entry) { showToast('That source isn’t attached to this paper any more.', 'error'); return }
      const key = sourceKey(entry)
      selectSource(key)
      setSourceJump({ key, page: link.locator?.page || null, url: link.locator?.url || null, quote, nonce: Date.now() })
      setShowSourcePanel(true)
      return
    }
    if (link.source_type === 'pdf' && link.source_uri) {
      // Lines added from the old one-off PDF panel: open that file again.
      const entry = { scope: 'legacy', folder: '', legacyPath: link.source_uri,
        source: { id: 'legacy', kind: 'legacy-pdf', title: link.source_uri.split('/').pop(), available: true } }
      setLegacySource(entry)
      selectSource(sourceKey(entry))
      setSourceJump({ key: sourceKey(entry), page: link.locator?.page || 1, quote, nonce: Date.now() })
      setShowSourcePanel(true)
      return
    }
    if (link.source_uri) await openUrl(link.source_uri)
  }, [sourcesList, selectSource, setShowSourcePanel])

  const handleSourcePanelResizeStart = useCallback((e) => {
    e.preventDefault()
    const startX = e.clientX
    const startWidth = sourcePanelWidth
    const onMove = (ev) => {
      setSourcePanelWidth(clampSourcePanelWidth(startWidth - (ev.clientX - startX)))
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      document.body.classList.remove('is-resizing-sources')
    }
    // The class stops the PDF / web frames taking the pointer mid-drag: a
    // frame keeps its mouse events to itself, so narrowing the panel stalled
    // as soon as the cursor crossed onto the page.
    document.body.classList.add('is-resizing-sources')
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }, [sourcePanelWidth])

  // Shrinking the window pulls the panel back to half of it.
  useEffect(() => {
    const onResize = () => setSourcePanelWidth((w) => clampSourcePanelWidth(w))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // ─── Find and replace ────────────────────────────
  // null when closed, else whether the replace row shows.
  const [findOpen, setFindOpen] = useState(null)
  const findBarRef = useRef(null)
  const [findStart, setFindStart] = useState({ line: 0, column: 0 })
  const editorAreaRef = useRef(null)
  const jumpToHeading = useCallback((lineIndex) => {
    const id = paperRef.current?.id
    if (!id) return
    setVisibleLine(lineIndex) // short papers may not scroll, so mark it now
    handleGoToLine(id, lineIndex, { align: 'start' })
  }, [handleGoToLine])
  const getEditor = useCallback(() => (viewModeRef.current === 'source' ? editorRef.current : blockEditorRef.current), [])
  const openFind = useCallback((replace) => {
    if (!paperRef.current) return
    // Text selected on the page is what to look for -- not in a side panel's
    // box, nor in the bar's own when it is already open.
    const el = document.activeElement
    const elsewhere = /^(INPUT|TEXTAREA)$/.test(el?.tagName || '') && !editorAreaRef.current?.contains(el)
    const text = elsewhere ? '' : getEditor()?.getSelectedText?.() || String(window.getSelection() || '')
    const selected = /\n/.test(text.trim()) ? '' : text.trim()
    // Search from the cursor, else from the top of what is on screen.
    const caret = getEditor()?.getCaret?.() || { line: visibleLineRef.current || 0, column: 0 }
    flushSync(() => { setFindStart(caret); setFindOpen((open) => replace || !!open) })
    findBarRef.current?.open(selected, replace)
  }, [getEditor])
  const showWholePaper = useCallback(() => setWeakOnly(false), [])
  const closeFind = useCallback(() => setFindOpen(null), [])
  const handleFindEdit = useCallback((text, before, after) => {
    handleHistoryCheckpoint()
    handleContentChange(text)
    handleHistoryCheckpoint(text, { before, after })
  }, [handleHistoryCheckpoint, handleContentChange])

  // ─── Outline actions (sectionMoves.js) ───────────
  // Each is one undo step. Returns the heading's new line, or null.
  const handleOutlineAction = useCallback((action, index, value) => {
    if (!paperRef.current) return null
    if (isBusyRef.current) { showToast('Wait for saving to finish', 'error'); return null }
    const lines = paperRef.current.content.split('\n')
    let res
    if (action === 'rename') {
      const line = renameHeading(lines[index], value)
      if (line !== lines[index]) res = { lines: lines.map((l, i) => (i === index ? line : l)), index }
    } else if (action === 'delete') res = deleteSection(lines, index)
    else if (action === 'drop') res = dropSection(lines, index, value.target, value.where)
    else res = moveSection(lines, index, action)
    if (res?.error) { showToast('A heading in this section would go below H6', 'error'); return null }
    if (!res) return null

    showWholePaper()
    const line = res.index ?? Math.min(index, res.lines.length - 1)
    handleFindEdit(res.lines.join('\n'), { line: index, column: 0 }, { line, column: 0 })
    if (action === 'delete') {
      showToast(`Deleted “${headingWords(lines[index])}” (${res.count} line${res.count === 1 ? '' : 's'}). Ctrl+Z brings it back.`, 'success')
      return null
    }
    if (res.buried) showToast(`${res.buried} heading${res.buried === 1 ? ' is' : 's are'} now below H3, so the Outline and cards don’t show ${res.buried === 1 ? 'it' : 'them'}`, 'success')
    setTimeout(() => getEditor()?.showLine?.(line), 30)
    return line
  }, [handleFindEdit, showWholePaper, getEditor])
  const outlineActions = useMemo(() => ({
    onAction: handleOutlineAction,
    movesFor: (index) => sectionMoves((paperRef.current?.content || '').split('\n'), index),
    wordsOf: (index) => headingWords((paperRef.current?.content || '').split('\n')[index] ?? ''),
  }), [handleOutlineAction])

  // ─── Focus mode ──────────────────────────────────
  // Only the page. The rest is hidden, not closed, so leaving brings the
  // sidebar, the panels and a running recording or answer back as they were.
  const [focusMode, setFocusMode] = useSmoothState(false)
  const focusModeRef = useRef(false)
  const focusAnchorRef = useRef(null)
  const pageLines = () => {
    const area = editorAreaRef.current
    const box = area?.querySelector('.block-editor, textarea.source-editor')
    return { box, lines: [...(area?.querySelectorAll('[data-line]:not(.block-row-hidden)') || [])] }
  }
  const changeFocus = useCallback((on) => {
    if (on === focusModeRef.current || (on && !paperRef.current)) return
    // The text wraps differently, so hold a line where it is: the one being
    // written, if it is on screen, else the one at the top.
    const { box, lines } = pageLines()
    const view = box?.getBoundingClientRect()
    const seen = box?.scrollTop > 0 ? lines.filter((el) => {
      const r = el.getBoundingClientRect()
      return r.bottom > view.top && r.top < view.bottom
    }) : []
    const line = seen.find((el) => el.contains(document.activeElement)) || seen[0]
    focusAnchorRef.current = line ? { n: line.dataset.line, y: line.getBoundingClientRect().top - view.top } : null
    // The browser would hold one too, on top of this.
    if (box) box.style.overflowAnchor = 'none'
    focusModeRef.current = on
    setFocusMode(on)
  }, [setFocusMode])
  useLayoutEffect(() => {
    const anchor = focusAnchorRef.current
    focusAnchorRef.current = null
    const { box, lines } = pageLines()
    const line = anchor && lines.find((el) => el.dataset.line === anchor.n)
    if (line) box.scrollTop += line.getBoundingClientRect().top - box.getBoundingClientRect().top - anchor.y
    const done = setTimeout(() => { if (box) box.style.overflowAnchor = '' }, 200)
    return () => clearTimeout(done)
  }, [focusMode])
  // Opening a panel, or going home, leaves it.
  useEffect(() => { changeFocus(false) }, [showLinksPanel, showCardPreview, showAskPanel, showSourcePanel, showFeynman, askSeed, sourceJump, changeFocus])
  useEffect(() => { if (!paper) changeFocus(false) }, [paper, changeFocus])
  /** Show or hide a panel; one that focus mode was hiding is shown. */
  const togglePanel = useCallback((setShown) => {
    const hidden = focusModeRef.current
    changeFocus(false)
    setShown((v) => hidden || !v)
  }, [changeFocus])
  const toggleSidebarOrFocus = useCallback(() => {
    if (!focusModeRef.current) { toggleSidebar(); return }
    changeFocus(false)
    if (sidebarCollapsed) toggleSidebar()
  }, [changeFocus, toggleSidebar, sidebarCollapsed])
  // Esc leaves it, unless there is something else for Esc to close.
  useEffect(() => {
    if (!focusMode) return
    let free = false
    const before = (e) => {
      if (e.key === 'Escape') free = !e.isComposing && !document.querySelector('.modal-overlay, .link-picker-backdrop, .graph-backdrop, .context-backdrop, .block-context-menu, .slash-menu, .block-row-selected')
    }
    const after = (e) => {
      if (e.key !== 'Escape' || !free || e.defaultPrevented) return
      e.preventDefault()
      changeFocus(false)
    }
    window.addEventListener('keydown', before, true)
    window.addEventListener('keydown', after)
    return () => { window.removeEventListener('keydown', before, true); window.removeEventListener('keydown', after) }
  }, [focusMode, changeFocus])

  // ─── Card preview ────────────────────────────────
  // It follows the line being written, and stays on it when the page loses
  // the keyboard. Before any line is clicked, it shows the one at the top.
  const [caretLine, setCaretLine] = useState(null)
  useEffect(() => { setCaretLine(null) }, [paper?.id])
  useEffect(() => {
    if (!showCardPreview) return
    let raf = 0
    const read = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        if (!editorAreaRef.current?.contains(document.activeElement)) return
        const caret = getEditor()?.getCaret?.()
        if (caret) setCaretLine(caret.line)
      })
    }
    read()
    const events = ['selectionchange', 'keyup', 'mouseup', 'focusin']
    events.forEach((name) => document.addEventListener(name, read))
    return () => {
      cancelAnimationFrame(raf)
      events.forEach((name) => document.removeEventListener(name, read))
    }
  }, [showCardPreview, getEditor])

  // ─── Command palette ─────────────────────────────
  const [showPalette, setShowPalette] = useState(false)
  const closePalette = useCallback(() => setShowPalette(false), [])

  // ─── Keyboard Shortcuts ──────────────────────────
  useEffect(() => {
    const handle = (e) => {
      // Ctrl+K (or Cmd+K): the command palette, unless a dialog is open.
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('.modal-overlay, .link-picker-backdrop, .graph-backdrop, .sidebar-search-backdrop')) setShowPalette(true)
        return
      }
      // The lock completely ignores global keystrokes while busy
       if ((isBusyRef.current || Date.now() < keyboardLockUntilRef.current) && e.ctrlKey && (e.key === 's' || e.key === 'g')) {
        e.preventDefault()
        return
      }

      // Subscript / superscript: Control+5 and Control+6 -- the Control key on
      // every platform, macOS included, like the rest of the app's shortcuts.
      // (Shift+Cmd+- / Shift+Cmd+= were tried first and never reached the page
      // inside Anki on macOS.) Matched on e.key like the shortcuts that do
      // work, with e.code as a fallback for layouts where the digit row needs
      // Shift.
      if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        const sub = e.key === '5' || e.code === 'Digit5'
        const sup = e.key === '6' || e.code === 'Digit6'
        if (sub || sup) {
          e.preventDefault()
          handleFormat(sub ? 'subscript' : 'superscript')
          return
        }
      }

      // Find: Ctrl+F (or Cmd+F), Ctrl+H with replace, F3 for the next match.
      if (paperRef.current && !e.altKey && !document.querySelector('.modal-overlay')) {
        const key = e.key.toLowerCase()
        const find = (e.ctrlKey || e.metaKey) && !e.shiftKey && key === 'f'
        const replace = e.ctrlKey && !e.metaKey && !e.shiftKey && key === 'h'
        if (find || replace) { e.preventDefault(); openFind(replace); return }
        if (e.key === 'F3') {
          e.preventDefault()
          if (findBarRef.current) findBarRef.current.go(e.shiftKey ? -1 : 1)
          else openFind(false)
          return
        }
      }

      // Cloze, with the keys Anki's own editor uses: Ctrl+Shift+C for the next
      // number, with Alt for the same one again. Alt changes e.key on some
      // keyboards, so then the physical key counts.
      if ((e.ctrlKey || e.metaKey) && e.shiftKey
          && (/^[a-z]$/i.test(e.key) ? e.key.toLowerCase() === 'c' : e.code === 'KeyC')
          && editorAreaRef.current?.contains(document.activeElement) && !document.querySelector('.modal-overlay')) {
        e.preventDefault()
        handleFormat(e.altKey ? 'sameCloze' : 'multiCloze')
        return
      }

      if (e.key === 'F2' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !e.defaultPrevented
          && paperRef.current && !document.querySelector('.modal-overlay')) {
        e.preventDefault()
        askRename()
        return
      }

      if (e.ctrlKey && e.key === 's') { e.preventDefault(); handleSave() }
      else if (e.ctrlKey && e.key === 'g') { e.preventDefault(); handleGenerate() }
      else if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f' && !document.querySelector('.modal-overlay')) { e.preventDefault(); changeFocus(!focusModeRef.current) }
      else if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && paperRef.current && !document.querySelector('.modal-overlay')) { e.preventDefault(); togglePanel(setShowCardPreview) }
      else if (e.ctrlKey && e.shiftKey && (e.key === 'E' || e.key === 'e')) { e.preventDefault(); setViewMode(v => v === 'blocks' ? 'source' : 'blocks') }
      else if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd') && aiOnRef.current) { e.preventDefault(); handleDraftFromEditor() }
      else if (e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a') && aiOnRef.current) { e.preventDefault(); togglePanel(setShowAskPanel) }
      else if (e.ctrlKey && e.key === 'b') { e.preventDefault(); handleFormat('bold') }
      else if (e.ctrlKey && e.key === 'i') { e.preventDefault(); handleFormat('italic') }
      // Underline: <u>, toggled like subscript. Control on macOS too, like Ctrl+B / Ctrl+I.
      else if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && (e.key === 'u' || e.code === 'KeyU')) { e.preventDefault(); handleFormat('underline') }
      else if (e.ctrlKey && e.key === ',') { e.preventDefault(); setShowSettings(true) }
      else if (e.ctrlKey && !e.shiftKey && e.key === 'z') { e.preventDefault(); handleUndo() }
      else if (e.ctrlKey && e.shiftKey && e.key === 'Z') { e.preventDefault(); handleRedo() }
      else if (e.ctrlKey && e.key === 'y') { e.preventDefault(); handleRedo() }
      else if (e.ctrlKey && e.key === '\\') { e.preventDefault(); toggleSidebarOrFocus() }
      else if (e.ctrlKey && e.key === 'Tab') { e.preventDefault(); cycleTab(e.shiftKey ? -1 : 1) }
      else if (e.ctrlKey && e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); goHistory(-1) }
      else if (e.ctrlKey && e.altKey && e.key === 'ArrowRight') { e.preventDefault(); goHistory(1) }
    }
    // Mouse back / forward buttons, as in a browser.
    const onMouse = (e) => {
      if (e.button === 3) { e.preventDefault(); goHistory(-1) }
      else if (e.button === 4) { e.preventDefault(); goHistory(1) }
    }
    window.addEventListener('keydown', handle)
    window.addEventListener('mouseup', onMouse)
    return () => {
      window.removeEventListener('keydown', handle)
      window.removeEventListener('mouseup', onMouse)
    }
  }, [handleSave, handleGenerate, handleFormat, handleUndo, handleRedo, toggleSidebarOrFocus, changeFocus, togglePanel, cycleTab, goHistory, handleDraftFromEditor, openFind, setShowAskPanel, setShowCardPreview, askRename])

  // ─── External API ───────────────────────────────
  useEffect(() => {
    window.jumpToBlock = async (source) => {
      const [paperId, lineIndex] = source.split(':')
      if (paperId && lineIndex !== undefined) {
        await handleSelectPaper(paperId)
        setTimeout(() => {
          if (blockEditorRef.current) {
            blockEditorRef.current.focusBlock(parseInt(lineIndex))
          }
        }, 300)
      }
    }
    
    // Opened the paper a [[title]] link named. Retired: [[...]] is a card tag, not a link to a paper (2026-10-24).
    // window.openZettel = async (title) => {
    //   if (!title) return
    //   const targetQuery = title.trim().toLowerCase().replace(/\s+/g, ' ')
    //   const p = papers.find(pp => {
    //     const t = (pp.title || '').trim().toLowerCase().replace(/\s+/g, ' ')
    //     return t === targetQuery
    //   })
    //   if (p) {
    //      await handleSelectPaper(p.id)
    //   } else {
    //      showToast(`Paper not found: ${title}`, 'error')
    //   }
    // }

    return () => { 
       delete window.jumpToBlock
       // delete window.openZettel  // retired with the [[...]] paper links
    }
  }, [handleSelectPaper, papers])

  // ─── Render ──────────────────────────────────────
  const aiOn = settings?.ai_enabled !== false
  aiOnRef.current = aiOn
  // Settings → AI → Feynman panel puts the F in the toolbar (off by default).
  const feynmanOn = aiOn && settings?.feynman_enabled === true
  const feynmanOpen = feynmanOn && showFeynman

  // What the command palette offers right now. `words` are other names for an
  // action; `deep` ones show only once something is typed.
  const paletteCommands = () => {
    const show = (on) => (on && !focusMode ? 'Hide' : 'Show')
    const inEditor = viewMode !== 'source'
    const forPaper = !paper ? [] : [
      { id: 'generate', label: 'Add cards to Anki', words: 'generate sync create flashcards', keys: 'Ctrl+G', run: handleGenerate },
      { id: 'save', label: 'Save this paper', words: 'write', keys: 'Ctrl+S', run: handleSave },
      { id: 'find', label: 'Find in this paper', words: 'search', keys: 'Ctrl+F', run: () => openFind(false) },
      { id: 'replace', label: 'Find and replace', words: 'substitute change', keys: 'Ctrl+H', run: () => openFind(true) },
      { id: 'view', label: inEditor ? 'Switch to Source view' : 'Switch to Editor view', words: 'markdown raw toggle mode', keys: 'Ctrl+Shift+E', run: () => setViewMode(inEditor ? 'source' : 'blocks') },
      { id: 'focus', label: focusMode ? 'Leave focus mode' : 'Focus mode', words: 'zen distraction free writing full page hide', keys: 'Ctrl+Shift+F', run: () => changeFocus(!focusMode) },
      inEditor && { id: 'unfold', label: 'Unfold every section', words: 'expand open all', keys: 'Ctrl+Shift+↓', run: () => blockEditorRef.current?.unfoldAll() },
      inEditor && { id: 'fold', label: 'Fold every section', words: 'collapse close all', keys: 'Ctrl+Shift+↑', run: () => blockEditorRef.current?.foldAll() },
      aiOn && inEditor && { id: 'draft', label: 'Draft cards from this line', words: 'ai write generate selected', keys: 'Ctrl+Shift+D', run: handleDraftFromEditor },
      aiOn && { id: 'ask', label: `${show(showAskPanel)} Ask`, words: 'ai chat question panel', keys: 'Ctrl+Shift+A', run: () => togglePanel(setShowAskPanel) },
      feynmanOn && { id: 'feynman', label: `${show(feynmanOpen)} Feynman panel`, words: 'ai explain out loud', run: () => togglePanel(setShowFeynman) },
      { id: 'sources', label: `${show(showSourcePanel)} sources`, words: 'pdf attach file web panel book', run: () => togglePanel(setShowSourcePanel) },
      { id: 'preview', label: `${show(showCardPreview)} card preview`, words: 'question answer look anki see', keys: 'Ctrl+Shift+K', run: () => togglePanel(setShowCardPreview) },
      { id: 'links', label: `${show(showLinksPanel)} links`, words: 'backlinks panel', run: () => togglePanel(setShowLinksPanel) },
      weakMarkersOn && weakCount > 0 && { id: 'weak', label: weakOnly ? 'Show the whole paper' : 'Show weak spots only', words: 'lapses leeches filter', run: () => setWeakOnly((v) => !v) },
      { id: 'pdf', label: 'Export as PDF', words: 'print', run: handleExportPdf },
      { id: 'markdown', label: 'Export as Markdown', words: 'md text', run: handleExportMarkdown },
      { id: 'share', label: 'Share this paper', words: 'zip send pictures', run: handleSharePaper },
      { id: 'rename', label: 'Rename this paper', words: 'name title change edit', keys: 'F2', run: () => askRename() },
      { id: 'use-template', label: 'Select a template', words: 'insert layout outline gallery', run: openTemplates },
      { id: 'template', label: 'Save this paper as a template', words: 'outline reuse', run: () => askSaveTemplate() },
      { id: 'close', label: 'Close this tab', words: 'paper', run: () => handleCloseTab(paper.id) },
      { id: 'undo', label: 'Undo', keys: 'Ctrl+Z', deep: true, run: handleUndo },
      { id: 'redo', label: 'Redo', keys: 'Ctrl+Y', deep: true, run: handleRedo },
      ...decks.filter((d) => d !== paper.deck_name).map((d) => ({ id: `deck:${d}`, label: `Use deck: ${d}`, words: 'change set', deep: true, run: () => handleDeckChange(d) })),
    ]
    return [
      ...forPaper,
      { id: 'new', label: 'New paper', words: 'create add', run: () => askNewPaper(paper?.folder_path) },
      { id: 'import', label: 'Import Markdown or a shared paper', words: 'open file zip', run: handleImportMarkdown },
      { id: 'graph', label: 'Open the link graph', words: 'map network', run: () => setShowGraph(true) },
      { id: 'browser', label: `${showWebBrowser ? 'Hide' : 'Show'} web browser`, words: 'internet', run: toggleWebBrowser },
      { id: 'sidebar', label: `${show(!sidebarCollapsed)} sidebar`, words: 'papers outline', keys: 'Ctrl+\\', run: toggleSidebarOrFocus },
      paper && { id: 'home', label: 'Go to the home page', words: 'welcome start heatmap', run: handleGoHome },
      navState.canBack && { id: 'back', label: 'Back', words: 'previous paper', keys: 'Ctrl+Alt+←', deep: true, run: () => goHistory(-1) },
      navState.canForward && { id: 'forward', label: 'Forward', words: 'next paper', keys: 'Ctrl+Alt+→', deep: true, run: () => goHistory(1) },
      { id: 'settings', label: 'Settings', words: 'preferences options theme color', keys: 'Ctrl+,', run: () => setShowSettings(true) },
      { id: 'guide', label: 'Guide', words: 'help shortcuts syntax manual', run: () => setShowGuide(true) },
    ].filter(Boolean)
  }
  const draftGroup = paper ? drafts.groupFor(paper.id) : null
  const saved = savedRef.current
  const paperDirty = !!paper && saved.id === paper.id &&
    (paper.content !== saved.content || paper.title !== saved.title)

  return (
    <div className={`app${focusMode ? ' focus-mode' : ''}`}>
      <div className="focus-hides">
      <Sidebar
        papers={papers} folders={folders} activePaperId={activePaperId}
        onSelectPaper={handleSelectPaper} onNewPaper={askNewPaper} onRenamePaper={askRename} onSaveTemplate={askSaveTemplate}
        onGoToLine={(id, line) => handleGoToLine(id, line, { expandAll: true })}
        onDeletePapers={handleDeletePapers} onCreateFolder={handleCreateFolder}
        onMovePapers={handleMovePapers} onSharePapers={handleSharePapers} onGeneratePapers={handleGeneratePapers}
        onSelectFolder={setSelectedFolder} selectedFolder={selectedFolder}
        onGoHome={handleGoHome}
        onOpenSettings={() => setShowSettings(true)}
        onOpenGuide={() => setShowGuide(true)}
        onDeleteFolder={handleDeleteFolder}
        onRenameFolder={handleRenameFolder}
        onGenerateFolder={handleGenerateFolder}
        onShareFolder={handleShareFolder}
        onQbankPrefix={setTagOverridesTarget}
        onMoveFolder={handleMoveFolder}
        collapsed={sidebarCollapsed}
        width={sidebarWidth}
        onToggleCollapse={toggleSidebar}
        outline={outline}
        outlineTitle={paper?.title || ''}
        outlineCurrentLine={visibleLine}
        currentPaper={paper}
        folderSources={folderSources}
        onFolderSource={handleFolderSource}
        onCreateWaitingChapter={handleCreateWaitingChapter}
        showWaiting={settings?.show_waiting_chapters === true}
        onJumpToHeading={jumpToHeading}
        outlineActions={outlineActions}
      />

      {!sidebarCollapsed && (
        <div
          className="sidebar-resizer"
          onMouseDown={handleSidebarResizeStart}
          onDoubleClick={toggleSidebar}
          title="Drag to resize — drag left to collapse, double-click to hide"
          role="separator"
          aria-orientation="vertical"
        />
      )}
      </div>

      <div className="main-content">
        {focusMode && (
          <button type="button" className="focus-exit" title="Leave focus mode (Esc)"
            onMouseDown={(e) => e.preventDefault()} onClick={() => changeFocus(false)}>
            <Minimize2 size={13} />
            <span>Exit focus</span>
          </button>
        )}
        <TabBar
          tabs={openTabs}
          papers={papers}
          activePaperId={paper?.id ?? null}
          activeTitle={paper?.title}
          activeDirty={paperDirty}
          onSelect={handleSelectPaper}
          onClose={handleCloseTab}
          onRename={handleRenamePaper}
        />
        {paper ? (
          <>
            <EditorHeader
              canBack={navState.canBack} canForward={navState.canForward}
              onBack={() => goHistory(-1)} onForward={() => goHistory(1)}
              deckName={paper.deck_name} decks={decks} onDecksOpen={refreshDecks}
              viewMode={viewMode} showSourcePanel={showSourcePanel}
              showLinksPanel={showLinksPanel}
              showCardPreview={showCardPreview}
              onToggleCardPreview={() => setShowCardPreview((v) => !v)}
              onFormat={handleFormat}
              onDeckChange={handleDeckChange} onViewChange={setViewMode}
              onToggleSource={() => setShowSourcePanel((v) => !v)}
              onToggleLinks={() => setShowLinksPanel((v) => !v)}
              onExportPdf={handleExportPdf} onExportMarkdown={handleExportMarkdown}
              onImportMarkdown={handleImportMarkdown}
              onShare={handleSharePaper}
              onRename={() => askRename()}
              onSaveTemplate={() => askSaveTemplate()}
              onChooseTemplate={openTemplates}
              aiEnabled={aiOn}
              onDraftCards={handleDraftFromEditor}
              onFocusMode={() => changeFocus(true)}
              findOpen={findOpen !== null}
              onToggleFind={() => (findOpen !== null ? closeFind() : openFind(false))}
              sourceCount={sourcesList.length}
              showAskPanel={showAskPanel}
              onToggleAsk={() => setShowAskPanel((v) => !v)}
              showFeynman={feynmanOpen}
              onToggleFeynman={feynmanOn ? () => setShowFeynman((v) => !v) : null}
              showWebBrowser={showWebBrowser}
              onToggleWebBrowser={toggleWebBrowser}
              scrollable={!!settings?.toolbar_scroll}
              chapterBar={chapterEntry ? { global: chapterBarGlobal, on: showChapterBar, onToggle: toggleChapterBar } : null}
            />

            {showChapterBar && <ChapterStrip entry={chapterEntry} onGo={handleChapterStep} />}
            {findOpen !== null && (
              <FindBar
                ref={findBarRef}
                paperId={paper.id}
                content={paper.content}
                source={viewMode === 'source'}
                area={editorAreaRef}
                getEditor={getEditor}
                start={findStart}
                showReplace={findOpen}
                onShowReplace={setFindOpen}
                onEdit={handleFindEdit}
                onBeforeShow={showWholePaper}
                onNotify={showToast}
                onClose={closeFind}
                busy={isBusy}
              />
            )}
            {settings?.show_heading_path !== false && (
              <HeadingPath title={paper.title} content={paper.content} line={visibleLine} onGo={jumpToHeading} />
            )}
            <div className="editor-area" ref={editorAreaRef}>
              {viewMode === 'source' ? (
                <SourceEditor
                  key={paper.id}
                  ref={editorRef}
                  textReplacements={textReplacements}
                  onHistoryCheckpoint={handleHistoryCheckpoint}
                  content={paper.content}
                  onChange={handleContentChange}
                  onCardCountChange={handleCardCountChange}
                  settings={settings}
                  cardRefs={paper.card_refs}
                  onVisibleLineChange={setVisibleLine}
                />
              ) : (
                <BlockEditor
                  key={paper.id}
                  ref={blockEditorRef}
                  paperId={paper.id}
                  textReplacements={textReplacements}
                  onHistoryCheckpoint={handleHistoryCheckpoint}
                  content={paper.content}
                  onChange={handleContentChange}
                  onCardCountChange={handleCardCountChange}
                  settings={settings}
                  mediaDir={mediaDir}
                  cardRefs={paper.card_refs}
                  papers={papers}
                  onTableEditRequest={(ctx) => openTableDialog('edit', ctx)}
                  onGoToSource={handleGoToSource}
                  onOpenDocLink={handleOpenDocLink}
                  onRequestCreateLink={handleRequestCreateLink}
                  onNotify={showToast}
                  noteStats={noteStats}
                  weakOnly={weakOnly}
                  onUnsuspendNote={handleUnsuspendNote}
                  onVisibleLineChange={setVisibleLine}
                  draftGroup={draftGroup}
                  onRequestDraft={aiOn ? drafts.startDraft : null}
                  onDraftAccept={(inserted) => drafts.accept(paper.id, inserted)}
                  onDraftDiscard={(ids) => drafts.discard(paper.id, ids)}
                  onDraftRedo={(id) => drafts.redo(paper.id, id)}
                  onDraftEdit={(id, text) => drafts.edit(paper.id, id, text)}
                  onDraftRedraft={() => drafts.redraft(paper.id)}
                  onDraftCancel={() => drafts.cancel(paper.id)}
                  onOpenAiSettings={openAiSettings}
                  feynmanTopic={feynmanOpen ? feynmanTopic : null}
                  onInsertAction={handleFormat}
                  onLinkTarget={linkTo}
                  onShowSource={showInSource}
                  emptyState={isEmptyPaper(paper.content) && !draftGroup ? <EmptyPaper onSelect={openTemplates} /> : null}
                />
              )}
            </div>

            <BottomToolbar 
              cardCounts={cardCounts} 
              viewMode={viewMode}
              modifiedAt={paper.modified_at}
              onSave={handleSave} 
              onGenerate={handleGenerate} 
              isSaving={isBusy} // Passes lock state to toolbar UI
              weakCount={weakMarkersOn ? weakCount : 0}
              draftCount={draftGroup?.items?.length || 0}
              weakOnly={weakOnly}
              onToggleWeakOnly={() => setWeakOnly((v) => !v)}
            />
          </>
        ) : (
          <WelcomeScreen
            papers={papers}
            selectedFolder={selectedFolder}
            onSelectPaper={handleSelectPaper}
            onNewPaper={askNewPaper}
            onImportMarkdown={handleImportMarkdown}
            onOpenGuide={() => setShowGuide(true)}
          />
        )}
      </div>
      <div className="focus-hides">
      {showCardPreview && paper && (
        <CardPreview
          key={paper.id}
          content={paper.content}
          line={caretLine ?? visibleLine}
          look={`${settings?.card_style} ${settings?.color_scheme}`}
          mediaDir={mediaDir}
          onClose={() => setShowCardPreview(false)}
        />
      )}
      {showLinksPanel && paper && (
        <LinksPanel
          papers={papers}
          paperId={paper.id}
          onOpenLink={handleOpenDocLink}
          onGoToLine={handleGoToLine}
          onOpenGraph={() => setShowGraph(true)}
          onClose={() => setShowLinksPanel(false)}
        />
      )}
      {showAskPanel && paper && aiOn && (
        <AskPanel
          paper={paper}
          papers={papers.map((p) => (p.id === paper.id ? paper : p))}
          sourcesPanelRef={sourcesPanelRef}
          sources={sourcesList}
          activeKey={activeSourceKey}
          seed={askSeed}
          onClose={() => setShowAskPanel(false)}
          onInsertSupplement={handleInsertSupplement}
          onDraftFromAnswer={handleDraftFromAnswer}
          onGoToLine={(i) => handleGoToLine(paper.id, i)}
          onOpenSourceAt={handleOpenSourceAt}
          onNotify={(m) => showToast(m, 'success')}
        />
      )}
      {feynmanOpen && paper && (
        <FeynmanPanel
          key={paper.id}
          paper={paper}
          outline={outline}
          visibleLine={visibleLine}
          onClose={() => setShowFeynman(false)}
          onSelectTopic={setFeynmanTopic}
          onSaveScore={handleFeynmanSave}
          onGoToLine={(i) => handleGoToLine(paper.id, i, { align: 'start' })}
        />
      )}
      {showSourcePanel && paper && (
        <>
          <div className="source-panel-resizer" onMouseDown={handleSourcePanelResizeStart} />
          <div style={{ width: sourcePanelWidth, minWidth: sourcePanelWidth }}>
            <SourcesPanel
              ref={sourcesPanelRef}
              paper={paper}
              sources={sourcesList}
              loading={sourcesLoading}
              activeKey={activeSourceKey}
              onSelectKey={selectSource}
              jump={sourceJump}
              aiEnabled={aiOn}
              onAttachFile={handleAttachFile}
              onAttachWeb={handleAttachWeb}
              onDetach={handleDetachSource}
              onRemoveSource={(entry) => (entry.scope === 'folder'
                ? handleFolderSource('remove', entry.folder, { id: entry.source.id, title: entry.source.title })
                : (window.confirm(`Remove “${entry.source.title}” from this paper? Lines you added from it keep their text.`) && handleDetachSource(entry)))}
              onClose={() => setShowSourcePanel(false)}
              onAction={handleSourceAction}
              onOpenPaper={(id) => handleSelectPaper(id)}
              onCreateChapterPaper={handleCreateChapterPaper}
            />
          </div>
        </>
      )}
      </div>
      {showGuide && (
        <GuideWindow topic={guideTopic} onTopicChange={setGuideTopic} onClose={() => setShowGuide(false)}
          onOpenSettings={() => { setShowGuide(false); setSettingsSection('files'); setShowSettings(true) }} />
      )}
      {tagOverridesTarget && (
        <TagShortcutsDialog target={tagOverridesTarget} onClose={() => setTagOverridesTarget(null)}
          onSaved={() => showToast(`Tag shortcuts for “${tagOverridesTarget.name}” saved: applied at the next Add to Anki`, 'success')} />
      )}
      {showSettings && <Settings settings={settings} onSave={handleSaveSettings} onClose={() => { setShowSettings(false); setSettingsSection(null) }}
        initialSection={settingsSection}
        decks={decks}
        onDecksOpen={refreshDecks}
        onConvertEmphasis={() => { setShowSettings(false); handleConvertEmphasis() }} />}
      <FolderGenerateDialog
        state={folderGen && folderGen.phase !== 'conflicts' ? folderGen : null}
        onConfirm={handleConfirmFolderGenerate}
        onClose={() => setFolderGen(null)}
      />
      {folderGen?.phase === 'conflicts' && (
        <GenerateConflictModal
          conflicts={folderGen.conflicts}
          onCancel={() => setFolderGen(null)}
          onKeepAnki={() => runFolderGenerate(folderGen.folder, 'preserve')}
          onUsePaper={() => runFolderGenerate(folderGen.folder, 'overwrite')}
        />
      )}
      {changeReview && changeReview.paperId === paper?.id && (
        <ChangeReview
          review={changeReview.review}
          policy={changeReview.policy}
          onCancel={() => setChangeReview(null)}
          onConfirm={(policy) => { setChangeReview(null); runGenerateWithPolicy(policy) }}
          onGoTo={(line) => { setChangeReview(null); handleGoToLine(changeReview.paperId, line) }}
        />
      )}
      {generateConflict && (
        <GenerateConflictModal
          conflicts={generateConflict}
          onCancel={() => setGenerateConflict(null)}
          onKeepAnki={async () => {
            setGenerateConflict(null)
            await runGenerateWithPolicy('preserve')
          }}
          onUsePaper={async () => {
            setGenerateConflict(null)
            await runGenerateWithPolicy('overwrite')
          }}
        />
      )}
      {showGraph && (
        <ErrorBoundary label="The link graph" onClose={() => setShowGraph(false)}>
          <GraphView
            papers={papers}
            currentPaperId={paper?.id}
            onOpen={(pid, lineIndex) => { setShowGraph(false); handleGoToLine(pid, lineIndex) }}
            onClose={() => setShowGraph(false)}
          />
        </ErrorBoundary>
      )}

      {folderDialog && (
        <FolderSourceDialog
          folder={folderDialog.folder}
          mode={folderDialog.mode}
          onClose={() => setFolderDialog(null)}
          onDone={handleFolderDialogDone}
        />
      )}

      {showPalette && (
        <CommandPalette
          commands={paletteCommands()}
          // The open paper as it is now, unsaved headings included.
          papers={paper ? papers.map((p) => (p.id === paper.id ? paper : p)) : papers}
          recent={papers.filter((p) => p.id !== paper?.id).sort((a, b) => (b.modified_at || 0) - (a.modified_at || 0)).slice(0, 5).map((p) => p.id)}
          openId={paper?.id}
          onGo={(t) => handleGoToLine(t.paperId, t.lineIndex, { align: 'start' })}
          onCreate={(title) => handleCreatePaper(title, paper?.folder_path || '')}
          onClose={closePalette}
        />
      )}

      {naming && (naming.template ? <SaveTemplateDialog paper={naming.template} onNotify={showToast} onClose={closeNaming} />
        : naming.id ? <RenameDialog name={naming.name} onClose={closeNaming} onRename={(name) => handleRenamePaper(naming.id, name)} />
          : <NewPaperDialog folder={naming.folder} onClose={closeNaming}
              onCreate={(name) => handleCreatePaper(name, naming.folder)} />)}

      {showTemplates && paper && (
        <TemplateGallery title={paper.title} empty={isEmptyPaper(paper.content)} onUse={handleUseTemplate} onClose={closeTemplates} />
      )}

      {linkRequest && (
        <LinkPicker
          phrase={linkRequest.phrase}
          papers={papers}
          onPick={handlePickLinkTarget}
          onClose={() => setLinkRequest(null)}
        />
      )}

      {tableDialog && (
        <TableDialog
          mode={tableDialog.mode}
          initialRows={tableDialog.rows}
          initialCols={tableDialog.cols}
          onApply={applyTableDialog}
          onClose={() => setTableDialog(null)}
        />
      )}
      {genProgress && <GenerateWheel {...genProgress} />}
      {(toast || resultToast) && (
        <div className="toast-stack">
          {resultToast && <Toast message={resultToast.message} type={resultToast.type} onClose={() => setResultToast(null)} />}
          {toast && <Toast message={toast.message} type={toast.type} />}
        </div>
      )}
      <TimerDonePopup />
    </div>
  )
}
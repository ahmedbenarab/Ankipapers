import React, { useState } from 'react'
import { CopyPlus, FolderInput, Share, Trash2, X } from 'lucide-react'
import { DeckList } from './DeckPicker'
import { folderPaths } from '../paperSelection'

// The folder list is the deck list, so paths take its "A::B" form. No folder
// can be called "/", which makes it a safe name for the top level.
const TOP = '/'
const toName = (path) => path.replaceAll('/', '::')
const toPath = (name) => (name === TOP ? '' : name.replaceAll('::', '/'))
const WORDS = { title: 'Move to a folder', search: 'Move to folder…', none: 'No folder matches' }

/** What can be done with the papers selected in the sidebar. */
export default function PaperSelectionBar({ papers, folders, onMove, onGenerate, onShare, onDelete, onClear }) {
  const [anchor, setAnchor] = useState(null)
  const names = papers.map((p) => p.title || 'Untitled')
  const confirmDelete = () => {
    const list = names.slice(0, 8).map((n) => `• ${n}`).join('\n') + (names.length > 8 ? `\n…and ${names.length - 8} more` : '')
    const what = names.length === 1 ? 'this paper' : `these ${names.length} papers`
    if (window.confirm(`Delete ${what}? Their cards are removed from Anki too.\n\n${list}`)) onDelete()
  }
  // Marked as the current one only when all the papers are in it.
  const homes = new Set(papers.map((p) => p.folder_path || ''))
  const home = homes.size === 1 ? [...homes][0] : null
  return (
    <div className="paper-selection" role="toolbar" aria-label="Selected papers">
      <span className="paper-selection-count" title={names.join('\n')}>{papers.length} selected</span>
      <button type="button" title="Move to a folder…" aria-label="Move to a folder" onClick={(e) => setAnchor(e.currentTarget.getBoundingClientRect())}><FolderInput size={15} /></button>
      <button type="button" title="Add their cards to Anki" aria-label="Add their cards to Anki" onClick={onGenerate}><CopyPlus size={15} /></button>
      <button type="button" title="Share with their pictures (.zip)" aria-label="Share with their pictures" onClick={onShare}><Share size={15} /></button>
      <button type="button" className="is-danger" title="Delete…" aria-label="Delete" onClick={confirmDelete}><Trash2 size={15} /></button>
      <button type="button" title="Clear the selection (Esc)" aria-label="Clear the selection" onClick={onClear}><X size={15} /></button>
      {anchor && (
        <DeckList anchor={anchor} value={home === null ? null : home ? toName(home) : TOP}
          decks={[TOP, ...folderPaths(folders).map(toName)]} words={WORDS} labels={{ [TOP]: 'Top level (no folder)' }}
          onClose={() => setAnchor(null)} onPick={(name) => { setAnchor(null); onMove(toPath(name)) }} />
      )}
    </div>
  )
}

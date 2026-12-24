import React from 'react'
import { CopyPlus, AlertTriangle, CheckCircle2 } from 'lucide-react'

/**
 * "Add all cards in folder to Anki" — every screen except the conflict choice,
 * which reuses GenerateConflictModal. App.jsx drives it through `state`:
 *
 *   { phase: 'empty',    folder }
 *   { phase: 'confirm',  folder, papers, includesSubfolders }
 *   { phase: 'checking', folder, index, total }           // conflict check
 *   { phase: 'running',  folder, index, total, title }    // generating
 *   { phase: 'done',     folder, total, created, updated, deleted, flagsChanged, unflagged, keptAsCards, unknownTags, failures }
 *
 * `folder` is null when the papers were selected in the sidebar instead.
 *
 * While checking or running there are no buttons and clicking outside does
 * nothing: the window must stay open until every paper is written.
 */
export default function FolderGenerateDialog({ state, onConfirm, onClose }) {
  if (!state) return null
  const folderName = state.folder?.split('/').pop()
  const busy = state.phase === 'checking' || state.phase === 'running'
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

  return (
    <div className="modal-overlay" onClick={busy ? undefined : onClose}>
      <div className="modal folder-gen-modal" onClick={(e) => e.stopPropagation()}>
        {state.phase === 'empty' && (
          <>
            <div className="modal-title"><CopyPlus size={18} /> Add all cards in folder to Anki</div>
            <p className="folder-gen-text">“{folderName}” has no papers.</p>
            <div className="generate-conflict-actions">
              <button type="button" className="modal-btn primary" onClick={onClose}>OK</button>
            </div>
          </>
        )}

        {state.phase === 'confirm' && (
          <>
            <div className="modal-title"><CopyPlus size={18} /> {folderName ? 'Add all cards in folder to Anki' : 'Add cards to Anki'}</div>
            <p className="folder-gen-text">
              Add the cards of {plural(state.papers.length, folderName ? 'paper' : 'selected paper')}{folderName ? ` in “${folderName}”` : ''} to Anki
              {state.includesSubfolders ? ', including subfolders' : ''}?
            </p>
            <div className="generate-conflict-actions">
              <button type="button" className="modal-btn" onClick={onClose}>Cancel</button>
              <button type="button" className="modal-btn primary" onClick={onConfirm}>Add to Anki</button>
            </div>
          </>
        )}

        {busy && (
          <>
            <div className="modal-title"><CopyPlus size={18} /> Adding {folderName ? `“${folderName}”` : 'the selected papers'} to Anki</div>
            <p className="folder-gen-status">
              {state.phase === 'checking'
                ? `Checking for edits in Anki… ${state.index + 1} of ${state.total}`
                : `Adding ${state.index + 1} of ${state.total}: ${state.title}`}
            </p>
            <div className="folder-gen-bar" role="progressbar"
              aria-valuemin={0} aria-valuemax={state.total} aria-valuenow={state.index}>
              <div
                className={`folder-gen-fill ${state.phase === 'checking' ? 'is-checking' : ''}`}
                style={{ width: `${(state.index / Math.max(1, state.total)) * 100}%` }}
              />
            </div>
            <p className="folder-gen-warning">
              <AlertTriangle size={14} /> Do Not Close AnkiPapers While Cards Are Being Added.
            </p>
          </>
        )}

        {state.phase === 'done' && (
          <>
            <div className="modal-title">
              {state.failures.length
                ? <><AlertTriangle size={18} style={{ color: 'var(--orange)' }} /> Finished with problems</>
                : <><CheckCircle2 size={18} style={{ color: 'var(--green)' }} /> Done</>}
            </div>
            <p className="folder-gen-text">
              Done: {state.created} created, {state.updated} updated, {state.deleted} removed
              {state.flagsChanged ? `, ${state.flagsChanged} flagged or unflagged` : ''}
              {state.unflagged ? `, flag removed from ${state.unflagged} ${state.unflagged === 1 ? 'line' : 'lines'} (cleared in Anki)` : ''}
              {state.keptAsCards ? `, ${state.keptAsCards} "+ " card ${state.keptAsCards === 1 ? 'line' : 'lines'} changed to "- " to stay ${state.keptAsCards === 1 ? 'a card' : 'cards'}` : ''}
              {state.unknownTags ?`, ${state.unknownTags} ${state.unknownTags === 1 ? 'line uses a tag shortcut' : 'lines use tag shortcuts'} not in Settings (not tagged)` : ''}
              {' '}across {plural(state.total - state.failures.length, 'paper')}.
            </p>
            {state.failures.length > 0 && (
              <>
                <p className="folder-gen-text">
                  {plural(state.failures.length, 'paper')} could not be added:
                </p>
                <ul className="generate-conflict-list">
                  {state.failures.map((f) => (
                    <li key={f.id}><strong>{f.title}</strong> — {f.reason}</li>
                  ))}
                </ul>
              </>
            )}
            <div className="generate-conflict-actions">
              <button type="button" className="modal-btn primary" onClick={onClose}>OK</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

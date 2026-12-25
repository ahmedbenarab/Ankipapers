import React, { useEffect, useState } from 'react'
import { FilePlus, Folder, LayoutTemplate, Pencil } from 'lucide-react'
import { getTemplates, saveTemplate } from '../bridge'

/** A small window with a form: a title, its fields, Cancel and one action. */
function FormDialog({ icon: Icon, title, action, ready, onSubmit, onClose, children }) {
  return (
    <div className="modal-overlay" onMouseDown={onClose}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}>
      <form className="modal" role="dialog" aria-modal="true" aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (ready) onSubmit() }}>
        <h3 className="modal-title"><Icon size={18} />{title}</h3>
        {children}
        <div className="modal-actions">
          <button type="button" className="modal-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="modal-btn primary" disabled={!ready}>{action}</button>
        </div>
      </form>
    </div>
  )
}

function NameInput(props) {
  return <input className="modal-input" aria-label="Name" autoFocus onFocus={(e) => e.target.select()} {...props} />
}

/** Asks for a new paper's name. */
export function NewPaperDialog({ folder = '', onCreate, onClose }) {
  const [text, setText] = useState('')
  const name = text.trim()
  return (
    <FormDialog icon={FilePlus} title="New paper" action="Create" ready={!!name} onClose={onClose}
      onSubmit={() => { onClose(); onCreate(name) }}>
      <NameInput placeholder="Name of the paper" value={text} onChange={(e) => setText(e.target.value)} />
      {folder && <p className="name-dialog-folder"><Folder size={13} />{folder.split('/').join(' › ')}</p>}
    </FormDialog>
  )
}

export function RenameDialog({ name, onRename, onClose }) {
  const [text, setText] = useState(name === 'Untitled' ? '' : name)
  const clean = text.trim()
  return (
    <FormDialog icon={Pencil} title="Rename paper" action="Rename" ready={!!clean} onClose={onClose}
      onSubmit={() => { onClose(); onRename(clean) }}>
      <NameInput placeholder="Name of the paper" value={text} onChange={(e) => setText(e.target.value)} />
    </FormDialog>
  )
}

/** Saves a paper as a template: its headings, or all it says. */
export function SaveTemplateDialog({ paper, onNotify, onClose }) {
  const [text, setText] = useState(paper.title || '')
  const [headingsOnly, setHeadingsOnly] = useState(true)
  const [own, setOwn] = useState([])
  const [problem, setProblem] = useState('')
  useEffect(() => { getTemplates().then((r) => setOwn(r?.templates || [])) }, [])
  const name = text.trim()
  const replaces = own.some((t) => t.name.toLowerCase() === name.toLowerCase())
  const save = async () => {
    const r = await saveTemplate({ name, title: paper.title, content: paper.content, headings_only: headingsOnly })
    if (r?.error) { setProblem(r.error); return }
    onNotify(`Saved the template “${name}”`, 'success')
    onClose()
  }
  const choice = (value, label, sub) => (
    <label className="template-choice">
      <input type="radio" name="template-keep" checked={headingsOnly === value} onChange={() => { setHeadingsOnly(value); setProblem('') }} />
      <span>{label}<small>{sub}</small></span>
    </label>
  )
  return (
    <FormDialog icon={LayoutTemplate} title="Save as template" action={replaces ? 'Replace' : 'Save'} ready={!!name} onClose={onClose} onSubmit={save}>
      <NameInput placeholder="Name of the template" value={text} onChange={(e) => { setText(e.target.value); setProblem('') }} />
      {choice(true, 'Only its headings', 'An outline to fill in')}
      {choice(false, 'All of its text', 'Cards in it become new cards in each paper')}
      {(problem || replaces) && <p className={`template-note${problem ? ' is-problem' : ''}`}>{problem || 'You already have a template with this name. Saving replaces it.'}</p>}
    </FormDialog>
  )
}

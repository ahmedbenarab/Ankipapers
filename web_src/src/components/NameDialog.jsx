import React, { useEffect, useRef, useState } from 'react'
import { FilePlus, Folder, LayoutTemplate, Pencil, X } from 'lucide-react'
import { deleteTemplate, getTemplates, saveTemplate } from '../bridge'

const BLANK = { id: '', name: 'Blank' }

/** A small window with a form: a title, its fields, Cancel and one action. */
function FormDialog({ icon: Icon, title, action, ready, wide = false, onSubmit, onClose, children }) {
  return (
    <div className="modal-overlay" onMouseDown={onClose}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}>
      <form className={`modal${wide ? ' new-paper' : ''}`} role="dialog" aria-modal="true" aria-label={title}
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

/** A template as the new paper will read: headings, and the lines under them. */
function Preview({ template, name }) {
  if (!template.id) return <p className="template-blank">An empty page with the name at the top.</p>
  return template.content.replace(/(?<!\{)\{name\}/g, () => name || '…').split('\n').map((line, i) => {
    const h = /^\s*(#{1,6})\s+(.*)$/.exec(line)
    if (h) return <div key={i} className={`template-h${Math.min(h[1].length, 3)}`}>{h[2]}</div>
    return line.trim() ? <div key={i} className="template-line">{line}</div> : null
  })
}

/** Asks for a new paper's name and what it starts with. */
export function NewPaperDialog({ folder = '', onCreate, onClose }) {
  const [text, setText] = useState('')
  const [templates, setTemplates] = useState([])
  const [picked, setPicked] = useState('')
  const listRef = useRef(null)
  useEffect(() => { getTemplates().then((r) => setTemplates(r?.templates || [])) }, [])
  const all = [BLANK, ...templates]
  const at = Math.max(0, all.findIndex((t) => t.id === picked))
  useEffect(() => { listRef.current?.querySelector('.is-picked')?.scrollIntoView({ block: 'nearest' }) }, [picked])
  const name = text.trim()
  const remove = async (t) => {
    if (!window.confirm(`Delete the template “${t.name}”? Papers made from it stay as they are.`)) return
    const r = await deleteTemplate(t.id)
    if (r?.templates) setTemplates(r.templates)
  }
  return (
    <FormDialog icon={FilePlus} title="New paper" action="Create" ready={!!name} wide onClose={onClose}
      onSubmit={() => { onClose(); onCreate(name, all[at].id) }}>
      <NameInput placeholder="Name of the paper" value={text} onChange={(e) => setText(e.target.value)}
        aria-controls="paper-templates" aria-activedescendant={`paper-template-${at}`}
        onKeyDown={(e) => {
          const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
          if (!step || e.nativeEvent.isComposing) return
          e.preventDefault()
          setPicked(all[(at + step + all.length) % all.length].id)
        }} />
      {folder && <p className="name-dialog-folder"><Folder size={13} />{folder.split('/').join(' › ')}</p>}
      <div className="template-label">Start from</div>
      <div className="template-box">
        {/* Clicks leave the keyboard in the name. */}
        <div className="template-list" id="paper-templates" role="listbox" aria-label="Start from" ref={listRef} onMouseDown={(e) => e.preventDefault()}>
          {all.map((t, i) => (
            <div key={t.id} id={`paper-template-${i}`} role="option" aria-selected={i === at}
              className={`template-row${i === at ? ' is-picked' : ''}`} onClick={() => setPicked(t.id)}>
              <span>{t.name}</span>
              {t.own && (
                <button type="button" title="Delete this template" aria-label={`Delete the template ${t.name}`}
                  onClick={(e) => { e.stopPropagation(); remove(t) }}><X size={12} /></button>
              )}
            </div>
          ))}
        </div>
        <div className="template-preview"><Preview template={all[at]} name={name} /></div>
      </div>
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
  useEffect(() => { getTemplates().then((r) => setOwn((r?.templates || []).filter((t) => t.own))) }, [])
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

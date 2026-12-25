import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bone, BookOpen, Bug, Castle, Code, Columns2, FlaskConical, HeartPulse, Hourglass, Languages, Layers, LayoutTemplate,
  Lightbulb, Microscope, Newspaper, Pill, Presentation, RotateCcw, Scale, Search, Sigma, Siren, Stethoscope, Swords,
  Syringe, Table2, Target, Trash2, X,
} from 'lucide-react'
import { deleteTemplate, getTemplates } from '../bridge'
import { GALLERY, GROUPS } from '../templateGallery'
import { fillName, templatePieces } from '../templates'

const ICONS = {
  bone: Bone, book: BookOpen, bug: Bug, castle: Castle, code: Code, columns: Columns2, flask: FlaskConical,
  heart: HeartPulse, hourglass: Hourglass, languages: Languages, layers: Layers, bulb: Lightbulb, microscope: Microscope,
  newspaper: Newspaper, pill: Pill, presentation: Presentation, rotate: RotateCcw, scale: Scale, search: Search,
  sigma: Sigma, siren: Siren, stethoscope: Stethoscope, swords: Swords, syringe: Syringe, table: Table2, target: Target,
}

const plain = (text) => text.replace(/\*\*|__|`/g, '')
const Blank = ({ width }) => <i className="tpl-blank" style={{ width: `${width}%` }} />

/** One piece of a template (templates.js), with gray bars where text will go. */
function Piece({ piece, seed }) {
  const width = 48 + ((seed * 37) % 45)
  switch (piece.type) {
    case 'heading':
      return (
        <>
          <div className={`tpl-heading is-h${Math.min(piece.level, 3)}`}>{plain(piece.text)}</div>
          {piece.blank && <><Blank width={95} /><Blank width={width} /></>}
        </>
      )
    case 'table':
      return (
        <table className="tpl-table">
          <tbody>
            {piece.rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => {
                  const Cell = r === 0 ? 'th' : 'td'
                  return <Cell key={c}>{plain(cell.trim()) || (r > 0 && <Blank width={45 + (((r + c) * 23) % 45)} />)}</Cell>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )
    case 'basic':
    case 'reversible':
    case 'cloze':
      return (
        <div className={`tpl-card is-${piece.type}`}>
          <span>{plain(piece.text)}</span>
          {piece.answer ? <em>{plain(piece.answer)}</em> : <Blank width={26} />}
        </div>
      )
    case 'item':
    case 'bullet':
      return (
        <div className={`tpl-item is-${piece.type}`}>
          <b>{piece.mark === '-' ? '•' : piece.mark}</b>
          {plain(piece.text) || <Blank width={width} />}
        </div>
      )
    case 'quote':
      return <div className="tpl-quote">{plain(piece.text)}{(!piece.text || /[:s]$/.test(piece.text)) && <Blank width={35} />}</div>
    case 'code':
      return <pre className="tpl-code">{piece.text || <><Blank width={42} /><Blank width={64} /><Blank width={30} /></>}</pre>
    default:
      return <div className="tpl-text">{plain(piece.text)}</div>
  }
}

/** A template as a page, with the paper's name in it. */
function TemplatePage({ template, title }) {
  const pieces = useMemo(() => templatePieces(fillName(template.content, title)), [template.content, title])
  return (
    <div className="tpl-page">
      <div className="tpl-title">{title}</div>
      {pieces.map((p, i) => <Piece key={i} piece={p} seed={i + 1} />)}
    </div>
  )
}

/** The page made small, in the template's color. */
function Thumb({ template }) {
  const Icon = ICONS[template.icon] || LayoutTemplate
  return (
    <span className="tpl-thumb" style={template.tint && { '--tpl-tint': template.tint }} aria-hidden="true">
      <span className="tpl-sheet"><TemplatePage template={template} title={template.example || template.name} /></span>
      <span className="tpl-icon"><Icon size={15} strokeWidth={1.9} /></span>
    </span>
  )
}

const YOURS = 'Yours'
const FAN = ['timeline', 'disease', 'cornell'].map((id) => GALLERY.find((t) => t.id === id))

/** What an empty paper shows under its title. */
export function EmptyPaper({ onSelect }) {
  // A click here is not a click on the page, which would start a line.
  const keep = (e) => e.stopPropagation()
  return (
    <div className="empty-paper">
      <div className="empty-paper-box" onMouseDown={keep} onClick={keep}>
        <button type="button" className="empty-paper-fan" tabIndex={-1} aria-hidden="true" onClick={onSelect}>
          {FAN.map((t) => <Thumb key={t.id} template={t} />)}
        </button>
        <button type="button" className="empty-paper-btn" onClick={onSelect}><LayoutTemplate size={15} />Select a template</button>
        <p>or click the page and start writing</p>
      </div>
    </div>
  )
}

/** Every template to choose from: the user's own, then the ones that come with the app. */
export default function TemplateGallery({ title, empty, onUse, onClose }) {
  const [own, setOwn] = useState([])
  const [group, setGroup] = useState('')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState(GALLERY[0].id)
  const gridRef = useRef(null)
  useEffect(() => { getTemplates().then((r) => setOwn((r?.templates || []).map((t) => ({ ...t, group: YOURS, own: true })))) }, [])
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return [...own, ...GALLERY].filter((t) => {
      if (group && t.group !== group) return false
      const text = `${t.name} ${t.about || ''} ${t.group}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
  }, [own, group, query])
  const current = shown.find((t) => t.id === picked) || shown[0]
  const currentId = current?.id
  useEffect(() => { gridRef.current?.querySelector('.is-picked')?.scrollIntoView({ block: 'nearest' }) }, [currentId])

  const choose = (t) => {
    if (!t) return
    onClose()
    onUse(t)
  }
  const remove = async () => {
    if (!window.confirm(`Delete the template “${current.name}”? Papers made from it stay as they are.`)) return
    const r = await deleteTemplate(current.id)
    if (!r?.templates) return
    setOwn(r.templates.map((t) => ({ ...t, group: YOURS, own: true })))
    if (!r.templates.length && group === YOURS) setGroup('')
  }
  const onKeyDown = (e) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return }
    if (e.target.tagName !== 'INPUT') return
    if (e.key === 'Enter') { e.preventDefault(); choose(current); return }
    // Left and right move in the search text, once there is some.
    if (!e.key.startsWith('Arrow') || (query && /Left|Right/.test(e.key))) return
    e.preventDefault()
    const cells = [...gridRef.current.querySelectorAll('.tpl-choice')]
    const at = shown.indexOf(current)
    if (at === -1) return
    let to = at
    if (e.key === 'ArrowLeft') to = at - 1
    else if (e.key === 'ArrowRight') to = at + 1
    else {
      const perRow = cells.filter((c) => c.offsetTop === cells[0].offsetTop).length
      to = e.key === 'ArrowDown' ? Math.min(at + perRow, shown.length - 1) : at - perRow
    }
    if (shown[to]) setPicked(shown[to].id)
  }

  return (
    <div className="modal-overlay" onMouseDown={onClose} onKeyDown={onKeyDown}>
      <div className="modal tpl-gallery" role="dialog" aria-modal="true" aria-label="Select a template" onMouseDown={(e) => e.stopPropagation()}>
        <div className="tpl-head">
          <h3 className="modal-title"><LayoutTemplate size={18} />Select a template</h3>
          <label className="tpl-search">
            <Search size={14} />
            <input autoFocus value={query} placeholder="Search templates…" aria-label="Search templates" onChange={(e) => setQuery(e.target.value)}
              aria-controls="tpl-grid" aria-activedescendant={current ? `tpl-${current.id}` : undefined} />
          </label>
          <button type="button" className="icon-btn" title="Close (Esc)" onClick={onClose}><X size={16} /></button>
        </div>
        {/* Clicks leave the keyboard in the search box. */}
        <div className="tpl-groups" onMouseDown={(e) => e.preventDefault()}>
          {['', ...(own.length ? [YOURS] : []), ...GROUPS].map((g) => (
            <button key={g} type="button" aria-pressed={group === g} className={group === g ? 'is-on' : ''} onClick={() => setGroup(g)}>{g || 'All'}</button>
          ))}
        </div>
        <div className="tpl-body">
          <div className="tpl-grid" id="tpl-grid" role="listbox" aria-label="Templates" ref={gridRef} onMouseDown={(e) => e.preventDefault()}>
            {shown.map((t) => (
              <div key={t.id} id={`tpl-${t.id}`} role="option" aria-selected={t === current} title={t.about}
                className={`tpl-choice${t === current ? ' is-picked' : ''}`} onClick={() => setPicked(t.id)} onDoubleClick={() => choose(t)}>
                <Thumb template={t} />
                <span className="tpl-name">{t.name}</span>
                <span className="tpl-group">{t.group}</span>
              </div>
            ))}
            {!shown.length && <p className="tpl-none">No template matches “{query}”.</p>}
          </div>
          {current && (
            <div className="tpl-side" key={current.id}>
              <div className="tpl-preview" tabIndex={0} aria-label={`Preview of ${current.name}`}><TemplatePage template={current} title={title || 'Untitled'} /></div>
              <p className="tpl-about">{current.about || 'Made from one of your papers'}</p>
            </div>
          )}
        </div>
        <div className="tpl-foot">
          <span>{empty ? 'To make your own: write a paper, then ⋯ → Save as template…' : 'It goes below what you have written.'}</span>
          {current?.own && <button type="button" className="modal-btn" onClick={remove}><Trash2 size={13} />Delete</button>}
          <button type="button" className="modal-btn primary" disabled={!current} onClick={() => choose(current)}>Use this template</button>
        </div>
      </div>
    </div>
  )
}

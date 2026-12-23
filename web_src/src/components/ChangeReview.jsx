import React, { useEffect, useRef, useState } from 'react'
import { ListChecks } from 'lucide-react'

const TYPE = { basic: 'Basic', reversible: 'Reversible', cloze: 'Cloze', list: 'List' }
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

function Field({ f }) {
  if (f.look_only) return <div className="review-field"><b>{f.name}</b> only its formatting changes</div>
  return (
    <div className="review-field">
      <b>{f.name}</b>
      {f.before && <del>{f.before}</del>}
      {f.after ? <ins>{f.after}</ins> : <span>now empty</span>}
    </div>
  )
}

/** One note. With a line it is a button that goes there in the paper. */
function Row({ item, onGoTo, children }) {
  const head = (
    <>
      <span className={`review-type is-${item.type}`}>{TYPE[item.type]}</span>
      <span className="review-text">{item.text}</span>
    </>
  )
  return (
    <li>
      {item.line == null ? <div className="review-head">{head}</div> : (
        <button type="button" className="review-head" title="Go to this line" onClick={() => onGoTo(item.line)}>
          {head}<span className="review-line">line {item.line + 1}</span>
        </button>
      )}
      {children}
    </li>
  )
}

function Updated({ item, onGoTo }) {
  return (
    <Row item={item} onGoTo={onGoTo}>
      {item.fields.map((f) => <Field key={f.name} f={f} />)}
      {item.tags_added.length > 0 && <div className="review-field"><b>Tags added</b> {item.tags_added.join(', ')}</div>}
      {item.tags_removed.length > 0 && <div className="review-field"><b>Tags removed</b> {item.tags_removed.join(', ')}</div>}
      {item.cards_removed > 0 && (
        <div className="review-lost">
          {many(item.cards_removed, 'card')} removed{item.reviews_lost > 0 && `, with ${many(item.reviews_lost, 'review')}`}
        </div>
      )}
    </Row>
  )
}

/**
 * What "Add Cards to Anki" is about to do (core/change_review.py), shown
 * before it does it. `policy` is Settings' answer for notes edited in Anki;
 * 'ask' asks here. onConfirm gets the policy to run with.
 */
export default function ChangeReview({ review, policy, onCancel, onConfirm, onGoTo }) {
  const [keepAnki, setKeepAnki] = useState(policy !== 'overwrite')
  const dialogRef = useRef(null)
  const { created, removed } = review
  const edited = review.updated.filter((u) => u.conflict)
  const updated = review.updated.filter((u) => !u.conflict)
  const updating = keepAnki ? updated : review.updated
  const lostCards = updating.reduce((n, u) => n + u.cards_removed, 0)

  // Focus comes here, so typing can't reach the paper behind. Enter adds the
  // cards straight away unless something would be deleted.
  useEffect(() => {
    const before = document.activeElement
    const primary = dialogRef.current?.querySelector('.modal-btn.primary')
    ;(removed.length || lostCards ? dialogRef.current : primary)?.focus()
    return () => { if (before?.isConnected) before.focus?.() }
    // Only when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onCancel(); return }
    if (e.key !== 'Tab') return
    const stops = [...dialogRef.current.querySelectorAll('button, input')]
    const last = stops[stops.length - 1]
    if (e.shiftKey && (e.target === stops[0] || e.target === dialogRef.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && e.target === last) { e.preventDefault(); stops[0].focus() }
  }

  const counts = [
    created.length && `${created.length} new`,
    updating.length && `${updating.length} changed`,
    removed.length && `${removed.length} removed`,
  ].filter(Boolean).join(', ')

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal review-modal" role="dialog" aria-modal="true" aria-labelledby="review-title"
        ref={dialogRef} tabIndex={-1} onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <div className="modal-title" id="review-title"><ListChecks size={18} /> Review changes</div>
        <p className="review-intro">
          {counts || 'Nothing to change'} in <b>{review.deck}</b>{review.deck_is_new && ' (a new deck)'}. Nothing has been changed in Anki yet.
        </p>
        <div className="review-body">
          {removed.length > 0 && (
            <section>
              <h3 className="is-removed">Removed from Anki <span>{removed.length}</span></h3>
              <p className="review-hint">Their lines are gone from the paper, or now make another kind of card. Their review history goes with them.</p>
              <ul>
                {removed.map((r, i) => (
                  <Row key={i} item={r}>
                    <div className="review-lost">
                      {many(r.cards, 'card')}{r.reviews > 0 ? `, reviewed ${many(r.reviews, 'time')}` : ', never reviewed'}
                    </div>
                  </Row>
                ))}
              </ul>
            </section>
          )}
          {edited.length > 0 && (
            <section>
              <h3>Edited in Anki <span>{edited.length}</span></h3>
              {policy === 'ask' ? (
                <div className="review-choice">
                  <label><input type="radio" name="review-edited" checked={keepAnki} onChange={() => setKeepAnki(true)} /> Keep what Anki has</label>
                  <label><input type="radio" name="review-edited" checked={!keepAnki} onChange={() => setKeepAnki(false)} /> Use the paper's text</label>
                </div>
              ) : (
                <p className="review-hint">{keepAnki ? 'These stay as they are in Anki' : "These get the paper's text"} (Settings → Cards).</p>
              )}
              <ul className={keepAnki ? 'is-kept' : ''}>{edited.map((u) => <Updated key={u.line + u.type} item={u} onGoTo={onGoTo} />)}</ul>
            </section>
          )}
          {updated.length > 0 && (
            <section>
              <h3>Changed <span>{updated.length}</span></h3>
              <ul>{updated.map((u) => <Updated key={u.line + u.type} item={u} onGoTo={onGoTo} />)}</ul>
            </section>
          )}
          {created.length > 0 && (
            <section>
              <h3>New <span>{created.length}</span></h3>
              <ul>
                {created.map((c) => (
                  <Row key={c.line + c.type} item={c} onGoTo={onGoTo}>
                    {c.cards > 1 && <div className="review-field">makes {c.cards} cards</div>}
                  </Row>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="review-actions">
          <button type="button" className="modal-btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="modal-btn primary" onClick={() => onConfirm(keepAnki ? 'preserve' : 'overwrite')}>
            {removed.length || lostCards ? 'Add and remove cards' : 'Add Cards to Anki'}
          </button>
        </div>
      </div>
    </div>
  )
}

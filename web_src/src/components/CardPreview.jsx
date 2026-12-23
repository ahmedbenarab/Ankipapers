import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { previewCard } from '../bridge'
import { resolveMediaSrc } from '../blockFormat'
import { drawMath, hasMath } from '../cardMath'

const WHY = {
  blank: 'Click a card line to see its card here.',
  code: 'Lines inside a code block don’t make cards.',
  colon: 'This cloze has a colon in it, so it needs a number: {{c1::your text}}.',
  half: 'This card needs text on both sides of the >> or <>.',
  plain: 'This line doesn’t make a card. Add >> for a question and answer, <> for both directions, or {{ }} for a cloze.',
}

// Anki's own page around a card, without the Papers button. No scripts run in it.
const SHELL = `<!doctype html><html><head><style>
  body { margin: 0; overflow: hidden; overflow-wrap: break-word; zoom: 0.8; background: #ffffff; }
  body.nightMode { background: #2c2c2c; color: #fcfcfc; }
  img { max-width: 100%; }
  .card .ankipapers-card { padding: 24px 22px; }
</style><style id="card"></style></head><body></body></html>`

function paint(doc, html, css, night, mediaDir) {
  // Parsed apart from the page first, so a picture is only asked for once
  // its address is right.
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  parsed.querySelector('.ap-footer')?.remove()  // the Papers button
  parsed.querySelectorAll('img').forEach((img) => img.setAttribute('src', resolveMediaSrc(img.getAttribute('src'), mediaDir)))
  doc.getElementById('card').textContent = css
  doc.documentElement.className = night ? 'night-mode' : ''
  doc.body.className = `card card1${night ? ' nightMode night_mode' : ''}`
  doc.body.innerHTML = parsed.body.innerHTML
}

const heightOf = (doc) => Math.ceil(doc.body.getBoundingClientRect().height)

/** One side of a card, in a page of its own so the editor's styles stay out. */
function CardSide({ label, html, css, night, mediaDir }) {
  const ref = useRef(null)
  const [ready, setReady] = useState(false)
  const [height, setHeight] = useState(80)
  const [rawMath, setRawMath] = useState(false)

  useEffect(() => {
    const doc = ready && ref.current?.contentDocument
    if (!doc) return
    let stale = false
    paint(doc, html, css, night, mediaDir)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- measured from what was just drawn
    setHeight(heightOf(doc))
    if (hasMath(html)) drawMath(doc, () => stale).then((ok) => { if (!stale) setRawMath(!ok) })
    return () => { stale = true }
  }, [ready, html, css, night, mediaDir])

  useEffect(() => {
    const body = ready && ref.current?.contentDocument?.body
    if (!body) return
    const watch = new ResizeObserver(() => setHeight(heightOf(body.ownerDocument)))
    watch.observe(body)
    return () => watch.disconnect()
  }, [ready])

  return (
    <section className="card-preview-side">
      <h3>{label}</h3>
      <iframe ref={ref} title={`${label} side`} sandbox="allow-same-origin" srcDoc={SHELL} style={{ height }} tabIndex={-1} onLoad={() => setReady(true)} />
      {rawMath && hasMath(html) && <p className="card-preview-note">The math shows as code here. Anki will draw it.</p>}
    </section>
  )
}

/** The cards of the line being written, as they will look in Anki. */
export default function CardPreview({ content, line, look, mediaDir, onClose }) {
  const [result, setResult] = useState(null)
  const [picked, setPicked] = useState({ key: '', index: 0 })

  useEffect(() => {
    let stale = false
    const timer = setTimeout(async () => {
      const r = await previewCard(content, line)
      if (!stale) setResult({ ...r, asked: line })
    }, 120)
    return () => { stale = true; clearTimeout(timer) }
  }, [content, line, look])

  const cards = result?.cards || []
  // A choice holds while the same line is being written.
  const key = `${result?.asked}`
  const index = Math.min(picked.key === key ? picked.index : result?.start || 0, Math.max(cards.length - 1, 0))
  const card = cards[index]
  const step = useCallback((by) => setPicked({ key, index: (index + by + cards.length) % cards.length }), [key, index, cards.length])

  return (
    <div className="links-panel card-preview">
      <div className="links-panel-head">
        <span className="links-panel-title">Card preview</span>
        <button className="links-panel-close" onClick={onClose} title="Close" aria-label="Close card preview">×</button>
      </div>
      <div className="links-panel-body">
        {card && (
          <div className="card-preview-which">
            <span>{card.label}{result.line !== result.asked ? ` · from line ${result.line + 1}` : ''}</span>
            {cards.length > 1 && (
              <>
                <button className="header-icon-btn" title="Previous card" aria-label="Previous card" onMouseDown={(e) => e.preventDefault()} onClick={() => step(-1)}><ChevronLeft size={15} /></button>
                <span className="card-preview-count">{index + 1} of {cards.length}</span>
                <button className="header-icon-btn" title="Next card" aria-label="Next card" onMouseDown={(e) => e.preventDefault()} onClick={() => step(1)}><ChevronRight size={15} /></button>
              </>
            )}
          </div>
        )}
        {card && <CardSide label="Question" html={card.question} css={card.css} night={result.night} mediaDir={mediaDir} />}
        {card && <CardSide label="Answer" html={card.answer} css={card.css} night={result.night} mediaDir={mediaDir} />}
        {result && !card && (
          <p className="card-preview-none">{result.error ? `The preview couldn’t be drawn: ${result.error}` : WHY[result.reason] || WHY.plain}</p>
        )}
      </div>
    </div>
  )
}

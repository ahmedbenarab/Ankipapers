import React, { useMemo } from 'react'
import { ChevronRight } from 'lucide-react'
import { listHeadings, headingPath } from '../outline'

/**
 * The headings the top of the page sits under, above the page in both views:
 * Paper > Section > Topic. Click one to go to it, or the paper's name to go to
 * the top. A paper without headings has no bar.
 */
export default function HeadingPath({ title, content, line, onGo }) {
  const headings = useMemo(() => listHeadings(content), [content])
  if (!headings.length) return null
  const path = headingPath(headings, line)
  const name = title || 'Untitled'
  // A paper that opens with its own name as a heading says it once.
  const crumbs = path[0]?.text === name ? path : [{ index: 0, level: 0, text: name }, ...path]
  return (
    <nav className="heading-path" aria-label="Where you are in this paper">
      {crumbs.map((h, i) => (
        <React.Fragment key={`${h.level}:${h.index}`}>
          {i > 0 && <ChevronRight size={12} aria-hidden="true" />}
          <button
            type="button"
            className={i === crumbs.length - 1 ? 'current' : ''}
            aria-current={i === crumbs.length - 1 ? 'location' : undefined}
            title={h.level ? `H${h.level} · ${h.text}` : `${h.text} (top of the paper)`}
            onClick={() => onGo(h.index)}
          >
            {h.text}
          </button>
        </React.Fragment>
      ))}
    </nav>
  )
}

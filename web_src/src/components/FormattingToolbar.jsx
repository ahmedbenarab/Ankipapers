import React from 'react'
import { Bold, Italic, Underline, Strikethrough, Subscript, Superscript, Code, Heading, Heading1, Heading2, Heading3, List, ListOrdered, Quote, Minus, Braces, Image, Plus, Sigma, Table2, Rows3, Columns3, Type } from 'lucide-react'
import ToolbarMenu from './ToolbarMenu'
import { BasicCardIcon, ReversibleCardIcon, SameClozeIcon, NextClozeIcon } from './CardIcons'

const MAIN_TEXT = [
  { action: 'bold', icon: Bold, label: 'Bold', keys: 'Ctrl+B' },
  { action: 'italic', icon: Italic, label: 'Italic', keys: 'Ctrl+I' },
  { action: 'underline', icon: Underline, label: 'Underline', keys: 'Ctrl+U' },
]
const MORE_TEXT = [
  { action: 'strikethrough', icon: Strikethrough, label: 'Strikethrough' },
  { action: 'subscript', icon: Subscript, label: 'Subscript', keys: 'Ctrl+5' },
  { action: 'superscript', icon: Superscript, label: 'Superscript', keys: 'Ctrl+6' },
  { action: 'inlineCode', icon: Code, label: 'Inline code' },
  { action: 'math', icon: Sigma, label: 'Inline math', keys: '$…$' },
]
const HEADINGS = [
  { action: 'h1', icon: Heading1, label: 'Heading 1', keys: '#' },
  { action: 'h2', icon: Heading2, label: 'Heading 2', keys: '##' },
  { action: 'h3', icon: Heading3, label: 'Heading 3', keys: '###' },
]
const LISTS = [
  { action: 'bullet', icon: List, label: 'Bullet list', keys: '-' },
  { action: 'numbered', icon: ListOrdered, label: 'Numbered list', keys: '1.' },
]
const INSERTS = [
  { action: 'insertImage', icon: Image, label: 'Image' },
  { action: 'insertTable', icon: Table2, label: 'Table' },
  { action: 'tableAddRow', icon: Rows3, label: 'Add a table row' },
  { action: 'tableAddColumn', icon: Columns3, label: 'Add a table column' },
  'sep',
  { action: 'blockquote', icon: Quote, label: 'Quote', keys: '>' },
  { action: 'codeBlock', icon: Braces, label: 'Code block', keys: '```' },
  { action: 'hr', icon: Minus, label: 'Divider', keys: '---' },
]
const CARDS = [
  { action: 'basicCard', icon: BasicCardIcon, title: 'Basic card (>>)', className: 'accent-green' },
  { action: 'reversibleCard', icon: ReversibleCardIcon, title: 'Reversible card (<>)', className: 'accent-blue' },
  { action: 'sameCloze', icon: SameClozeIcon, title: 'Cloze with the same number, hidden together on one card (Ctrl+Alt+Shift+C)', className: 'accent-pink' },
  { action: 'multiCloze', icon: NextClozeIcon, title: 'Cloze with the next number, on its own card (Ctrl+Shift+C)', className: 'accent-pink' },
]

/**
 * The writing tools of the toolbar: text, headings, lists and inserts, then the
 * ways to mark a card. `fold` 1 puts bold, italic and underline in the text menu,
 * 2 also headings and lists under +.
 */
export default function FormattingButtons({ onFormat, fold = 0 }) {
  const tight = fold >= 1
  const menu = (items) => items.map((it) => (it === 'sep' ? it : { ...it, run: () => onFormat(it.action) }))
  const button = ({ action, icon: Icon, title, className = '' }) => (
    <button
      key={action}
      className={`fmt-btn ${className}`}
      title={title}
      aria-label={title}
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onFormat(action)}
    >
      <Icon size={className ? undefined : 16} />
    </button>
  )
  return (
    <>
      <div className="tb-group">
        {!tight && MAIN_TEXT.map((b) => button({ ...b, title: `${b.label} (${b.keys})` }))}
        <ToolbarMenu icon={Type} title={tight ? 'Text style' : 'More text styles'} items={menu(tight ? [...MAIN_TEXT, 'sep', ...MORE_TEXT] : MORE_TEXT)} />
      </div>
      <div className="tb-group">
        {fold < 2 && <ToolbarMenu icon={Heading} title="Headings" items={menu(HEADINGS)} />}
        {fold < 2 && <ToolbarMenu icon={List} title="Lists" items={menu(LISTS)} />}
        <ToolbarMenu icon={Plus} title={fold < 2 ? 'Insert an image, table, quote or code' : 'Headings, lists and inserts'}
          items={menu(fold < 2 ? INSERTS : [...HEADINGS, 'sep', ...LISTS, 'sep', ...INSERTS])} />
      </div>
      <div className="tb-group tb-cards" role="group" aria-label="Mark a card">{CARDS.map(button)}</div>
    </>
  )
}

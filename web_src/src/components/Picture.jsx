import React, { useState } from 'react'
import { Captions, Code, Replace, SquareDashedMousePointer, Trash2 } from 'lucide-react'
import { resolveMediaSrc } from '../blockFormat'

const SIZES = [
  { width: 150, label: 'S', title: 'Small' },
  { width: 300, label: 'M', title: 'Medium' },
  { width: 500, label: 'L', title: 'Large' },
  { width: null, label: 'Auto', title: 'No set size' },
]

const hold = (e) => e.stopPropagation()

function CaptionInput({ caption, onDone }) {
  const [text, setText] = useState(caption)
  return (
    <input
      className="picture-caption-input"
      aria-label="Caption"
      placeholder="Write a caption"
      autoFocus
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => onDone(text)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return
        e.preventDefault()
        e.stopPropagation()
        onDone(e.key === 'Enter' ? text : null)
      }}
      onMouseDown={hold}
      onClick={hold}
      onPaste={hold}
      onContextMenu={hold}
    />
  )
}

/**
 * A picture on its own line, with its actions in a bar on it while the pointer
 * is over it or it is selected. `onAction(name, value)`: size, editCaption,
 * caption (null leaves it as it was), replace, source, delete, occlude and
 * openOcclusion.
 */
export default function Picture({ picture, mediaDir, canOcclude, occlusionCards = 0, captioning, onAction }) {
  const { caption, width, src } = picture
  const button = (name, Icon, title, text) => (
    <button type="button" className={`picture-btn is-${name}`} title={title} aria-label={title} onClick={() => onAction(name)}>
      <Icon size={14} />{text && <span>{text}</span>}
    </button>
  )
  return (
    <div className="block-image">
      <span className="block-image-frame">
        <img src={resolveMediaSrc(src, mediaDir)} alt={caption} style={{ maxWidth: `${width || 400}px` }} />
        <span className="picture-bar" role="toolbar" aria-label="Picture">
          {SIZES.map((s) => (
            <button key={s.label} type="button" title={s.title} aria-pressed={width === s.width}
              className={`picture-btn is-size${width === s.width ? ' is-active' : ''}`} onClick={() => onAction('size', s.width)}>
              {s.label}
            </button>
          ))}
          <span className="picture-bar-sep" />
          {canOcclude && button('occlude', SquareDashedMousePointer, 'Create image occlusion cards from this picture', 'Occlude')}
          {button('editCaption', Captions, caption ? 'Edit the caption' : 'Add a caption')}
          {button('replace', Replace, 'Replace the picture')}
          {button('source', Code, 'Show in Source view')}
          <span className="picture-bar-sep" />
          {button('delete', Trash2, 'Delete the picture')}
        </span>
        {occlusionCards > 0 && (
          <button
            type="button"
            className="io-badge"
            title={`${occlusionCards} image occlusion card${occlusionCards === 1 ? '' : 's'}. Click to edit them in Anki.`}
            onClick={() => onAction('openOcclusion')}
          >
            {occlusionCards}
          </button>
        )}
      </span>
      {captioning ? <CaptionInput caption={caption} onDone={(text) => onAction('caption', text)} />
        : caption && (
          <div className="block-image-caption">
            <span title="Click to edit the caption" onClick={(e) => { e.stopPropagation(); onAction('editCaption') }}>{caption}</span>
          </div>
        )}
    </div>
  )
}

import React, { useCallback, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import ActionMenu from './ActionMenu'

/** A toolbar button that opens a menu under it. `items` as in ActionMenu. */
export default function ToolbarMenu({ icon, title, items, chevron = true, active = false }) {
  const [at, setAt] = useState(null)
  const Icon = icon
  const close = useCallback(() => setAt(null), [])
  return (
    <>
      <button
        type="button"
        className={`tb-menu-btn${at ? ' open' : ''}${active ? ' active' : ''}`}
        title={title}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={!!at}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          // Opened from the keyboard (no click count), the menu takes the focus.
          setAt({ x: box.left, y: box.bottom + 4, keepFocus: e.detail > 0 })
        }}
      >
        <Icon size={16} />
        {chevron && <ChevronDown size={11} className="tb-chevron" />}
      </button>
      {at && (
        <ActionMenu
          {...at}
          label={title}
          onClose={close}
          items={items.map((it) => (it === 'sep' ? it : { ...it, run: () => { close(); it.run() } }))}
        />
      )}
    </>
  )
}

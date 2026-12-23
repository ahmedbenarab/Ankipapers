import React from 'react'
import { ArrowDown, ArrowUp, IndentDecrease, IndentIncrease, Pencil, Trash2 } from 'lucide-react'
import ActionMenu from './ActionMenu'

/** The actions for one heading of the Outline. `can` says which moves it has. */
export default function OutlineMenu({ x, y, level, can, onPick, onClose }) {
  const item = (action, icon, label, keys, enabled = true) => ({ icon, label, keys, disabled: !enabled, run: () => onPick(action) })
  return (
    <ActionMenu x={x} y={y} label="Section" onClose={onClose} items={[
      item('rename', Pencil, 'Rename', 'F2'),
      'sep',
      item('up', ArrowUp, 'Move section up', 'Alt+↑', can.up),
      item('down', ArrowDown, 'Move section down', 'Alt+↓', can.down),
      item('promote', IndentDecrease, level > 1 ? `Make it H${level - 1}` : 'Raise its level', 'Alt+←', can.promote),
      item('demote', IndentIncrease, level < 3 ? `Make it H${level + 1}, under the one above` : 'Lower its level', 'Alt+→', can.demote),
      'sep',
      { ...item('delete', Trash2, 'Delete section', 'Delete'), danger: true },
    ]} />
  )
}

import React from 'react'
import { X } from 'lucide-react'

/** A message in the bottom-right corner. With onClose it gets an x. */
export default function Toast({ message, type = 'success', onClose }) {
  return (
    <div className={`toast ${type} ${onClose ? 'closable' : ''}`} role={type === 'error' ? 'alert' : 'status'}>
      {type === 'success' ? '✅' : '❌'} {message}
      {onClose && (
        <button type="button" className="toast-close" aria-label="Close" title="Close" onClick={onClose}>
          <X size={14} />
        </button>
      )}
    </div>
  )
}

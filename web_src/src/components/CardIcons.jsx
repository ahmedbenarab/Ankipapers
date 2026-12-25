import React from 'react'

// The toolbar's card marks: one card outline, drawn like the Lucide icons
// beside it, with a mark in the card type's color (.card-icon-mark) for what
// it makes. The line is as thick as theirs at 16px, though the card is bigger.
function CardIcon({ size = 19, outline, children }) {
  return (
    <svg className="card-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {outline || <rect x="2.5" y="4.5" width="19" height="15" rx="3" />}
      {children}
    </svg>
  )
}

/** Question to answer. */
export const BasicCardIcon = (props) => (
  <CardIcon {...props}><path className="card-icon-mark" d="M7.5 12h9M13.3 8.8l3.2 3.2-3.2 3.2" /></CardIcon>
)

/** Both ways round. */
export const ReversibleCardIcon = (props) => (
  <CardIcon {...props}><path className="card-icon-mark" d="M7 10h10l-2.4-2.4M17 14H7l2.4 2.4" /></CardIcon>
)

/** A line of text, then one with a word hidden. */
export const ClozeCardIcon = (props) => (
  <CardIcon {...props}>
    <path d="M7 9.2h10M16.2 14.4h.8" />
    <rect className="card-icon-mark is-solid" x="6.9" y="13.3" width="6.2" height="2.2" rx="1.1" />
  </CardIcon>
)

/** The same, and one more. */
export const NextClozeIcon = (props) => (
  <CardIcon {...props} outline={<path d="M21.5 11V7.5a3 3 0 0 0-3-3h-13a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h7" />}>
    <path d="M7 9.2h10" />
    <rect className="card-icon-mark is-solid" x="6.9" y="13.3" width="4.2" height="2.2" rx="1.1" />
    <path className="card-icon-mark" d="M18.5 14.5v7M15 18h7" />
  </CardIcon>
)

/** The same, with the same number: hidden together with the last one. */
export const SameClozeIcon = (props) => (
  <CardIcon {...props} outline={<path d="M21.5 11V7.5a3 3 0 0 0-3-3h-13a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h7" />}>
    <path d="M7 9.2h10" />
    <rect className="card-icon-mark is-solid" x="6.9" y="13.3" width="4.2" height="2.2" rx="1.1" />
    <path className="card-icon-mark" d="M15 16.2h7M15 19.8h7" />
  </CardIcon>
)

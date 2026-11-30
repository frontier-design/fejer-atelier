// The panels' icons: 14px, drawn in a 1.2px line with round ends, in the colour of the text, to sit
// with the undo and redo arrows.

import type { ReactNode } from 'react';

function Icon({ children, flip = false }: { children: ReactNode; flip?: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
    >
      {children}
    </svg>
  );
}

/** a curved arrow turning back to the left (undo), or mirrored to the right (redo) */
export const HistoryIcon = ({ redo = false }: { redo?: boolean }) => (
  <Icon flip={redo}>
    <path d="M4.5 3 2 5.5 4.5 8" />
    <path d="M2 5.5h6.5a3.25 3.25 0 0 1 0 6.5H6" />
  </Icon>
);

/** a bin: remove */
export const TrashIcon = () => (
  <Icon>
    <path d="M2.5 3.75h9" />
    <path d="M5.5 3.75V2.5h3v1.25" />
    <path d="M3.75 3.75l.6 7.6a.8.8 0 0 0 .8.65h3.7a.8.8 0 0 0 .8-.65l.6-7.6" />
    <path d="M6 6v3.75M8 6v3.75" />
  </Icon>
);

/** two arrows closing in on the text between two bars: fit to the text */
export const FitIcon = () => (
  <Icon>
    <path d="M1.5 2.5v9M12.5 2.5v9" />
    <path d="M3.5 7h2M10.5 7h-2" />
    <path d="M4.5 5.25 6 7 4.5 8.75M9.5 5.25 8 7l1.5 1.75" />
  </Icon>
);

/** an open eye (shown), or the same struck through (hidden) */
export const EyeIcon = ({ off = false }: { off?: boolean }) => (
  <Icon>
    <path d="M1.25 7S3.25 3 7 3s5.75 4 5.75 4-2 4-5.75 4-5.75-4-5.75-4Z" />
    <circle cx="7" cy="7" r="1.75" />
    {off && <path d="M2 12 12 2" />}
  </Icon>
);

/** three columns between margins: the layout grid */
export const GridIcon = () => (
  <Icon>
    <rect x="1.75" y="2.25" width="10.5" height="9.5" rx="1" />
    <path d="M5.25 2.25v9.5M8.75 2.25v9.5" />
  </Icon>
);

/** a frame with a hill and a sun in it: a picture */
export const ImageIcon = () => (
  <Icon>
    <rect x="1.75" y="2.25" width="10.5" height="9.5" rx="1" />
    <path d="m1.75 10 3.25-3.25 2.5 2.5 1.75-1.75 3 3" />
    <circle cx="9.25" cy="5" r="1" />
  </Icon>
);

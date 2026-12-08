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

/** a picture filling its frame, shaded edge to edge: a background */
export const BackgroundIcon = () => (
  <Icon>
    <rect x="1.75" y="2.25" width="10.5" height="9.5" rx="1" fill="currentColor" fillOpacity="0.22" />
    <path d="m1.75 9.25 3-2.75 2.25 2 2-1.75 3.25 2.75" />
    <circle cx="9.5" cy="4.75" r="0.9" />
  </Icon>
);

/** half a circle filled: the type and line's colour, black or white */
export const InkIcon = ({ white = false }: { white?: boolean }) => (
  <Icon>
    <circle cx="7" cy="7" r="4.75" fill={white ? 'none' : 'currentColor'} />
  </Icon>
);

/** an arrow up out of a tray: upload */
export const UploadIcon = () => (
  <Icon>
    <path d="M7 9V2.25M4.5 4.75 7 2.25l2.5 2.5" />
    <path d="M2.25 8.75v2a1 1 0 0 0 1 1h7.5a1 1 0 0 0 1-1v-2" />
  </Icon>
);

/** a T: text */
export const TextIcon = () => (
  <Icon>
    <path d="M2.75 3h8.5M7 3v8.25M5.25 11.25h3.5" />
  </Icon>
);

/** a frame struck through: take the picture out */
export const ClearIcon = () => (
  <Icon>
    <rect x="1.75" y="2.25" width="10.5" height="9.5" rx="1" />
    <path d="M4 4.5l6 5M10 4.5l-6 5" />
  </Icon>
);

/** four corners pushed out to the edges: back to the whole page */
export const ResetIcon = () => (
  <Icon>
    <path d="M1.75 4.75v-3h3M9.25 1.75h3v3M12.25 9.25v3h-3M4.75 12.25h-3v-3" />
  </Icon>
);

/** lines of text, the top one ending in a hyphen: hyphenation */
export const HyphenIcon = () => (
  <Icon>
    <path d="M2 4h6.5M10.25 4h1.75M2 7h10M2 10h6" />
  </Icon>
);

/** an arrow down into a tray: save to a file */
export const SaveIcon = () => (
  <Icon>
    <path d="M7 2.25V9M4.5 6.5 7 9l2.5-2.5" />
    <path d="M2.25 8.75v2a1 1 0 0 0 1 1h7.5a1 1 0 0 0 1-1v-2" />
  </Icon>
);

/** an open folder: open a file */
export const OpenIcon = () => (
  <Icon>
    <path d="M1.75 11.25V3.25a1 1 0 0 1 1-1h2.5l1.25 1.5h4a1 1 0 0 1 1 1v1" />
    <path d="M1.75 11.25 3.5 6.25h9l-1.75 5H1.75Z" />
  </Icon>
);

/** a diagonal line at a weight, for choosing the brand line's: a hairline, regular or bold */
export const LineWeightIcon = ({ weight }: { weight: 'thin' | 'regular' | 'bold' }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
    <path d="M2.5 11.5 11.5 2.5" strokeWidth={weight === 'thin' ? 0.6 : weight === 'regular' ? 1.05 : 1.5} />
  </svg>
);

/** a triangle pointing right: play */
export const PlayIcon = () => (
  <Icon>
    <path d="M4.25 2.75v8.5L11 7 4.25 2.75Z" fill="currentColor" />
  </Icon>
);

/** two bars: pause */
export const PauseIcon = () => (
  <Icon>
    <path d="M4.75 3v8M9.25 3v8" strokeWidth="1.8" />
  </Icon>
);

/** two arrows chasing round: loop */
export const LoopIcon = () => (
  <Icon>
    <path d="M2.25 7.5V6a2.5 2.5 0 0 1 2.5-2.5h6.5M9.5 1.75l1.75 1.75L9.5 5.25" />
    <path d="M11.75 6.5V8a2.5 2.5 0 0 1-2.5 2.5h-6.5M4.5 12.25 2.75 10.5 4.5 8.75" />
  </Icon>
);

/** a diamond with a plus: add a keyframe */
export const KeyAddIcon = () => (
  <Icon>
    <path d="M6 1.75 10.25 6 6 10.25 1.75 6 6 1.75Z" />
    <path d="M11 9.25v3.5M9.25 11h3.5" />
  </Icon>
);

/** two sheets: copy */
export const CopyIcon = () => (
  <Icon>
    <rect x="4.75" y="4.75" width="7.5" height="7.5" rx="1" />
    <path d="M9.25 4.75V2.75a1 1 0 0 0-1-1h-5.5a1 1 0 0 0-1 1v5.5a1 1 0 0 0 1 1h2" />
  </Icon>
);

/** a cross: close */
export const CloseIcon = () => (
  <Icon>
    <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" />
  </Icon>
);

/** diamonds on a track: the animation timeline */
export const TimelineIcon = () => (
  <Icon>
    <path d="M1.75 10.5h10.5" />
    <path d="M4 4.25 5.75 6 4 7.75 2.25 6 4 4.25ZM10 4.25 11.75 6 10 7.75 8.25 6 10 4.25Z" />
  </Icon>
);

/** the layouts, as small pages in two colours, the ink and the paper: the picture's place filled in.
 * Feature: the picture at the top right; Wide: across the top; Full bleed: the whole page. The same
 * stroke as the panel's other icons, and about the size of the colour circles */
export const LayoutIcon = ({ kind }: { kind: 'feature' | 'wide' | 'pair' | 'bleed' }) => (
  <Icon>
    {kind === 'pair' && <path d="M2.25 1.5H11.75V8H6.5V5.5H2.25Z" fill="currentColor" stroke="none" />}
    {kind === 'feature' && <rect x="6.5" y="1.5" width="5" height="6" fill="currentColor" stroke="none" />}
    {kind === 'wide' && <rect x="2.25" y="1.5" width="9.5" height="6" fill="currentColor" stroke="none" />}
    <rect x="2.25" y="1.5" width="9.5" height="11" rx="1" fill={kind === 'bleed' ? 'currentColor' : 'none'} />
  </Icon>
);

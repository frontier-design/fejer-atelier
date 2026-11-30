// Our Vision's pinned stage, as one timeline. Times are in screens scrolled into the pin.
//   0. The card sits, its type in, for a stretch of reading (READ); the page snaps to its start and
//      holds there a while (see Web1's snap points).
//   1. The card grows out of the bottom-left corner until it covers the screen (COVER).
//   2. On that paper, 06 Momentum is currency comes in (the close).
//   3. The close makes room, like the philosophy does for 02 Approach: its line collapses and its
//      statement rides up, while the footer grows out of the screen's bottom-left corner below it —
//      the timelapse, half a screen tall, with the footer's type over it. Then the page ends.

/** screens the stage stays pinned; the page ends there */
export const VISION_SCREENS = 2.9;

/** the stretch at the start where the card just sits, to be read */
export const READ = 0.4;

/** the card growing over the screen */
export const COVER_FROM = READ;
export const COVER_TO = READ + 0.9;

/** where the close is shown whole, before it makes room (where the nav's Contact goes) */
export const CONTACT_AT = 1.5;

/** the close making room, and the footer growing in under it (as the philosophy's 4.9–5.7 and the
 * approach's 5.0–6.1) */
export const ROOM_FROM = 1.6;
export const ROOM_TO = 2.4;
export const FOOTER_FROM = 1.7;
export const FOOTER_TO = 2.8;

/** the share of the screen the footer takes */
export const FOOTER_SHARE = 0.5;
/** the gap between the close's statement and the footer (as the philosophy's gap to 02 Approach,
 * 30 of 1280) */
export const FOOTER_GAP = 30;

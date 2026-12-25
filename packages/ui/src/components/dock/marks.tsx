// What the dock's buttons, the corner button and the drawer share: a count, a
// connection's dot, the launcher's glyph and Surfacent's name.

import { cx } from "../../lib/cx"

/** A connection's state: "off" red, "waiting" yellow (up, nothing listening yet), "live" an agent listening. */
export type Indicator = "off" | "waiting" | "live"

/** A count on a dock button or the closed launcher: a badge. */
export function Badge({ count }: { count: number }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "pointer-events-none absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-chrome-accent px-1",
        "font-chrome text-[10px]/none font-semibold text-white tabular-nums",
        "shadow-[0_0_0_2px_var(--color-chrome-surface)] animate-[swatch-pop_300ms_cubic-bezier(0.34,1.2,0.64,1)]"
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  )
}

/** A connection's state as a dot: "off" red, "waiting" yellow, "live" an agent listening (its color, pulsing). */
export function StatusDot({ state, className }: { state: Indicator; className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "pointer-events-none absolute size-[7px] rounded-full shadow-[0_0_0_2px_var(--color-chrome-surface)]",
        state === "off" ? "bg-chrome-red" : state === "live" ? "bg-chrome-agent" : "bg-chrome-yellow",
        className
      )}
    >
      {state === "live" && <span className="absolute inset-0 animate-ping rounded-full bg-chrome-agent" />}
    </span>
  )
}

// Surfacent's S on the glyph's 24 grid: the line its bar follows (4 wide) and
// the face on top (1.5 wide), with corners of radius 3 on that line.
const LINE = "M19.5 4.5H9A3 3 0 0 0 6 7.5V9A3 3 0 0 0 9 12H15A3 3 0 0 1 18 15V16.5A3 3 0 0 1 15 19.5H4.5"
const FACE = "M18.25 4.5H9A3 3 0 0 0 6 7.5V9A3 3 0 0 0 9 12H15A3 3 0 0 1 18 15V16.5A3 3 0 0 1 15 19.5H5.75"
// The bevel between them: the facets that face up, lit from above, and those
// that face down, in shadow. They split each corner at 45° and miter the ends.
const LIT =
  "M19.5 2.5H9A5 5 0 0 0 5.464 3.964L6.348 4.848A3.75 3.75 0 0 1 9 3.75H18.25Z" +
  "M8.293 9.707A1 1 0 0 0 9 10H15A5 5 0 0 1 18.536 11.464L17.652 12.348A3.75 3.75 0 0 0 15 11.25H9A2.25 2.25 0 0 1 7.409 10.591Z" +
  "M15.707 17.207A1 1 0 0 1 15 17.5H4.5L5.75 18.75H15A2.25 2.25 0 0 0 16.591 18.091Z"
const SHADE =
  "M18.25 5.25H9A2.25 2.25 0 0 0 7.409 5.909L8.293 6.793A1 1 0 0 1 9 6.5H19.5Z" +
  "M6.348 11.652A3.75 3.75 0 0 0 9 12.75H15A2.25 2.25 0 0 1 16.591 13.409L15.707 14.293A1 1 0 0 0 15 14H9A5 5 0 0 1 5.464 12.536Z" +
  "M17.652 19.152A3.75 3.75 0 0 1 15 20.25H5.75L4.5 21.5H15A5 5 0 0 0 18.536 20.036Z"

/** The launcher's glyph: Surfacent's S, beveled and lit from above. It turns into an × as the toolbar opens. */
export function Glyph({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" data-open={open || undefined} className="dock-glyph size-6">
      <g className="dock-glyph-s">
        <path className="dock-glyph-side" d={LINE} strokeWidth="4" />
        <path className="dock-glyph-lit" d={LIT} />
        <path className="dock-glyph-shade" d={SHADE} />
        <path className="dock-glyph-face" d={FACE} strokeWidth="1.5" />
      </g>
      <path
        className="dock-glyph-x"
        d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

// SURFACENT in the S's letters: one line 2.5 wide with round ends, capitals
// 17.5 tall (their edges at 3.25 and 20.75) and corners of radius 3.
const WORD =
  "M14 4.5H5A3 3 0 0 0 2 7.5V9A3 3 0 0 0 5 12H11A3 3 0 0 1 14 15V16.5A3 3 0 0 1 11 19.5H2" +
  "M21.5 4.5V16.5A3 3 0 0 0 24.5 19.5H30.5A3 3 0 0 0 33.5 16.5V4.5" +
  "M42 19.5V7.5A3 3 0 0 1 45 4.5H51A3 3 0 0 1 54 7.5V9A3 3 0 0 1 51 12H42M51 12L54 19.5" +
  "M61.75 19.5V7.5A3 3 0 0 1 64.75 4.5H73.75M61.75 12H71.75" +
  "M79.75 19.5V7.5A3 3 0 0 1 82.75 4.5H88.75A3 3 0 0 1 91.75 7.5V19.5M79.75 12H91.75" +
  "M111.75 4.5H102.75A3 3 0 0 0 99.75 7.5V16.5A3 3 0 0 0 102.75 19.5H111.75" +
  "M130 4.5H121A3 3 0 0 0 118 7.5V16.5A3 3 0 0 0 121 19.5H130M118 12H128" +
  "M136.75 19.5V6.5A2 2 0 0 1 140.565 5.66L146.435 18.34A2 2 0 0 0 150.25 17.5V4.5" +
  "M156.75 4.5H168.75M162.75 4.5V19.5"

/** Surfacent's name in its own letters, as small as it stays legible: capitals 9px tall. */
export function Wordmark() {
  return (
    <svg viewBox="0.75 3.25 169.25 17.5" fill="none" role="img" aria-label="Surfacent" className="block h-[9px] w-[87px]">
      <path d={WORD} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}


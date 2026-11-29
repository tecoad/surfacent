// What the dock's buttons and the corner button share: a count, a connection's
// dot, and the launcher's glyph.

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

/** The launcher's glyph: two strokes that cross into an × as the toolbar opens. */
export function Glyph({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" data-open={open || undefined} className="dock-glyph size-6">
      <path className="dock-glyph-top" d="M5.5 9H14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path className="dock-glyph-bottom" d="M5.5 15H18.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle className="dock-glyph-dot" cx="17.5" cy="9" r="1.75" fill="currentColor" />
    </svg>
  )
}


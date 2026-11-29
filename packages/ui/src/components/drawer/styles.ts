import { cx } from "../../lib/cx"

/** A drawer's width: what a page beside a docked one gives up. */
export const DRAWER_WIDTH = 350

/** An icon button in a drawer's header or bars: 28px, a wash on hover, the accent while pressed. */
export const drawerIconButton = cx(
  "relative grid size-7 shrink-0 place-items-center rounded-md text-chrome-soft transition-[background-color,color] duration-150",
  "hov:bg-chrome-hover hov:text-chrome-text aria-pressed:text-chrome-accent",
  "disabled:pointer-events-none disabled:opacity-35",
  "outline-chrome-focus fv:outline-2 [&_svg]:size-4"
)

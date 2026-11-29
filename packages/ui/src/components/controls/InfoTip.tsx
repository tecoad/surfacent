import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { CircleAlert } from "lucide-react"
import type { ReactNode } from "react"
import { cx } from "../../lib/cx"

const content = cx(
  "ag-chrome z-50 max-w-56 rounded-lg bg-chrome-raised px-2.5 py-2 text-ag-xs font-light text-chrome-soft",
  "shadow-[0_2px_8px_rgb(0_0_0/0.3)] origin-(--transform-origin)",
  "transition-[opacity,scale] duration-[135ms] ease-[ease]",
  "data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0"
)

/**
 * A label whose description shows on hover over the label itself, after a
 * moment, and on focus: the label is the tooltip's trigger, a button its text
 * names, so the keyboard reaches the description too. Without one, just the
 * label.
 */
export function LabelTip({ text, help }: { text: string; help?: ReactNode }) {
  if (!help) return <span className="truncate">{text}</span>
  return (
    <Tooltip delay={500}>
      <TooltipTrigger className="cursor-help truncate rounded-sm text-left outline-chrome-focus fv:outline-2 fv:outline-offset-1">
        {text}
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6} collisionPadding={8} className={content}>
        {help}
      </TooltipContent>
    </Tooltip>
  )
}

/** Something to check, behind a red (!) beside the label it's about: it shows after a moment on hover, and on focus. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip delay={500}>
      <TooltipTrigger
        aria-label={label}
        className={cx(
          "-my-1 grid size-5 shrink-0 place-items-center rounded-full transition-colors duration-150",
          "text-chrome-red/80 hov:text-chrome-red outline-chrome-focus fv:outline-2 fv:outline-offset-1"
        )}
      >
        <CircleAlert aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent
        side="top"
        sideOffset={6}
        collisionPadding={8}
        className={cx(
          "ag-chrome z-50 max-w-56 rounded-lg bg-chrome-raised px-2.5 py-2 text-ag-xs font-light text-chrome-soft",
          "shadow-[0_2px_8px_rgb(0_0_0/0.3)] origin-(--transform-origin)",
          "transition-[opacity,scale] duration-[135ms] ease-[ease]",
          "data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0"
        )}
      >
        {children}
      </TooltipContent>
    </Tooltip>
  )
}

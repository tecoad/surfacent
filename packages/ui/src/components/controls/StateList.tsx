import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@ui-sdk/react/accordion"
import { ChevronRight, X } from "lucide-react"
import type { ReactNode } from "react"
import { cx } from "../../lib/cx"
import { iconButtonClass } from "../panel/styles"

export type StateListItem = {
  value: string
  label: string
  /** What it changes, in a few words ("Up · Red"), or what shows when it changes nothing. */
  summary: string
  /** Whether it changes anything: its summary shows brighter. */
  changes: boolean
  /** Changed from the source: the label shows in blue. */
  modified?: boolean
}

/**
 * States an element responds to, one row each: its name and a summary of what
 * it changes. A row opens (one at a time) to show its controls, and its × takes
 * the state away. The pointer reports the row it's over, to preview it.
 */
export function StateList({
  label,
  items,
  open,
  onOpenChange,
  renderPanel,
  onRemove,
  onItemHover,
}: {
  label: string
  items: StateListItem[]
  /** The row open, or null. */
  open: string | null
  onOpenChange: (value: string | null) => void
  /** An open row's controls. */
  renderPanel: (value: string) => ReactNode
  onRemove: (value: string) => void
  /** The row under the pointer, then null when it leaves the list. */
  onItemHover?: (value: string | null) => void
}) {
  return (
    <Accordion
      aria-label={label}
      value={open ? [open] : []}
      onValueChange={(next) => onOpenChange((next as string[]).find((value) => value !== open) ?? null)}
      onMouseOut={
        onItemHover &&
        ((event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onItemHover(null)
        })
      }
      className="flex flex-col"
    >
      {items.map((item) => (
        <AccordionItem key={item.value} value={item.value} className="[&+&]:border-t [&+&]:border-chrome-divider">
          <AccordionHeader className="m-0 flex items-center gap-1" onMouseOver={onItemHover && (() => onItemHover(item.value))}>
            <AccordionTrigger
              aria-label={`${item.label}: ${item.summary}`}
              className={cx(
                "group flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md text-left font-chrome text-ag-sm",
                "outline-chrome-focus fv:outline-2 fv:outline-offset-2"
              )}
            >
              <span
                className={cx(
                  "shrink-0 font-medium transition-colors duration-150",
                  item.modified ? "text-chrome-accent" : "text-chrome-soft group-hov:text-chrome-text"
                )}
              >
                {item.label}
              </span>
              <span className={cx("min-w-0 flex-1 truncate text-ag-xs", item.changes ? "text-chrome-muted" : "text-chrome-ghost")}>
                {item.summary}
              </span>
              <ChevronRight
                aria-hidden="true"
                absoluteStrokeWidth
                strokeWidth={1.5}
                className="size-3.5 shrink-0 text-chrome-faint transition-[rotate,color] duration-250 ease-out-expo group-hov:text-chrome-text group-data-open:rotate-90"
              />
            </AccordionTrigger>
            <button type="button" aria-label={`Remove ${item.label.toLowerCase()}`} onClick={() => onRemove(item.value)} className={cx(iconButtonClass, "size-5")}>
              <X aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="size-3" />
            </button>
          </AccordionHeader>
          <AccordionPanel className="h-(--accordion-panel-height) overflow-hidden transition-[height] duration-300 ease-out-expo data-starting-style:h-0 data-ending-style:h-0 motion-reduce:transition-none">
            <div className="flex flex-col gap-1.5 pt-0.5 pb-2.5">{renderPanel(item.value)}</div>
          </AccordionPanel>
        </AccordionItem>
      ))}
    </Accordion>
  )
}

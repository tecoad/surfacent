import { Minus, Plus } from "lucide-react"
import { cx } from "../../lib/cx"
import { ResetButton } from "../panel/ResetButton"
import { RollingText } from "../panel/RollingText"
import { labelBase, rowClass } from "../panel/styles"

const stepButton = cx(
  "grid size-6 place-items-center rounded-md bg-chrome-control text-chrome-soft transition-[background-color,color] duration-150",
  "not-disabled:hov:text-chrome-text disabled:cursor-not-allowed disabled:opacity-35",
  "outline-chrome-focus fv:outline-2 fv:outline-offset-2"
)

/**
 * Steps through a short scale with − and + (a surface's steps): the label on
 * the left, the value between the buttons, each button off at its end.
 */
export function StepperRow({
  label,
  items,
  index,
  onIndexChange,
  modified,
  onReset,
}: {
  label: string
  /** The scale's labels, in order. */
  items: string[]
  /** Where on the scale it is. */
  index: number
  onIndexChange: (index: number) => void
  /** Changed from what's saved or in source: the label turns blue. */
  modified?: boolean
  /** Back to the saved or source value: a reset icon beside the label while it's modified. */
  onReset?: () => void
}) {
  const name = label.toLowerCase()
  return (
    <div className={rowClass}>
      <span className={cx(labelBase, modified ? "text-chrome-accent" : "text-chrome-muted")}>
        {label}
        {modified && onReset && <ResetButton label={label} onReset={onReset} />}
      </span>
      <div role="group" aria-label={label} className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`Fewer ${name}`}
          disabled={index <= 0}
          onClick={() => onIndexChange(index - 1)}
          className={stepButton}
        >
          <Minus aria-hidden="true" className="size-3.5" />
        </button>
        <span aria-live="polite" className="min-w-6 text-center font-chrome text-ag font-medium text-chrome-text tabular-nums">
          <span className="sr-only">{`${label}, `}</span>
          <RollingText value={items[index] ?? ""} />
        </span>
        <button
          type="button"
          aria-label={`More ${name}`}
          disabled={index >= items.length - 1}
          onClick={() => onIndexChange(index + 1)}
          className={stepButton}
        >
          <Plus aria-hidden="true" className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

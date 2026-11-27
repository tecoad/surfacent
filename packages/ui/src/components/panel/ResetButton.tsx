import { RotateCcw } from "lucide-react"
import { cx } from "../../lib/cx"

/**
 * Beside a modified label: back to the saved or source value. Shows while the value is modified.
 */
export function ResetButton({ label, onReset }: { label: string; onReset: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Reset ${label.toLowerCase()}`}
      title="Reset"
      onClick={onReset}
      className={cx(
        "grid size-4 shrink-0 place-items-center rounded-sm text-chrome-muted outline-chrome-focus transition-colors duration-150",
        "fv:outline-2 hov:text-chrome-soft",
      )}
    >
      <RotateCcw aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="size-3" />
    </button>
  )
}

import { Switch } from "@ui-sdk/react/switch"
import type { ReactNode } from "react"
import { cx } from "../../lib/cx"
import { ResetButton } from "../panel/ResetButton"
import { SwitchTrack } from "../panel/rows"
import { labelBase, rowClass, rowControlClass } from "../panel/styles"
import { LabelTip } from "./InfoTip"

/**
 * A setting that's on or off: the label on the left (it shows the
 * description after half a second, on hover and keyboard focus), the switch
 * on the right. A ui-sdk Switch.
 */
export function ToggleRow({
  label,
  help,
  checked,
  onCheckedChange,
  disabled,
  modified,
  onReset,
}: {
  label: string
  help?: ReactNode
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
  /** Changed from what's saved or in source: the label turns blue. */
  modified?: boolean
  /** Back to the saved or source value: a reset icon beside the label while it's modified. */
  onReset?: () => void
}) {
  return (
    <div className={rowClass}>
      <span className={cx(labelBase, disabled ? "text-chrome-ghost" : modified ? "text-chrome-accent" : "text-chrome-muted")}>
        <LabelTip text={label} help={help} />
        {modified && onReset && <ResetButton label={label} onReset={onReset} />}
      </span>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-label={label}
        className={cx(rowControlClass, "pr-0.5 pl-0.5")}
      >
        {(state) => <SwitchTrack checked={state.checked} />}
      </Switch>
    </div>
  )
}

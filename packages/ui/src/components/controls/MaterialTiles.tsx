import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle"
import { cx } from "../../lib/cx"

/** How a value paints the element, read from the page. */
export type MaterialPaint = {
  /** Its fill; null where it paints none (no value), drawn as a dashed outline. */
  fill: string | null
  /** What it draws inside its box: its line, its top light, a recess's shade. */
  shadow: string
  /** It casts a shadow outside its box: it floats over the plane. */
  lifted: boolean
}

export type MaterialTile = { value: string; label: string; paint: MaterialPaint }

/**
 * Values that paint an element's material, one picked: each a card on a tilted
 * plane, the plane painted like what the element sits on and the card the way
 * that value paints the element there. A lifted card floats over its shadow,
 * an unpainted one hovers as an outline, and the pointer raises them a little
 * more. One tab stop, arrows move; the pointer reports what it's over.
 */
export function MaterialTiles({
  label,
  plane,
  items,
  value,
  onValueChange,
  onItemHover,
}: {
  label: string
  /** What the element sits on, as a CSS color. */
  plane: string
  items: MaterialTile[]
  value: string
  onValueChange: (value: string) => void
  /** The tile under the pointer, then null when it leaves. */
  onItemHover?: (value: string | null) => void
}) {
  return (
    <ToggleGroup
      aria-label={label}
      value={[value]}
      onValueChange={(next) => {
        const picked = (next as string[]).find((item) => item !== value)
        if (picked) onValueChange(picked)
      }}
      onMouseOut={
        onItemHover &&
        ((event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onItemHover(null)
        })
      }
      className="flex gap-1"
    >
      {items.map(({ value: item, label: name, paint }) => (
        <Toggle
          key={item}
          value={item}
          aria-label={name}
          onMouseOver={onItemHover ? () => onItemHover(item) : undefined}
          className={cx(
            "group flex h-[62px] min-w-0 flex-1 flex-col items-center gap-0.5 rounded-md bg-chrome-control pt-1 pb-[5px] font-chrome",
            "text-chrome-muted transition-[background-color,color] duration-150",
            "hov:bg-chrome-hover hov:text-chrome-soft data-pressed:bg-chrome-selected data-pressed:text-chrome-text",
            "outline-chrome-focus fv:outline-2 fv:outline-offset-2"
          )}
        >
          <span aria-hidden="true" className="block h-[38px] w-11 perspective-[160px]">
            {/* The plane: what the element sits on, tilted. */}
            <span
              className="relative mx-auto mt-2 block size-[22px] rotate-x-[58deg] rotate-z-45 rounded-[3px] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)] transform-3d"
              style={{ background: plane }}
            >
              {paint.lifted && (
                <span className="absolute top-[5px] left-[5px] size-3 translate-z-[0.1px] rounded-[2px] bg-black opacity-75 blur-[1.5px] transition-[opacity,filter] duration-300 group-hov:opacity-55 group-hov:blur-[2.5px]" />
              )}
              <span
                className={cx(
                  "absolute top-[5px] left-[5px] box-border size-3 rounded-[2px]",
                  "transition-[translate,background-color,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]",
                  paint.fill === null
                    ? "translate-z-[5px] border border-dashed border-white/55 group-hov:translate-z-[7px] group-hov:border-white/80"
                    : paint.lifted
                      ? "translate-z-[6px] group-hov:translate-z-[10px]"
                      : "translate-z-[0.3px]"
                )}
                style={{ background: paint.fill ?? "transparent", boxShadow: paint.shadow }}
              />
            </span>
          </span>
          <span className="text-ag-2xs">{name}</span>
        </Toggle>
      ))}
    </ToggleGroup>
  )
}

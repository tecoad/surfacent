import { ChevronDown, Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";

// The parts the drafts repeat, before they're Base UI's. Each names the primitive
// it stands for in data-part (Anatomy labels it), takes no paint (data-blank on
// what will take one, as in the composer) and has the model's heights: a control
// is h-(--density-control), a mark inside one is sized like an icon.

type Children = { children: ReactNode };

/** A team, a player or a person: Avatar with its fallback, a mark sized by `className`. */
export function Avatar({ children, className = "size-8" }: Children & { className?: string }) {
  return (
    <span data-part="Avatar" data-blank className={`grid shrink-0 place-items-center text-xs font-medium tabular-nums ${className}`}>
      {children}
    </span>
  );
}

/** A small label in a row: a record, "Last used", an outcome. */
export function Badge({ children }: Children) {
  return (
    <span data-part="Badge" data-blank data-text="caption" className="inline-flex shrink-0 items-center px-1.5 tabular-nums">
      {children}
    </span>
  );
}

/** Button, a control: a price to buy or an action. */
export function Button({ children, className = "" }: Children & { className?: string }) {
  return (
    <button type="button" data-part="Button" data-blank className={`flex h-(--density-control) items-center justify-center gap-2 px-(--density-inset) whitespace-nowrap tabular-nums ${className}`}>
      {children}
    </button>
  );
}

/** Button with only an icon: square, the control's height. */
export function IconButton({ children, label }: Children & { label: string }) {
  return (
    <button type="button" aria-label={label} data-part="Button" data-blank className="grid size-(--density-control) shrink-0 place-items-center">
      {children}
    </button>
  );
}

/** Meter: a track and the price's share of it, the odds bar under a name. */
export function Meter({ value, label, className = "" }: { value: number; label: string; className?: string }) {
  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuenow={Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      data-part="Meter"
      data-blank
      className={`block h-1 ${className}`}
    >
      <span data-blank className="block h-full" style={{ width: `${value * 100}%` }} />
    </span>
  );
}

/** NumberField: its group, − and + around the value. */
export function Stepper({ value, label }: { value: string; label: string }) {
  return (
    <div role="group" aria-label={label} data-part="NumberField" data-blank className="flex h-(--density-control) w-36 shrink-0 items-center">
      <button type="button" aria-label={`Less ${label.toLowerCase()}`} data-blank className="grid aspect-square h-full place-items-center">
        <Minus aria-hidden="true" className="size-4" />
      </button>
      <input aria-label={label} defaultValue={value} inputMode="decimal" className="w-full min-w-0 bg-transparent text-center tabular-nums outline-none" />
      <button type="button" aria-label={`More ${label.toLowerCase()}`} data-blank className="grid aspect-square h-full place-items-center">
        <Plus aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

/** Select's trigger: the value and a chevron; the list is its popup. */
export function SelectTrigger({ children, className = "" }: Children & { className?: string }) {
  return (
    <button type="button" aria-haspopup="listbox" data-part="Select" data-blank className={`flex h-(--density-control) shrink-0 items-center gap-1.5 px-(--density-inset) ${className}`}>
      {children}
      <ChevronDown aria-hidden="true" className="size-4" />
    </button>
  );
}

/** ToggleGroup: a few options side by side, one pressed. Its toggles divide it (h-full). */
export function Segmented({ items, label, pressed = 0, className = "" }: { items: string[]; label: string; pressed?: number; className?: string }) {
  return (
    <div role="group" aria-label={label} data-part="ToggleGroup" data-blank className={`flex h-(--density-control) shrink-0 p-0.5 ${className}`}>
      {items.map((item, index) => (
        <button key={item} type="button" aria-pressed={index === pressed} data-blank className="h-full flex-1 px-(--density-inset) tabular-nums">
          {item}
        </button>
      ))}
    </div>
  );
}

/** Separator: a line across the card, dashed where the print dashes it. Its color is the surface's hairline. */
export function Rule({ dashed = false }: { dashed?: boolean }) {
  return <div role="separator" data-part="Separator" className={`border-t ${dashed ? "border-dashed" : ""}`} />;
}

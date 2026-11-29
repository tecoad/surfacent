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

/** Switch: its track and thumb, on or off (the thumb follows aria-checked); locked on, it's disabled. Its row is its label. */
export function Switch({ label, checked, disabled = false }: { label: string; checked: boolean; disabled?: boolean }) {
  return (
    <label className="flex h-(--density-control) items-center justify-between gap-3">
      {label}
      <button type="button" role="switch" aria-checked={checked} disabled={disabled} data-part="Switch" data-blank className="flex h-6 w-10 shrink-0 p-0.5 disabled:opacity-50">
        <span data-blank className="aspect-square h-full in-aria-checked:translate-x-4" />
      </button>
    </label>
  );
}

/** Input: the field in its box, a control, with an icon before it and what follows it inside (a mark-sized button). `className` places it: flex-1 in a row. */
export function Input({ label, placeholder, defaultValue, icon, className = "", children }: { label: string; placeholder?: string; defaultValue?: string; icon?: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <div data-part="Input" data-blank className={`flex h-(--density-control) min-w-0 shrink-0 items-center gap-2 px-(--density-inset) ${className}`}>
      {icon}
      <input aria-label={label} placeholder={placeholder} defaultValue={defaultValue} className="h-full w-full min-w-0 bg-transparent outline-none" />
      {children}
    </div>
  );
}

/** An Accordion item: its trigger (the title, what it holds when closed, a chevron) and, open, its panel, which can take the card's room (`grows`). */
export function Disclosure({ title, open = false, grows = false, summary, children }: { title: string; open?: boolean; grows?: boolean; summary?: ReactNode; children?: ReactNode }) {
  return (
    <div data-blank className={`flex min-h-0 flex-col ${grows ? "flex-1" : ""}`}>
      <button type="button" aria-expanded={open} className="flex h-(--density-control) items-center gap-3 px-(--density-inset) text-left">
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {!open && summary}
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 in-aria-expanded:rotate-180" />
      </button>
      {open && <div className="flex min-h-0 flex-1 flex-col gap-2 px-(--density-inset) pb-(--density-inset)">{children}</div>}
    </div>
  );
}

/** Chips: a ToggleGroup of separate toggles, one pressed at most, in a row that scrolls to the card's edges. */
export function Chips({ items, label, pressed = -1 }: { items: readonly string[]; label: string; pressed?: number }) {
  return (
    <div role="group" aria-label={label} data-part="ToggleGroup" className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
      {items.map((item, index) => (
        <button key={item} type="button" aria-pressed={index === pressed} data-blank className="h-(--density-control) shrink-0 px-(--density-inset)">
          {item}
        </button>
      ))}
    </div>
  );
}

/** A small line chart: the values left to right over `domain` (theirs by default), stretched to its box. Unpainted, the line is the ink. */
export function Sparkline({ values, domain, className = "" }: { values: readonly number[]; domain?: [number, number]; className?: string }) {
  const [low, high] = domain ?? [Math.min(...values), Math.max(...values)];
  const span = high - low || 1;
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${100 - ((value - low) / span) * 100}`).join(" ");
  return (
    // The line is laid over its box, so the box is as tall as it's given and no taller.
    <div data-part="Chart" className={`relative ${className}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
        <polyline points={points} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

/**
 * A ScrollArea that grows: at the card's own height it shows `least` (what it
 * takes, measured from a copy kept out of sight), and given more room, more of
 * `all`, which scrolls past that. It never gets less than `least`, so nothing
 * spills out of the card. `from` is where it starts: the top, or the bottom
 * for what's read upward (a chat, the asks), its items newest first.
 */
export function Growing({ least, all, label, from = "top" }: { least: ReactNode; all: ReactNode; label: string; from?: "top" | "bottom" }) {
  return (
    <div className="grid flex-1">
      <div aria-hidden="true" inert className={`invisible col-start-1 row-start-1 flex ${from === "bottom" ? "flex-col-reverse" : "flex-col"}`}>
        {least}
      </div>
      <div
        role="region"
        aria-label={label}
        data-part="ScrollArea"
        className={`col-start-1 row-start-1 flex h-0 min-h-full overflow-y-auto [scrollbar-width:none] ${from === "bottom" ? "flex-col-reverse" : "flex-col"}`}
      >
        {all}
      </div>
    </div>
  );
}

import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@ui-sdk/react/accordion";
import { AvatarFallback, AvatarImage, Avatar as AvatarRoot } from "@ui-sdk/react/avatar";
import { Button as ButtonRoot } from "@ui-sdk/react/button";
import { InputClear, Input as InputField, InputGroup } from "@ui-sdk/react/input";
import { Menu, MenuContent, MenuItem, MenuItemIndicator, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from "@ui-sdk/react/menu";
import { MeterIndicator, Meter as MeterRoot, MeterTrack } from "@ui-sdk/react/meter";
import { NumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement } from "@ui-sdk/react/number-input";
import { ScrollArea, ScrollAreaContent, ScrollAreaScrollbar, ScrollAreaViewport } from "@ui-sdk/react/scroll-area";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { SelectContent, SelectItem, SelectItemIndicator, Select as SelectRoot, SelectTrigger, SelectValue } from "@ui-sdk/react/select";
import { Separator } from "@ui-sdk/react/separator";
import { Switch as SwitchRoot, SwitchThumb } from "@ui-sdk/react/switch";
import { TabsIndicator, TabsList, Tabs as TabsRoot, TabsTab } from "@ui-sdk/react/tabs";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { Check, ChevronDown, ChevronRight, CircleX, Ellipsis, Minus, Plus } from "lucide-react";
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";

// The parts the cards share, each a ui-sdk component (its keys, focus and
// ARIA) with its intents written once: what it paints in Surfaced. Each names
// the primitive it is in data-part (Anatomy labels it) and marks with
// data-blank what Wireframe outlines. Heights follow the model: a control is
// h-(--density-control) with px-(--density-inset) inside, a part that divides
// one is h-full, a mark inside one is sized like an icon. Every shape is
// concentric with the one it sits in: its radius is that shape's less the
// padding between them, down to corner-min of it, so radii nest as the card
// does; only what's round by nature is a pill (an avatar, a radio's dot). A
// wrapper that pads between two shapes takes concentric too, or its padding
// doesn't count. States are prefixes in the attributes: moves for interaction
// (hover:up active:down), a position or a color behind the state's variant for
// selection (data-checked:raised).

type Children = { children: ReactNode };

/** A choice in a list: its value, what it reads, what it shows beside that, and its icon. */
type Option = { value: string; label: string; detail?: string; icon?: ReactNode };

type Align = "start" | "center" | "end";

/**
 * How a popup lines up with its trigger: by the side of the card the trigger
 * sits on, so it opens over the card. A trigger on the card's right opens its
 * popup leftward from its end, one on the left rightward from its start, one
 * in the middle centered. Worked out as it opens, where the trigger is then.
 */
function useCardAlign<T extends HTMLElement>() {
  const trigger = useRef<T>(null);
  const [align, setAlign] = useState<Align>("start");
  const onOpenChange = (open: boolean) => {
    const card = trigger.current?.closest("article");
    if (!open || !trigger.current || !card) return;
    const box = card.getBoundingClientRect();
    const at = trigger.current.getBoundingClientRect();
    const middle = (at.left + at.right) / 2 - box.left;
    setAlign(middle < box.width / 3 ? "start" : middle > (box.width * 2) / 3 ? "end" : "center");
  };
  return { trigger, align, onOpenChange };
}

/** The card: a surface a step above the board, or where `surface` says, rounded at the page's radius, or as `corner` says. `part` names it in Anatomy: a card, or the dialog it stands for; `material` is what it's made of. */
export function Card({ children, className = "", part = "Card", surface = "raised", material, corner = "1" }: Children & { className?: string; part?: string; surface?: "raised" | "sunken"; material?: string; corner?: string }) {
  return (
    <article data-part={part} data-blank data-surface={surface} data-material={material} data-corner={corner} className={className}>
      {children}
    </article>
  );
}

/**
 * A person or a market: Avatar, round and sunk into what it sits on, with its
 * picture (`src`, a portrait cut out of its background so the avatar's fill
 * shows through) or, until one loads, what stands in for it (a mark,
 * initials). `color` makes it of a color, like a party's; `corner` squares it
 off, like a candidate's portrait (Polymarket rounds only people's faces
 whole). `className` sizes it.
 */
export function Avatar({ children, src, alt = "", color, corner = "pill", className = "size-8" }: { children?: ReactNode; src?: string; alt?: string; color?: string; corner?: string; className?: string }) {
  return (
    <AvatarRoot data-part="Avatar" data-blank data-surface="sunken" data-color={color} data-corner={corner} className={`@container grid shrink-0 place-items-center overflow-hidden ${className}`}>
      {src && <AvatarImage src={src} alt={alt} className="col-start-1 row-start-1 size-full object-cover" />}
      <AvatarFallback className="col-start-1 row-start-1 text-[40cqi] leading-none font-medium tabular-nums">{children}</AvatarFallback>
    </AvatarRoot>
  );
}

/**
 * A team's mark: Logo, its helmet on its own, with no frame (a circle makes a
 * helmet small). Beside the team's name it says nothing more, so it's hidden
 * from assistive tech; in the structure modes it's the box it takes.
 * `className` sizes it.
 */
export function Logo({ src, className = "size-7" }: { src: string; className?: string }) {
  return (
    <span data-part="Logo" data-blank className={`grid shrink-0 place-items-center ${className}`}>
      <img src={src} alt="" className="size-full object-contain" />
    </span>
  );
}

/** Live: a red dot that pings while motion is on. */
export function LiveDot() {
  return (
    <span aria-hidden="true" data-color="red" className="relative flex size-1.5 shrink-0">
      <span data-corner="pill" className="absolute inset-0 bg-current opacity-75 motion-safe:animate-ping" />
      <span data-corner="pill" className="relative size-1.5 bg-current" />
    </span>
  );
}

/**
 * A small label (a record, "Last used", WATCH): outlined on what it sits on,
 * or sunk into it as `surface` says, a caption; `color` dyes it, `className`
 * sets its face (`condensed`, where Polymarket's is).
 */
export function Badge({ children, color, surface = "flat", className = "" }: Children & { color?: string; surface?: "flat" | "sunken" | "raised"; className?: string }) {
  return (
    <span data-part="Badge" data-blank data-surface={surface} data-color={color} data-corner="concentric" data-text="caption" className={`inline-flex h-5 shrink-0 items-center gap-1 px-1.5 tabular-nums ${className}`}>
      {children}
    </span>
  );
}

/**
 * How a button stands out, each token whole so it gets its CSS: outlined at
 * rest, a ghost (a close, a text action), raised (a sign-in provider's, a
 * deposit's presets) or sunken (the order book's).
 */
const STANDS = {
  outline: "flat hover:up active:down",
  ghost: "hover:up active:down",
  raised: "raised hover:up active:down",
  sunken: "sunken hover:up active:down",
} as const;

type Stand = keyof typeof STANDS;

/**
 * Button: an action, outlined at rest or as `variant` says, rising when
 * pointed at and pressed in. `color` dyes it: a ghost's is its text, and its
 * fill while it moves. `material` is what it's made of where it floats over
 * something. `corner` gives it a radius of its own where Polymarket's size has
 * one (its xsmall's 10px is `0.5`); disabled, it fades and takes no pointer.
 */
export function Button({
  children,
  variant = "outline",
  color,
  material,
  corner = "concentric",
  disabled = false,
  onClick,
  className = "",
}: Children & {
  variant?: Stand;
  color?: string;
  material?: string;
  corner?: string;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <ButtonRoot
      onClick={onClick}
      disabled={disabled}
      data-part="Button"
      data-blank
      data-surface={STANDS[variant]}
      data-color={color}
      data-material={material}
      data-corner={corner}
      className={`flex h-(--density-control) items-center justify-center gap-2 px-(--density-inset) whitespace-nowrap tabular-nums disabled:pointer-events-none disabled:opacity-60 ${className}`}
    >
      {children}
    </ButtonRoot>
  );
}

/** The card's one call to action: a Button filled with the accent, or the `color` its side takes (`blue`, with a prefix for the other side). `material` is what it's made of. `corner` gives it a radius of its own, like Polymarket's large one. */
export function PrimaryButton({ children, color = "accent", material, corner = "concentric", className = "" }: Children & { color?: string; material?: string; corner?: string; className?: string }) {
  return (
    <ButtonRoot
      data-part="Button"
      data-blank
      data-surface="raised hover:up active:down"
      data-color={color}
      data-material={material}
      data-corner={corner}
      className={`flex h-(--density-control) items-center justify-center gap-2 px-(--density-inset) font-medium whitespace-nowrap tabular-nums ${className}`}
    >
      {children}
    </ButtonRoot>
  );
}

/**
 * The prices to buy in a card: a ToggleGroup, one chosen at most, which the
 * arrows move between. `orientation` is the way they're laid out.
 */
export function Prices({ children, label, orientation = "vertical", className = "" }: Children & { label: string; orientation?: "horizontal" | "vertical"; className?: string }) {
  return (
    <ToggleGroup aria-label={label} orientation={orientation} data-part="ToggleGroup" className={className}>
      {children}
    </ToggleGroup>
  );
}

/**
 * The color a chosen price takes, by the hue of what it buys (a team's, a
 * party's, a series'). Each token is written out whole: one put together in
 * code gets no CSS.
 */
const CHOSEN: Record<string, string> = {
  accent: "data-pressed:accent",
  amber: "data-pressed:amber",
  blue: "data-pressed:blue",
  green: "data-pressed:green",
  indigo: "data-pressed:indigo",
  red: "data-pressed:red",
  teal: "data-pressed:teal",
};

/** A price to buy: a Toggle in Prices, outlined at rest; the chosen one is filled in the `hue` of what it buys. `label` says what it buys; `surface` is where it stands and how it moves, `material` and `corner` as Button's. */
export function Price({ children, value, label, hue, surface = "flat hover:up active:down data-pressed:raised", material, corner = "concentric", className = "" }: Children & { value: string; label: string; hue: string; surface?: string; material?: string; corner?: string; className?: string }) {
  return (
    <Toggle
      value={value}
      aria-label={label}
      data-part="Button"
      data-blank
      data-surface={surface}
      data-color={CHOSEN[hue]}
      data-material={material}
      data-corner={corner}
      className={`flex h-(--density-control) items-center justify-center gap-2 px-(--density-inset) font-medium whitespace-nowrap tabular-nums ${className}`}
    >
      {children}
    </Toggle>
  );
}

/** Button with only an icon: square, the control's height, outlined like Button (so its edge lines up with what's beside it), or as `variant` says, made of `material` where it floats over something; `corner` as Button's. */
export function IconButton({ children, label, variant = "outline", material, corner = "concentric" }: Children & { label: string; variant?: Stand; material?: string; corner?: string }) {
  return (
    <ButtonRoot aria-label={label} data-part="Button" data-blank data-surface={STANDS[variant]} data-material={material} data-corner={corner} className="grid size-(--density-control) shrink-0 place-items-center">
      {children}
    </ButtonRoot>
  );
}

/**
 * A Toggle that stands out until it's pressed: filled with the accent at
 * rest (Follow), outlined while pressed (Following).
 */
export function PressButton({ children, pressed, onPressedChange }: Children & { pressed: boolean; onPressedChange: (pressed: boolean) => void }) {
  return (
    <Toggle
      pressed={pressed}
      onPressedChange={onPressedChange}
      data-part="Button"
      data-blank
      data-surface="raised hover:up active:down data-pressed:flat"
      data-color="accent data-pressed:neutral"
      data-corner="concentric"
      className="flex h-(--density-control) items-center justify-center px-(--density-inset) font-medium whitespace-nowrap"
    >
      {children}
    </Toggle>
  );
}

/**
 * Meter: the odds bar under a name, Polymarket's 2px line as wide as the
 * chance (up to 200px), in the accent or the `color` of what it's for: a
 * team's, a party's, a series'. Its track barely shows; the fill reaches the
 * track's edge, so it takes two steps.
 */
export function Meter({ value, label, color = "accent", className = "w-full max-w-50" }: { value: number; label: string; color?: string; className?: string }) {
  return (
    <MeterRoot value={value} min={0} max={1} format={{ style: "percent" }} aria-label={label} data-part="Meter" className={`block ${className}`}>
      <MeterTrack data-blank data-surface="sunken" data-corner="concentric" className="block h-0.5 overflow-hidden">
        <MeterIndicator data-blank data-surface="raised-2" data-color={color} data-corner="concentric" className="block h-full" />
      </MeterTrack>
    </MeterRoot>
  );
}

/**
 * NumberField, Polymarket's stepper: its group, a field 148px wide that rises
 * while it has focus, with − and + as 20px marks in their own 24px buttons
 * around the value, a title's size. `unit` follows the value (¢). It holds its
 * value, or takes `value` and tells `onValueChange` (steps that add to it).
 */
export function Stepper({
  value,
  defaultValue,
  onValueChange,
  label,
  min = 0,
  max,
  unit,
}: {
  value?: number | null;
  defaultValue?: number;
  onValueChange?: (value: number | null) => void;
  label: string;
  min?: number;
  max?: number;
  unit?: string;
}) {
  return (
    <NumberInput value={value} defaultValue={defaultValue} onValueChange={onValueChange} min={min} max={max} data-part="NumberField" className="shrink-0">
      <NumberInputGroup data-blank data-surface="sunken focus-within:up" data-corner="concentric" className="flex h-(--density-control) w-37 items-center gap-1 px-2 has-[input:focus-visible]:outline-2">
        <NumberInputDecrement aria-label={`Less ${label.toLowerCase()}`} data-surface="hover:up active:down" data-corner="concentric" className="grid size-6 shrink-0 place-items-center disabled:opacity-40">
          <Minus aria-hidden="true" className="size-5" />
        </NumberInputDecrement>
        <span data-text="title" className="flex min-w-0 flex-1 items-baseline justify-center tabular-nums">
          <NumberInputControl aria-label={label} className="field-sizing-content min-w-[1ch] bg-transparent text-center outline-none" />
          {unit}
        </span>
        <NumberInputIncrement aria-label={`More ${label.toLowerCase()}`} data-surface="hover:up active:down" data-corner="concentric" className="grid size-6 shrink-0 place-items-center disabled:opacity-40">
          <Plus aria-hidden="true" className="size-5" />
        </NumberInputIncrement>
      </NumberInputGroup>
    </NumberInput>
  );
}

/**
 * How a Select's trigger sits, each token whole: sunk like a field, a ghost
 * of muted text that comes to full ink when pointed at, or text alone, strong
 * and as tall as its line, in full ink (Polymarket's order type) or muted
 * until pointed at (its expiry).
 */
const TRIGGERS = {
  field: {
    surface: "sunken hover:up",
    text: undefined,
    size: "h-(--density-control) px-(--density-inset)",
  },
  ghost: {
    surface: "hover:up active:down",
    text: "muted hover:body",
    size: "h-(--density-control) px-(--density-inset)",
  },
  text: { surface: undefined, text: undefined, size: "font-medium" },
  muted: { surface: undefined, text: "muted hover:body", size: "font-medium" },
} as const;

/**
 * Select: the trigger (the value's icon, the value and a chevron, sunk like a
 * field or a ghost, as `variant` says) and its list, raised over the card on
 * the trigger's side of it, each option with its icon and what it shows
 * beside it (a preview). The list keeps its own width under the zoom.
 */
export function Select({ items, label, defaultValue = items[0]?.value, variant = "field", className = "" }: { items: readonly Option[]; label: string; defaultValue?: string; variant?: keyof typeof TRIGGERS; className?: string }) {
  const { trigger, align, onOpenChange } = useCardAlign<HTMLButtonElement>();
  const [value, setValue] = useState<string | undefined>(defaultValue);
  return (
    <SelectRoot items={items.map(({ value, label }) => ({ value, label }))} defaultValue={defaultValue} onValueChange={(next) => setValue(next ?? undefined)} onOpenChange={onOpenChange}>
      <SelectTrigger
        ref={trigger}
        aria-label={label}
        data-part="Select"
        data-blank
        data-surface={TRIGGERS[variant].surface}
        data-text={TRIGGERS[variant].text}
        data-corner="concentric"
        className={`flex shrink-0 items-center gap-1.5 ${TRIGGERS[variant].size} ${className}`}
      >
        {items.find((item) => item.value === value)?.icon}
        <SelectValue className="min-w-0 flex-1 truncate text-left" />
        <ChevronDown aria-hidden="true" className="size-4" />
      </SelectTrigger>
      <SelectContent align={align} data-surface="raised" data-corner="concentric" className="min-w-48 p-1">
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value} label={item.label} data-surface="data-highlighted:up" data-corner="concentric" className="flex h-(--density-control) items-center gap-3 px-(--density-inset)">
            {item.icon}
            <span className="flex-1">{item.label}</span>
            {item.detail && (
              <span data-text="muted" className="tabular-nums">
                {item.detail}
              </span>
            )}
            <SelectItemIndicator className="flex w-4">
              <Check aria-hidden="true" className="size-4" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </SelectRoot>
  );
}

/** A choice of a segment, and the color its text takes while it's checked (`data-checked:green`). */
type Segment = Option & { color?: string };

/**
 * SegmentedControl: a few options side by side in a sunken track, one
 * checked, the indicator sliding to it. It reaches the track's edge, so it
 * takes two steps. Its items divide it (h-full), in the strong face; one with
 * an `icon` shows only that, square, and says its label to assistive tech.
 * `corner` rounds the track its own way, like Polymarket's pill.
 */
export function Segmented({
  items,
  label,
  defaultValue,
  onValueChange,
  corner = "concentric",
  className = "",
}: {
  items: readonly Segment[];
  label: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  corner?: string;
  className?: string;
}) {
  return (
    <SegmentedControl
      aria-label={label}
      defaultValue={defaultValue}
      onValueChange={(value) => value !== null && onValueChange?.(value)}
      data-part="SegmentedControl"
      data-blank
      data-surface="sunken"
      data-corner={corner}
      className={`relative isolate flex h-(--density-control) shrink-0 p-0.5 ${className}`}
    >
      <SegmentedControlIndicator
        data-blank
        data-surface="raised-2"
        data-corner="concentric"
        className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-1 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) transition-[left,width] duration-200 data-[activation-direction=none]:transition-none"
      />
      {items.map((item) => (
        <SegmentedControlItem
          key={item.value}
          value={item.value}
          aria-label={item.icon ? item.label : undefined}
          data-text="muted hover:body data-checked:body"
          data-color={item.color}
          className={item.icon ? "grid aspect-square h-full place-items-center" : "h-full flex-1 px-(--density-inset) font-medium whitespace-nowrap tabular-nums"}
        >
          {item.icon ?? item.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

/**
 * Chips: a ToggleGroup of Polymarket's capsules (an icon and a label), tight
 * like its 32px ones and round, sunk into the card and muted, raised and in
 * full ink while pressed, in a row that scrolls sideways to the card's
 * edges. The row clips what overflows it, so it keeps room above and below
 * for a raised chip's shadow, outside its place in the card.
 */
export function Chips({ items, label }: { items: readonly { label: string; icon?: ReactNode }[]; label: string }) {
  return (
    <ScrollArea className="-mx-4.5 -my-3">
      <ScrollAreaViewport className="px-4.5 py-3 [scrollbar-width:none]">
        <ScrollAreaContent>
          <ToggleGroup aria-label={label} data-part="ToggleGroup" data-density="tight" className="flex gap-2">
            {items.map((item) => (
              <Toggle
                key={item.label}
                value={item.label}
                data-blank
                data-surface="sunken hover:up active:down data-pressed:raised"
                data-text="muted hover:body data-pressed:body"
                data-corner="pill"
                className="flex h-(--density-control) shrink-0 items-center gap-1.5 px-(--density-inset)"
              >
                {item.icon}
                {item.label}
              </Toggle>
            ))}
          </ToggleGroup>
        </ScrollAreaContent>
      </ScrollAreaViewport>
      <ScrollAreaScrollbar orientation="horizontal" className="hidden" />
    </ScrollArea>
  );
}

/**
 * Tabs, Polymarket's: its labels in the strong face, muted until one is the
 * active one, with a 2px line in the ink under it that slides to the next.
 * The card shows what the active one says, so there are no panels: it hears
 * `onValueChange`.
 */
export function Tabs({ items, label, defaultValue, onValueChange }: { items: readonly Option[]; label: string; defaultValue: string; onValueChange?: (value: string) => void }) {
  return (
    <TabsRoot defaultValue={defaultValue} onValueChange={(value) => value !== null && onValueChange?.(String(value))} data-part="Tabs">
      <TabsList aria-label={label} className="relative flex h-full gap-4">
        {items.map((item) => (
          <TabsTab key={item.value} value={item.value} data-text="muted hover:body aria-selected:body" className="flex h-full items-center font-medium whitespace-nowrap">
            {item.label}
          </TabsTab>
        ))}
        <TabsIndicator data-corner="pill" className="absolute bottom-0 left-(--active-tab-left) h-0.5 w-(--active-tab-width) bg-current transition-[left,width] duration-300" />
      </TabsList>
    </TabsRoot>
  );
}

/** Separator: a line across the card, dashed where the print dashes it. Its color is the surface's hairline. */
export function Rule({ dashed = false }: { dashed?: boolean }) {
  return <Separator data-part="Separator" className={`border-t ${dashed ? "border-dashed" : ""}`} />;
}

/**
 * Switch: its row is its label (an icon, the name) with the track at its end,
 * sunk while off and the accent while on, and its thumb, a pill wider than
 * it's tall that stays neutral. Locked on (an essential purpose), it's
 * disabled and its row fades. `className` pads the row, around the
 * control's height.
 */
export function Switch({ label, icon, defaultChecked, disabled = false, className = "" }: { label: string; icon?: ReactNode; defaultChecked: boolean; disabled?: boolean; className?: string }) {
  return (
    <label className={`box-content flex min-h-(--density-control) items-center gap-3 has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50 ${className}`}>
      {icon}
      <span className="min-w-0 flex-1">{label}</span>
      <SwitchRoot
        defaultChecked={defaultChecked}
        disabled={disabled}
        data-part="Switch"
        data-blank
        data-surface="sunken data-checked:raised"
        data-color="data-checked:accent"
        data-corner="concentric"
        className="flex h-5 w-9.5 shrink-0 p-0.5"
      >
        <SwitchThumb data-blank data-surface="raised-2" data-color="neutral" data-corner="concentric" className="h-full w-5.5 transition-transform data-checked:translate-x-3" />
      </SwitchRoot>
    </label>
  );
}

/** How an Input's box sits, each token whole: sunk, rising while it has focus, or bare in a bar of its own (a chat's composer). */
const FIELDS = { field: "sunken focus-within:up", bare: undefined } as const;

/**
 * Input: the field in its box (sunk or bare, as `variant` says), with an
 * icon before it, a clear button where it can be cleared, and what follows it
 * inside (a mark-sized button). `onValueChange` hears what's typed;
 * `className` places it: flex-1 in a row.
 */
export function Input({
  label,
  placeholder,
  defaultValue,
  icon,
  clearable = false,
  variant = "field",
  onValueChange,
  className = "",
  children,
}: {
  label: string;
  placeholder?: string;
  defaultValue?: string;
  icon?: ReactNode;
  clearable?: boolean;
  variant?: keyof typeof FIELDS;
  onValueChange?: (value: string) => void;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <InputGroup
      data-part="Input"
      data-blank
      data-surface={FIELDS[variant]}
      data-corner="concentric"
      className={`flex h-(--density-control) min-w-0 shrink-0 items-center gap-2 px-(--density-inset) has-[input:focus-visible]:outline-2 ${className}`}
    >
      {icon}
      <InputField aria-label={label} placeholder={placeholder} defaultValue={defaultValue} onValueChange={(value) => onValueChange?.(value)} className="h-full w-full min-w-0 bg-transparent outline-none" />
      {clearable && (
        <InputClear aria-label={`Clear ${label.toLowerCase()}`} data-surface="hover:up active:down" data-corner="concentric" className="grid size-6 shrink-0 place-items-center">
          <CircleX aria-hidden="true" data-text="muted" className="size-4.5" />
        </InputClear>
      )}
      {children}
    </InputGroup>
  );
}

/** An Accordion, its items open by `defaultValue`. */
export function Disclosures({ children, defaultValue, className = "" }: Children & { defaultValue: string[]; className?: string }) {
  return (
    <Accordion defaultValue={defaultValue} data-part="Accordion" className={className}>
      {children}
    </Accordion>
  );
}

/**
 * An Accordion item, Polymarket's info row: its trigger, loose like
 * Polymarket's 16px rows (the title in the strong face, what it holds while
 * it's closed, a chevron that turns down as it opens and comes up from faint
 * when pointed at), a row that rises when pointed at; and its panel, back at the
 * card's density, its text in line with the title. It takes the card's whole
 * width but for its padding, so the row follows the card's corners; the line
 * over it, after the first, is as wide as the text. One that `grows` takes the
 * card's room while it's open.
 */
export function Disclosure({ value, title, summary, grows = false, children }: Children & { value: string; title: string; summary?: ReactNode; grows?: boolean }) {
  return (
    <AccordionItem value={value} data-blank data-density="loose" className={`flex min-h-0 flex-col not-first:before:mx-(--density-inset) not-first:before:border-t ${grows ? "data-open:flex-1" : ""}`}>
      <AccordionHeader className="flex">
        <AccordionTrigger data-surface="hover:up active:down" data-corner="concentric" className="group flex h-(--density-control) min-w-0 flex-1 items-center gap-3 px-(--density-inset) text-left">
          <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
          {/* What it holds comes back to the card's density: tight inside the loose row. */}
          {summary && (
            <span data-density="tight" className="group-data-open:hidden">
              {summary}
            </span>
          )}
          <ChevronRight aria-hidden="true" data-text="faint group-hover:muted" className="size-4 shrink-0 transition-transform group-data-open:rotate-90" />
        </AccordionTrigger>
      </AccordionHeader>
      <AccordionPanel className="flex min-h-0 flex-1 flex-col px-(--density-inset)">
        <div data-density="tight" className="flex min-h-0 flex-1 flex-col gap-2 pb-4">
          {children}
        </div>
      </AccordionPanel>
    </AccordionItem>
  );
}

/** A Menu from a link in the text: the documents it opens, raised over the card on the link's side of it. */
export function MenuLink({ children, items }: Children & { items: readonly string[] }) {
  const { trigger, align, onOpenChange } = useCardAlign<HTMLButtonElement>();
  return (
    <Menu onOpenChange={onOpenChange}>
      <MenuTrigger ref={trigger} data-part="Menu" className="underline underline-offset-2">
        {children}
      </MenuTrigger>
      <MenuContent align={align} data-surface="raised" data-corner="concentric" className="min-w-48 p-1">
        {items.map((item) => (
          <MenuItem key={item} value={item} data-surface="data-highlighted:up" data-corner="concentric" className="flex h-(--density-control) w-full items-center px-(--density-inset) text-left">
            {item}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

/**
 * A Menu of options behind a pill of tinted glass (Change): one checked, a check
 * beside it, each with its icon, label and detail, raised over the card on
 * the button's side; picking one closes it. `label` names the button for
 * assistive tech.
 */
export function RadioMenu({
  children,
  label,
  items,
  value,
  onValueChange,
}: Children & {
  label: string;
  items: readonly Option[];
  value: string;
  onValueChange: (value: string) => void;
}) {
  const { trigger, align, onOpenChange } = useCardAlign<HTMLButtonElement>();
  // Picking one closes it, as Polymarket's list goes back to the amount.
  const [open, setOpen] = useState(false);
  return (
    <Menu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        onOpenChange(next);
      }}
    >
      <MenuTrigger ref={trigger} aria-label={label} data-part="Menu" data-blank data-surface="raised hover:up active:down" data-color="accent-tint" data-material="glass" data-corner="pill" className="flex h-(--density-control) shrink-0 items-center px-(--density-inset)">
        {children}
      </MenuTrigger>
      <MenuContent align={align} data-surface="raised" data-corner="concentric" className="min-w-64 p-1">
        <MenuRadioGroup
          value={value}
          onValueChange={(next) => {
            onValueChange(next);
            setOpen(false);
          }}
        >
          {items.map((item) => (
            <MenuRadioItem key={item.value} value={item.value} data-surface="data-highlighted:up" data-corner="concentric" className="flex w-full items-center gap-3 p-2 text-left">
              {item.icon}
              <span className="min-w-0 flex-1">
                <span className="block">{item.label}</span>
                {item.detail && (
                  <span data-text="caption-muted" className="block">
                    {item.detail}
                  </span>
                )}
              </span>
              <MenuItemIndicator className="flex w-4">
                <Check aria-hidden="true" className="size-4" />
              </MenuItemIndicator>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

/** An action in a MoreMenu: its icon, its `color` (a destructive one `red-tint`) and whether a line sets it `apart` from those before it. */
type Action = { value: string; label: string; icon: ReactNode; color?: string; apart?: boolean };

/** A Menu of actions behind a square ⋯ button, outlined like IconButton, raised over the card on the button's side. */
export function MoreMenu({ label, items }: { label: string; items: readonly Action[] }) {
  const { trigger, align, onOpenChange } = useCardAlign<HTMLButtonElement>();
  return (
    <Menu onOpenChange={onOpenChange}>
      <MenuTrigger ref={trigger} aria-label={label} data-part="Menu" data-blank data-surface="flat hover:up active:down" data-corner="concentric" className="grid size-(--density-control) shrink-0 place-items-center">
        <Ellipsis aria-hidden="true" className="size-4" />
      </MenuTrigger>
      <MenuContent align={align} data-surface="raised" data-corner="concentric" className="min-w-48 p-1">
        {items.map((item) => (
          <Fragment key={item.value}>
            {item.apart && <MenuSeparator className="my-1 border-t" />}
            <MenuItem value={item.value} data-surface="data-highlighted:up" data-color={item.color} data-corner="concentric" className="flex h-(--density-control) w-full items-center gap-3 px-(--density-inset) text-left">
              {item.icon}
              {item.label}
            </MenuItem>
          </Fragment>
        ))}
      </MenuContent>
    </Menu>
  );
}

/**
 * A small line chart: the values left to right over `domain` (theirs by
 * default), stretched to its box; `stepped`, each value holds until the next,
 * like Polymarket's P&L line. The line is the ink, of its `color` if it has one.
 */
export function Sparkline({ values, domain, stepped = false, color, className = "" }: { values: readonly number[]; domain?: [number, number]; stepped?: boolean; color?: string; className?: string }) {
  const [low, high] = domain ?? [Math.min(...values), Math.max(...values)];
  const span = high - low || 1;
  const x = (index: number) => (index / (values.length - 1)) * 100;
  const y = (value: number) => 100 - ((value - low) / span) * 100;
  const points = values
    .flatMap((value, index) => {
      const before = values[index - 1];
      return stepped && before !== undefined ? [`${x(index)},${y(before)}`, `${x(index)},${y(value)}`] : [`${x(index)},${y(value)}`];
    })
    .join(" ");
  return (
    // The line is laid over its box, so the box is as tall as it's given and no taller.
    <div data-part="Chart" data-color={color} className={`relative ${className}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
        <polyline points={points} fill="none" stroke="currentColor" strokeWidth={stepped ? 2 : 1.5} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

/** The room a scrolling list keeps around its items for their shadows: p-3. */
const ROOM = 12;

/**
 * A ScrollArea that grows: at the card's own height it shows its `least`
 * items, measured as they render, and given more room, more of them, scrolling
 * past that. It never gets less than those, so nothing spills out of the card.
 * `from` is where it starts: the top, or the bottom for what's read upward (a
 * chat, the asks), which stays at its end as it grows. In a table its rows
 * are a rowgroup (`role`), named like a region. It clips what overflows it,
 * so it keeps room around its items for a raised one's shadow, outside its
 * place in the card, and clears it at an edge with more to scroll that way:
 * what scrolls past fades out at the list's own edge, never over what's beside
 * it. `className` lays out the items, like a gap between them.
 */
export function Growing({
  children,
  least,
  label,
  from = "top",
  role = "region",
  className = "",
}: Children & {
  least: number;
  label: string;
  from?: "top" | "bottom";
  role?: "region" | "rowgroup";
  className?: string;
}) {
  const content = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [floor, setFloor] = useState(0);
  // Read upward, it starts at its end once it has its height: ScrollArea's
  // stickToEnd does on its own, unless it mounts out of sight (in a card the
  // zoom dims as the page opens).
  const placed = useRef(false);
  useLayoutEffect(() => {
    const element = viewport.current;
    if (from !== "bottom" || placed.current || !element || !floor) return;
    placed.current = true;
    element.scrollTop = element.scrollHeight;
  }, [floor, from]);
  useLayoutEffect(() => {
    const element = content.current;
    if (!element) return;
    const measure = () => {
      const rows = [...element.children] as HTMLElement[];
      const shown = from === "top" ? rows.slice(0, least) : rows.slice(-least);
      const first = shown[0];
      const last = shown[shown.length - 1];
      if (first && last) setFloor(last.offsetTop + last.offsetHeight - first.offsetTop);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [least, from]);
  return (
    <ScrollArea stickToEnd={from === "bottom"} className="-m-3 grid flex-1" style={{ minHeight: floor + ROOM * 2 }}>
      <ScrollAreaViewport ref={viewport} role={role} aria-label={label} data-part="ScrollArea" style={{ ["--fade-room" as string]: `${ROOM}px` }} className="col-start-1 row-start-1 h-0 min-h-full [scrollbar-width:none]">
        <ScrollAreaContent ref={content} className={`flex flex-col p-3 ${className}`}>
          {children}
        </ScrollAreaContent>
      </ScrollAreaViewport>
    </ScrollArea>
  );
}

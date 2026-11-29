import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from "@ui-sdk/react/select";
import { Check, ChevronsUpDown } from "lucide-react";
import { groupApplies, parseAttribute, type Token } from "surfacent-core";
import { useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import {
  AdjustSlider,
  Chips,
  ColorControl,
  cx,
  CycleRow,
  dropdownButton,
  InfoTip,
  labelBase,
  LiftPad,
  MaterialTiles,
  menuBody,
  menuPopup,
  optionRow,
  ScrollArea,
  ResetButton,
  StateList,
  StepperRow,
  ToggleRow,
} from "surfacent-ui";
import { aspects, inspectElement, type Aspect, type AspectChanges } from "./aspects";
import {
  changeFor,
  keptTokens,
  liftIn,
  liftWord,
  moveIn,
  restValue,
  situationTokens,
  suffixIn,
  switchedOff,
  valueIn,
  withBase,
  withLift,
  withMove,
  withSituationOf,
  withSituationWord,
  withSuffix,
} from "./intent-edit";
import { atRest, useMaterial } from "./material";
import { originalValue } from "./preview";
import { runtimeNotes } from "./runtime-notes";
import { readVars } from "./setting-values";
import { inStates, kindOf, offersIn, prefixFor, STATES, stateOfPrefix, type StateDefinition, type StateKey } from "./states";
import { onVerdict, verdictCount } from "./token-css";

export type AspectPickerProps = {
  /** Element being edited, to show the value it has in source. */
  element?: Element | null;
  changes: AspectChanges;
  /** Each aspect's whole new value, prefixed tokens included. `undefined` drops an aspect's change, `null` removes the attribute. */
  onChange: (changes: Record<string, string | null | undefined>) => void;
  /**
   * Hover preview: the attribute's whole value to show. `undefined` ends every
   * preview. `tried` are its tokens the element also shows as if their prefix
   * applied (a state's `hover:up`), since the pointer is on the picker, not on it.
   */
  onPreview?: (key: string, value: string | null | undefined, tried?: string[]) => void;
};

/** An aspect with up to this many values steps through them with a cycle button; more go in a menu. */
const MAX_CYCLE = 4;
/** The label for no value at rest. */
const NOT_SET = "Not set";
/** The label for no value in a state: it keeps what it is at rest. */
const SAME = "Same";
/** No value, as a menu or scale option: never a real token, since tokens can't hold spaces. */
const NONE = "not set";

/** The same tokens, in any order. */
const sameTokens = (a: Token[], b: Token[]) => a.map((token) => token.raw).sort().join(" ") === b.map((token) => token.raw).sort().join(" ");

/** What an aspect's attribute is now: the change picked, else the source's. */
function currentOf(aspect: Aspect, element: Element | null | undefined, changes: AspectChanges): { source: string | null; current: string | null } {
  const source = element ? originalValue(element, aspect.attribute) : null;
  return { source, current: aspect.key in changes ? (changes[aspect.key] ?? null) : source };
}

/** A token in words, its value's label then its suffix's: "Raised 2", "Up", "Muted". */
function tokenLabel(aspect: Aspect, token: Token): string {
  const { part, base, suffix } = token.value;
  const options = part === "move" ? (aspect.moves?.values ?? []) : aspect.values;
  const suffixes = part === "move" ? (aspect.moves?.suffixes ?? []) : aspect.suffixes;
  const value = base === null ? null : (options.find((entry) => entry.value === base)?.label ?? base);
  const extra = suffix === null ? null : (suffixes.find((entry) => entry.value === suffix)?.label ?? suffix);
  const share = token.value.share === null ? null : `${token.value.share}%`;
  return [value, extra, share].filter(Boolean).join(" ");
}

/** The lift control's values, in shares of a level: one level either way, in tens. */
const LIFT = { min: -100, max: 100, step: 10 };
const LIFTS = Array.from({ length: (LIFT.max - LIFT.min) / LIFT.step + 1 }, (_, index) => LIFT.min + index * LIFT.step);
/** A lift as the ruler shows it. */
const signed = (lift: number) => (lift > 0 ? `+${lift}` : lift < 0 ? `−${-lift}` : "0");
/** Where the page can't be read: a light plane, the element a little lighter over it. */
const NO_PAINT = { plane: "rgb(220 220 220)", paint: { fill: "rgb(240 240 240)", shadow: "none", lifted: true } };

/**
 * An aspect with many values (text roles) as a menu: browsing it previews each
 * value on the page, picking one keeps it.
 */
function ValueMenu({
  label,
  items,
  value,
  placeholder = NOT_SET,
  onPick,
  onBrowse,
}: {
  label: string;
  items: { value: string; label: string }[];
  value: string | null;
  /** What the trigger shows without a value. */
  placeholder?: string;
  onPick: (value: string) => void;
  /** The highlighted value while the menu is open, then null. */
  onBrowse: (value: string | null) => void;
}) {
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => next !== null && onPick(next as string)}
      onHighlight={(next) => onBrowse((next as string | null) ?? null)}
      onOpenChange={(open) => !open && onBrowse(null)}
    >
      <SelectTrigger
        aria-label={label}
        className="group flex h-6 w-full min-w-0 items-center rounded-md bg-chrome-control text-left outline-none"
      >
        <span className={cx(dropdownButton, "max-w-none flex-1 justify-between")}>
          <SelectValue className="min-w-0 truncate" placeholder={placeholder} />
          <ChevronsUpDown aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="size-3.5 shrink-0 opacity-60" />
        </span>
      </SelectTrigger>
      <SelectContent side="bottom" align="start" sideOffset={4} className={cx(menuPopup, "w-(--anchor-width)")}>
        <ScrollArea tabIndex={-1} contentClassName={menuBody}>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value} label={item.label} className={optionRow}>
              {item.label}
              <SelectItemIndicator className="absolute right-1.5 flex text-white">
                <Check aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="size-3.5" />
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </ScrollArea>
      </SelectContent>
    </Select>
  );
}

/** What every row shares: the description under them, and the control last previewed. */
type Hover = {
  /** Shows a description under the rows; null shows the prompt again. */
  setHint: (text: string | null) => void;
  /** So moving inside one control doesn't preview it again. */
  last: { current: string | null };
};

/** A state an aspect's rows edit: its prefix, and how to show the element in it with one aspect's value changed. */
type InState = {
  prefix: string;
  definition: StateDefinition;
  /** What the element's kind starts the state with, by aspect (`{ surface: "down" }`): a move back to 0 keeps its direction. */
  start: Record<string, string>;
  preview: (key: string, value: string | null) => void;
};

/**
 * One aspect's rows, each with the control its part calls for, for the value
 * at rest or, in a state, for what that state changes. The value: segments
 * for a few, swatches for colors, tiles for a material, a menu for many, a
 * slider for a scale. Then its suffixes; in a state, its move; at rest, the
 * prefixed tokens it keeps as written. Each control edits its part and keeps
 * every other token.
 */
function AspectRows({
  aspect,
  element,
  changes,
  onChange,
  onPreview,
  hover,
  state,
}: AspectPickerProps & { aspect: Aspect; hover: Hover; state?: InState }) {
  const { source, current } = currentOf(aspect, element, changes);
  const prefix = state?.prefix ?? "";
  const own = valueIn(aspect, current, prefix);
  // In a state, a text shows its ink alone: a state changes how it paints, not its size.
  const suffixesOnly = !!state && aspect.inStates === "suffixes";
  // In a state, an aspect with moves edits an interaction (hover, press) with its move, from where the
  // element rests, and a condition (selected, checked) with its value, from the parent. Either still
  // shows what the source writes in it, so it can be changed or cleared.
  const { moves } = aspect;
  const interaction = state?.definition.kind === "interaction";
  const valueShown = !state || !moves || !interaction || own.base !== null;
  const moveShown = !!state && !!moves && !suffixesOnly && (interaction || moveIn(aspect, current, prefix) !== null);
  const name = aspect.label.toLowerCase();
  const noneLabel = state ? SAME : NOT_SET;

  /** Keeps `next`, the attribute's whole value, or drops the change when it's the source's again. */
  const commit = (next: string | null) => onChange({ [aspect.key]: changeFor(next, source) });
  // At rest, changed is any change to the attribute; in a state, to what the state writes.
  const modified = state ? !sameTokens(situationTokens(aspect, current, prefix), situationTokens(aspect, source, prefix)) : aspect.key in changes;
  const reset = () => (state ? commit(withSituationOf(aspect, current, prefix, source)) : onChange({ [aspect.key]: undefined }));

  const option = (value: string | null) => aspect.values.find((entry) => entry.value === value);
  // Values that are colors show as swatches; their description carries the name.
  const swatches = aspect.values.every((entry) => entry.swatch);
  const describe = (value: string | null) => {
    const found = option(value);
    if (!found) return aspect.description;
    return swatches ? `${found.label}: ${found.description}` : found.description;
  };
  const suffixLabel = (suffix: string) => aspect.suffixes.find((entry) => entry.value === suffix)?.label ?? suffix;
  const describeSuffix = (suffix: string) => {
    const found = aspect.suffixes.find((entry) => entry.value === suffix);
    return found ? `${found.label}: ${found.description}` : aspect.description;
  };

  const endPreview = () => {
    hover.last.current = null;
    hover.setHint(null);
    onPreview?.(aspect.key, undefined);
  };
  /** The pointer is over a control: describe it, and show `next` on the element (in its state, or with `tried` as if their prefix applied). */
  const tryOn = (id: string, text: string, next: string | null, tried?: string[]) => {
    const key = `${aspect.key} ${prefix} ${id}`;
    if (hover.last.current === key) return;
    hover.last.current = key;
    hover.setHint(text);
    if (state) state.preview(aspect.key, next);
    else onPreview?.(aspect.key, next, tried);
  };
  /** The pointer left a control, not just moved inside it. */
  const leave = (event: MouseEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) endPreview();
  };

  // A value picked: Not set (Same, in a state) is none, and every other token stays.
  const after = (value: string) => withBase(aspect, current, source, value === NONE ? null : value, prefix);
  const pick = (value: string) => commit(after(value));
  let noneHint = `Same: while ${state?.definition.label.toLowerCase()}, its ${name} stays what it is at rest.`;
  if (!state) {
    const unset = withBase(aspect, current, source, null);
    noneHint =
      unset === null
        ? `Not set: no ${aspect.attribute} on this element.`
        : `Not set: ${aspect.restDefault ? `it's ${option(aspect.restDefault)?.label.toLowerCase() ?? aspect.restDefault}` : "it keeps what comes from around it"} at rest${unset.includes(":") ? ", until a prefix applies" : ""}.`;
  }
  /** The pointer is over a value (null: it left): preview what picking it leaves. */
  const tryValue = (value: string | null) =>
    value === null ? endPreview() : tryOn(`value ${value}`, value === NONE ? noneHint : describe(value), after(value));

  // What the CSS and the build can't see around the element, read from the page as previewed, behind a red (!) by the label.
  const notes = element && !state ? [...inspectElement(element, [aspect.key]), ...runtimeNotes(element, [aspect.key], changes)] : [];
  const warning =
    notes.length > 0 ? (
      <div className="grid gap-1.5">
        {notes.map((note) => (
          <p key={note} className="m-0">
            {note}
          </p>
        ))}
      </div>
    ) : undefined;

  // Values that paint the element's material: each as a tile painted the way it paints this element
  // where it sits, Not set first (Same, in a state: what it is at rest). Where the page can't be
  // read, they fall back to the other controls.
  const material = useMaterial(
    element,
    aspect.attribute,
    aspect.tiles && !suffixesOnly && valueShown
      ? [NONE, ...aspect.values.map((entry) => entry.value)].map((key) => ({
          key,
          value: state && key === NONE ? current : withBase(aspect, current, source, key === NONE ? null : key),
        }))
      : null,
  );

  // A few values step with the kit's cycle button: Not set, then each value, then around.
  const cycle = valueShown && !suffixesOnly && !aspect.ordered && !swatches && !material && aspect.values.length <= MAX_CYCLE;

  let control: ReactNode = null;
  if (suffixesOnly || !valueShown) {
    // Only its suffixes, or only its move, below.
  } else if (aspect.ordered) {
    // A switch value (corners' concentric) stands apart: the scale is the other values, shown while it's off.
    const switchOption = option(aspect.switchValue ?? null);
    const resting = state ? own.base : restValue(aspect, current);
    const switched = !!switchOption && resting === switchOption.value;
    const wasSwitched = !!switchOption && (state ? valueIn(aspect, source, prefix).base : restValue(aspect, source)) === switchOption.value;
    const fallback = state ? null : (aspect.defaultValue ?? null);
    const options = aspect.values.filter((entry) => entry !== switchOption);
    // Without a default (what no attribute gives), the scale starts at Not set (Same), where an element without the attribute sits.
    const scale = fallback ? options : [{ value: NONE, label: noneLabel }, ...options];
    const position = resting ?? fallback ?? NONE;
    const switchOff = () => (state ? after(NONE) : switchedOff(aspect, current, source));
    const slider = switched ? null : (
      <div onKeyDown={(event) => event.stopPropagation()}>
        <AdjustSlider
          ariaLabel={aspect.label}
          value={Math.max(0, scale.findIndex((entry) => entry.value === position))}
          min={0}
          max={scale.length - 1}
          step={1}
          stops={scale.length}
          display={(index) => {
            const entry = scale[index];
            if (!entry) return "";
            return `${entry.label}${!state && own.base === null && entry.value !== NONE && entry.value === position ? " · default" : ""}`;
          }}
          onValueChange={(index) => {
            const entry = scale[index];
            if (entry) pick(entry.value);
          }}
        />
      </div>
    );
    control = switchOption ? (
      <>
        <div onMouseOver={() => tryValue(switchOption.value)} onMouseOut={leave}>
          {/* On sets it; off goes back to the source's own value, or the one the aspect picks, and shows the scale. */}
          <ToggleRow
            label={switchOption.label}
            checked={switched}
            modified={switched !== wasSwitched}
            onReset={() => commit(wasSwitched ? after(switchOption.value) : switchOff())}
            onCheckedChange={(on) => commit(on ? after(switchOption.value) : switchOff())}
          />
        </div>
        {slider}
      </>
    ) : (
      slider
    );
  } else if (material) {
    // Not set (Same) first: no paint, an outline. A pointer over a tile previews it; pressing or the arrows pick.
    control = (
      <div onKeyDown={(event) => event.stopPropagation()}>
        <MaterialTiles
          label={aspect.label}
          plane={material.plane}
          items={[NONE, ...aspect.values.map((entry) => entry.value)].map((value) => ({
            value,
            label: option(value)?.label ?? noneLabel,
            paint: material.paints[value]!,
          }))}
          value={own.base ?? NONE}
          onValueChange={pick}
          onItemHover={tryValue}
        />
      </div>
    );
  } else if (swatches) {
    // The kit's color strip (#/color), its colors fixed (no +): Not set (Same) first. A pointer
    // over a swatch previews it; pressing, dragging or the arrows pick.
    const values = [NONE, ...aspect.values.map((entry) => entry.value)];
    control = (
      <div onKeyDown={(event) => event.stopPropagation()}>
        <ColorControl
          label={aspect.label}
          colors={["", ...aspect.values.map((entry) => entry.swatch!)]}
          labels={[noneLabel, ...aspect.values.map((entry) => entry.label)]}
          value={Math.max(0, values.indexOf(own.base ?? NONE))}
          onValueChange={(index) => pick(values[index]!)}
          onItemHover={(index) => tryValue(index === null ? null : values[index]!)}
        />
      </div>
    );
  } else if (!cycle) {
    control = (
      <ValueMenu
        label={aspect.label}
        items={[{ value: NONE, label: noneLabel }, ...aspect.values.map((entry) => ({ value: entry.value, label: entry.label }))]}
        value={own.base ?? NONE}
        placeholder={noneLabel}
        onPick={pick}
        onBrowse={tryValue}
      />
    );
  }

  // Suffixes of the value. Those that exclude one another (a text's ink) are chips, one on at most…
  const groups = (valueShown ? aspect.suffixGroups : []).map((group) => {
    // A group that goes with some values only (a surface's steps, with raised and sunken) shows only with those.
    if (group.appliesTo && !(own.base !== null && groupApplies(group, own.base))) return null;
    // Suffixes go after a value, unless they stand alone (a text's ink).
    const enabled = own.base !== null || !!aspect.suffixesAlone;
    const chosen = suffixIn(aspect, current, group, prefix);
    const before = suffixIn(aspect, source, group, prefix);
    const changed = chosen !== before;
    const choose = (suffix: string | null) => commit(withSuffix(aspect, current, group, suffix, prefix));
    const restore = () => choose(before);
    const trySuffix = (suffix: string) => tryOn(`suffix ${suffix}`, describeSuffix(suffix), withSuffix(aspect, current, group, suffix, prefix));
    const needed = `Pick a ${name} first: this adjusts it.`;
    // …a scale of them (a surface's steps) steps with − and +, none first…
    if (group.ordered) {
      if (!enabled) return null;
      return (
        <div key={group.label} onMouseOver={() => hover.setHint(chosen ? describeSuffix(chosen) : describe(own.base))} onMouseOut={leave}>
          <StepperRow
            label={group.label}
            items={[group.noneLabel ?? NOT_SET, ...group.values.map(suffixLabel)]}
            index={chosen ? group.values.indexOf(chosen) + 1 : 0}
            onIndexChange={(index) => choose(group.values[index - 1] ?? null)}
            modified={changed}
            onReset={restore}
          />
        </div>
      );
    }
    // …and a group of one is on or off (a color's tint).
    if (group.values.length === 1) {
      const suffix = group.values[0]!;
      return (
        <div key={group.label} onMouseOver={() => (enabled ? trySuffix(suffix) : hover.setHint(needed))} onMouseOut={leave}>
          <ToggleRow
            label={suffixLabel(suffix)}
            checked={chosen === suffix}
            modified={changed}
            onReset={restore}
            disabled={!enabled}
            onCheckedChange={(on) => choose(on ? suffix : null)}
          />
        </div>
      );
    }
    return (
      <div
        key={group.label}
        onMouseOver={() => {
          if (!enabled) hover.setHint(needed);
        }}
        onMouseOut={leave}
        className="flex flex-col gap-1.5"
      >
        <span className={cx(labelBase, !enabled ? "text-chrome-ghost" : changed ? "text-chrome-accent" : "text-chrome-muted")}>
          {group.label}
          {changed && <ResetButton label={group.label} onReset={restore} />}
        </span>
        {/* One at most: pressing another moves to it, pressing the one that's on clears it (none is the default). */}
        <Chips
          grow
          label={`${aspect.label} ${group.label.toLowerCase()}`}
          items={group.values.map((suffix) => ({ value: suffix, label: suffixLabel(suffix), disabled: !enabled }))}
          value={chosen ? [chosen] : []}
          onPress={(suffix) => choose(suffix === chosen ? null : suffix)}
          onItemHover={(suffix) => (suffix === null || !enabled ? endPreview() : trySuffix(suffix))}
        />
      </div>
    );
  });

  // In a state, its move: how far the element moves from where it rests, in shares of a level, + toward
  // the viewer and − away, dragged on its own slab. Painted as the page paints it at each step, over
  // what it sits on; a share that's its setting's is written without one (hover:up).
  const shares = moveShown ? readVars() : null;
  const shareOf = (move: string) => {
    const key = moves?.shares[move];
    return (key !== undefined ? shares?.[key] : undefined) ?? 100;
  };
  const lifted = useMaterial(
    element,
    aspect.attribute,
    moveShown
      ? LIFTS.map((lift) => {
          const word = lift === 0 ? null : liftWord(aspect, lift, shareOf);
          return { key: String(lift), value: atRest(current) || null, tried: word ? `${prefix}:${word}` : undefined };
        })
      : null,
  );
  let movement: ReactNode = null;
  if (moveShown && moves && state) {
    const lift = liftIn(aspect, current, prefix, shareOf);
    const when = state.definition.label.toLowerCase();
    const moveOf = (raw: string | null) => situationTokens(aspect, raw, prefix).find((token) => token.value.part === "move")?.word ?? null;
    const before = moveOf(source);
    const moved = moveOf(current) !== before;
    const nameOf = (value: number) => moves.values[value > 0 ? 0 : 1]?.label ?? "";
    // Back to 0, a state keeps the direction its kind starts it with: a press is down/0.
    const zero = moves.values.find((entry) => entry.value === state.start[aspect.key])?.value;
    const describeLift = (value: number | null) => {
      if (value === null) return `Same: while ${when}, it moves as another state says, or stays where it rests.`;
      if (value === 0) return `0%: while ${when}, it stays where it rests, even where another state would move it.`;
      const share = Math.abs(value);
      const usual = share === shareOf(moves.values[value > 0 ? 0 : 1]?.value ?? "");
      return `${nameOf(value)} ${share}%: while ${when}, it moves ${share}% of a level ${value > 0 ? "toward you" : "away"} from where it rests${usual ? ", as far as every element moves" : ""}. Drag it, or press ↑ and ↓.`;
    };
    const next = (value: number | null) => withLift(aspect, current, prefix, value, shareOf, zero);
    const pad = (
      <div onMouseOver={() => tryOn(`lift ${lift}`, describeLift(lift), current)} onMouseOut={leave} onKeyDown={(event) => event.stopPropagation()}>
        <LiftPad
          label={`${aspect.label} ${moves.label.toLowerCase()} while ${when}`}
          value={lift}
          min={LIFT.min}
          max={LIFT.max}
          step={LIFT.step}
          plane={lifted?.plane ?? NO_PAINT.plane}
          paintAt={(value) => lifted?.paints[String(Math.min(LIFT.max, Math.max(LIFT.min, Math.round(value / LIFT.step) * LIFT.step)))] ?? NO_PAINT.paint}
          display={signed}
          describe={(value) => (value === 0 ? "Where it rests" : `${nameOf(value)} ${Math.abs(value)}%`)}
          onValueBrowse={(value) => value !== null && tryOn(`lift ${value}`, describeLift(value), next(value))}
          noneLabel={SAME}
          onValueChange={(value) => commit(next(value))}
        />
      </div>
    );
    // With its value shown too (one the source writes), under its own label.
    movement = valueShown ? (
      <div className="flex flex-col gap-1.5">
        <span className={cx(labelBase, moved ? "text-chrome-accent" : "text-chrome-muted")}>
          {moves.label}
          {moved && (
            <ResetButton
              label={moves.label}
              onReset={() => commit(before === null ? withMove(aspect, current, prefix, null) : withSituationWord(aspect, current, prefix, before))}
            />
          )}
        </span>
        {pad}
      </div>
    ) : (
      pad
    );
  }

  // At rest, the prefixed tokens no control edits (a breakpoint, a state the
  // States below don't show), kept as written: a line per situation, its
  // prefix and then its words, a color's with its swatch.
  const situations = new Map<string, { token: string; word: string; swatch?: string }[]>();
  for (const token of state ? [] : keptTokens(aspect, current, (read) => inStates(aspect, read))) {
    const read = parseAttribute(aspect, token).tokens[0];
    if (!read) continue;
    const swatch = read.value.part === "value" ? option(read.value.base)?.swatch : undefined;
    situations.set(read.prefix, [...(situations.get(read.prefix) ?? []), { token, word: read.word, swatch }]);
  }
  const situationHint = (where: string, word: string) =>
    `${where}: ${word}, as written in source: the controls above leave it as it is. The page shows it as if ${where}: applied.`;

  return (
    <section className={cx("flex flex-col gap-1.5", !state && "py-2.5 first:pt-0 [&+&]:border-t [&+&]:border-chrome-divider")}>
      {suffixesOnly ? null : cycle ? (
        // The kit's cycle row: the label (blue once changed), and the value that steps on each press.
        <div
          onMouseOver={() => hover.setHint(own.base ? describe(own.base) : noneHint)}
          onMouseOut={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hover.setHint(null);
          }}
        >
          <CycleRow
            label={aspect.label}
            modified={modified}
            onReset={reset}
            warning={warning}
            items={[noneLabel, ...aspect.values.map((entry) => entry.label)]}
            value={option(own.base)?.label ?? noneLabel}
            onValueChange={(label) => pick(aspect.values.find((entry) => entry.label === label)?.value ?? NONE)}
          />
        </div>
      ) : (
        <>
          {/* Blue once changed from source. */}
          <span
            className={cx("flex min-h-5 items-center gap-0.5 text-ag-sm font-medium", modified ? "text-chrome-accent" : "text-chrome-soft")}
          >
            {aspect.label}
            {modified && <ResetButton label={aspect.label} onReset={reset} />}
            {warning && <InfoTip label={`Notes on ${name}`}>{warning}</InfoTip>}
          </span>
          {control}
        </>
      )}
      {groups}
      {movement}
      {situations.size > 0 && (
        <ul aria-label={`${aspect.label} behind a prefix`} onMouseOut={leave} className="m-0 grid list-none gap-0.5 p-0 font-mono text-ag-xs">
          {[...situations].map(([where, words]) => (
            <li key={where} className="flex min-h-5 items-center gap-2">
              <span className="min-w-0 break-all text-chrome-faint">{where}</span>
              <span className="ml-auto flex shrink-0 items-center gap-2 text-chrome-soft">
                {words.map(({ token, word, swatch }) => (
                  // Hovering one shows it on the element as if its prefix applied.
                  <span key={token} className="flex items-center gap-1" onMouseOver={() => tryOn(`kept ${token}`, situationHint(where, word), current, [token])}>
                    {swatch && <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: swatch }} />}
                    {word}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The states listed and the one open, for the element they were picked on. */
type StatesView = { element: Element | null | undefined; added: StateKey[]; open: StateKey | null };

/**
 * The states the element responds to, one row each with what it changes in
 * words. It lists those its attributes write, and those added here: Add state
 * offers its kind's (states.ts), each starting with what that kind starts it
 * with. A row opens to the same controls as the value at rest, for what the
 * state changes; hovering it shows the element in that state.
 */
function StatesSection({ element, changes, onChange, onPreview, hover }: AspectPickerProps & { hover: Hover }) {
  const [view, setView] = useState<StatesView>({ element, added: [], open: null });
  const own = view.element === element ? view : { element, added: [], open: null };
  const update = (next: Partial<StatesView>) => setView({ ...own, ...next });

  const kind = kindOf(element);
  const offered = aspects.filter((aspect) => aspect.inStates !== "none");
  const values = new Map(offered.map((aspect) => [aspect.key, currentOf(aspect, element, changes)]));
  const shown = (aspect: Aspect) => (token: Token) => inStates(aspect, token);

  // The states written, each with its prefix as written.
  const written = new Map<StateKey, string>();
  for (const aspect of offered) {
    for (const token of parseAttribute(aspect, values.get(aspect.key)!.current).tokens) {
      const definition = token.prefix && inStates(aspect, token) ? stateOfPrefix(token.prefix) : null;
      if (definition && !written.has(definition.key)) written.set(definition.key, token.prefix);
    }
  }
  const order = [...new Set<StateKey>([...(Object.keys(kind.states) as StateKey[]), ...STATES.map((state) => state.key)])];
  const listed = order
    .filter((key) => written.has(key) || own.added.includes(key))
    .map((key) => {
      const definition = STATES.find((state) => state.key === key)!;
      return { definition, prefix: written.get(key) ?? prefixFor(definition, element, []) };
    });

  /** Shows the element in a state, with `next` in place of some aspects' values. */
  const showState = (prefix: string, next: Record<string, string | null> = {}) => {
    // Every aspect, so what another state showed goes; those changed last, so their value is the one shown.
    const ordered = [...offered.filter((aspect) => !(aspect.key in next)), ...offered.filter((aspect) => aspect.key in next)];
    for (const aspect of ordered) {
      const value = aspect.key in next ? next[aspect.key]! : values.get(aspect.key)!.current;
      onPreview?.(
        aspect.key,
        value,
        situationTokens(aspect, value, prefix, shown(aspect)).map((token) => token.raw),
      );
    }
  };
  const endPreview = () => {
    hover.last.current = null;
    hover.setHint(null);
    onPreview?.(offered[0]!.key, undefined);
  };

  /** Each aspect's value with a state's start written in it. */
  const started = (key: StateKey, prefix: string) => {
    const next: Record<string, string | null> = {};
    for (const [aspectKey, word] of Object.entries(kind.states[key] ?? {})) {
      const aspect = offered.find((entry) => entry.key === aspectKey);
      if (aspect) next[aspect.key] = withSituationWord(aspect, values.get(aspect.key)!.current, prefix, word);
    }
    return next;
  };
  const addable = (Object.keys(kind.states) as StateKey[]).filter((key) => !listed.some((entry) => entry.definition.key === key));
  const prefixOf = (key: StateKey) => prefixFor(STATES.find((state) => state.key === key)!, element, written.has(key) ? [written.get(key)!] : []);
  // A change ends the hover preview first: what's shown then is the change, not the preview it replaces.
  const add = (key: StateKey) => {
    const next = started(key, prefixOf(key));
    endPreview();
    onChange(Object.fromEntries(Object.entries(next).map(([aspectKey, value]) => [aspectKey, changeFor(value, values.get(aspectKey)!.source)])));
    update({ added: [...own.added, key], open: key });
  };
  const remove = (key: StateKey) => {
    const prefix = listed.find((entry) => entry.definition.key === key)!.prefix;
    const next: Record<string, string | null | undefined> = {};
    for (const aspect of offered) {
      const { source, current } = values.get(aspect.key)!;
      if (situationTokens(aspect, current, prefix).length) next[aspect.key] = changeFor(withSituationOf(aspect, current, prefix, null), source);
    }
    endPreview();
    if (Object.keys(next).length) onChange(next);
    update({ added: own.added.filter((entry) => entry !== key), open: own.open === key ? null : own.open });
  };

  const items = listed.map(({ definition, prefix }) => {
    const words = offered.flatMap((aspect) => situationTokens(aspect, values.get(aspect.key)!.current, prefix, shown(aspect)).map((token) => tokenLabel(aspect, token)));
    const modified = offered.some((aspect) => {
      const { source, current } = values.get(aspect.key)!;
      return !sameTokens(situationTokens(aspect, current, prefix), situationTokens(aspect, source, prefix));
    });
    return { value: definition.key, label: definition.label, summary: words.length ? words.join(" · ") : "No change", changes: words.length > 0, modified };
  });

  return (
    <section className="flex flex-col gap-1.5 py-2.5 first:pt-0 [&+&]:border-t [&+&]:border-chrome-divider">
      <span className="flex min-h-5 items-center gap-1.5 text-ag-sm font-medium text-chrome-soft">
        States
        <span className="text-ag-xs font-normal text-chrome-faint">{kind.label}</span>
      </span>
      {items.length > 0 && (
        <StateList
          label="States"
          items={items}
          open={own.open}
          onOpenChange={(open) => update({ open: open as StateKey | null })}
          onRemove={(key) => remove(key as StateKey)}
          onItemHover={(key) => {
            if (key === null) return endPreview();
            const entry = listed.find((state) => state.definition.key === key)!;
            if (hover.last.current === `state ${key}`) return;
            hover.last.current = `state ${key}`;
            hover.setHint(`${entry.definition.label} (${entry.prefix}:): ${entry.definition.description}`);
            showState(entry.prefix);
          }}
          renderPanel={(key) => {
            const entry = listed.find((state) => state.definition.key === key)!;
            const state: InState = {
              prefix: entry.prefix,
              definition: entry.definition,
              start: kind.states[entry.definition.key] ?? {},
              preview: (aspectKey, value) => showState(entry.prefix, { [aspectKey]: value }),
            };
            // What this state offers, and what the source writes in it whatever it offers, so it can be cleared.
            const here = offered.filter((aspect) => offersIn(aspect, entry.definition) || situationTokens(aspect, values.get(aspect.key)!.current, entry.prefix).length > 0);
            return here.map((aspect) => (
              <AspectRows key={aspect.key} aspect={aspect} element={element} changes={changes} onChange={onChange} onPreview={onPreview} hover={hover} state={state} />
            ));
          }}
        />
      )}
      {addable.length > 0 && (
        <ValueMenu
          label="Add state"
          placeholder="Add state"
          items={addable.map((key) => ({ value: key, label: STATES.find((state) => state.key === key)!.label }))}
          value={null}
          onPick={(key) => add(key as StateKey)}
          onBrowse={(key) => {
            if (key === null) return endPreview();
            const definition = STATES.find((state) => state.key === key)!;
            const prefix = prefixOf(definition.key);
            hover.setHint(`${definition.label} (${prefix}:): ${definition.description}`);
            showState(prefix, started(definition.key, prefix));
          }}
        />
      )}
    </section>
  );
}

/**
 * The element's intents, one part at a time: its style (one section per
 * aspect, surface, color, corners… each with the control its values call for)
 * or its states. Hovering a value previews it on the page and describes it
 * (`onHint`); picking keeps it, with every prefixed token where it was.
 * Pointer previews use mouse over/out, which fire inside the toolbar's shadow
 * root.
 */
export function AspectPicker({
  part,
  onHint,
  ...props
}: AspectPickerProps & {
  part: "style" | "states";
  /** What the pointer is over, described; null when it leaves. */
  onHint: (text: string | null) => void;
}) {
  const last = useRef<string | null>(null);
  // The notes again when the dev server says why a token has no CSS.
  useSyncExternalStore(onVerdict, verdictCount);
  const hover = { setHint: onHint, last };
  return (
    <div data-aspect-picker="" className="flex flex-col">
      {part === "style" ? (
        aspects.map((aspect) => <AspectRows key={aspect.key} aspect={aspect} {...props} hover={hover} />)
      ) : (
        <StatesSection {...props} hover={hover} />
      )}
    </div>
  );
}

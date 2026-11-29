// The states the picker offers, and what each starts with for each kind of
// component: plain data, to tune as we learn what each kind needs. A state is
// a prefix in the attributes (`hover:up`, `aria-invalid:red`): adding one
// writes its start, and the picker then edits what each aspect does in it.

import type { Aspect, Token } from "surfacent-core";

/** A state's name. */
export type StateKey =
  | "hover"
  | "focus"
  | "focus-within"
  | "press"
  | "checked"
  | "selected"
  | "open"
  | "current"
  | "invalid"
  | "disabled"
  | "read-only"
  | "empty";

/**
 * What a state is to the element. An interaction (hover, focus, press) lasts a
 * moment and only makes it react: an aspect with moves edits it with its move,
 * from wherever the element is. A condition (checked, selected, open…) is what
 * it is for a while: it edits it with its values, measured from the parent.
 * Either still shows what the source writes in it.
 */
type StateKind = "interaction" | "condition";

export interface StateDefinition {
  key: StateKey;
  label: string;
  kind: StateKind;
  /** When it applies, for the picker's hint. */
  description: string;
  /** The prefixes source may write it with: the picker reads each as this state, and writes the first unless `write` picks another. */
  prefixes: string[];
  /** The prefix that fits the element, from what it has: Base UI's `data-checked` over `aria-checked`. */
  write?: (element: Element) => string;
}

/** What a state starts with: a word for each aspect, by its key (`{ surface: "up" }`). */
type StateStart = Record<string, string>;

export interface ComponentKind {
  key: string;
  /** Shown beside the states' label. */
  label: string;
  /** The elements it is, as a CSS selector: the first kind an element matches is its kind. */
  matches: string;
  /** The states Add state offers, in this order, each with what it starts with. */
  states: Partial<Record<StateKey, StateStart>>;
}

const has = (element: Element, ...names: string[]) => names.some((name) => element.hasAttribute(name));
const dataState = (element: Element, ...values: string[]) => values.includes(element.getAttribute("data-state") ?? "");

export const STATES: StateDefinition[] = [
  { key: "hover", kind: "interaction", label: "Hover", description: "While the pointer is over it.", prefixes: ["hover"] },
  { key: "focus", kind: "interaction", label: "Focus", description: "While it has focus: a field being typed in, a control reached with the keyboard.", prefixes: ["focus", "focus-visible"] },
  { key: "focus-within", kind: "interaction", label: "Focus within", description: "While something inside it has focus: a field's wrapper around its input.", prefixes: ["focus-within"] },
  { key: "press", kind: "interaction", label: "Press", description: "While it's pressed.", prefixes: ["active"] },
  {
    key: "checked",
    kind: "condition",
    label: "Checked",
    description: "While it's on: a checkbox, a switch, a radio.",
    prefixes: ["aria-checked", "data-checked", "checked", "data-[state=checked]"],
    write: (element) =>
      element.matches("input")
        ? "checked"
        : has(element, "data-checked", "data-unchecked")
          ? "data-checked"
          : dataState(element, "checked", "unchecked")
            ? "data-[state=checked]"
            : "aria-checked",
  },
  {
    key: "selected",
    kind: "condition",
    label: "Selected",
    description: "While it's the one picked: a tab, an option, a row.",
    prefixes: ["aria-selected", "data-selected"],
    write: (element) => (has(element, "data-selected") ? "data-selected" : "aria-selected"),
  },
  {
    key: "open",
    kind: "condition",
    label: "Open",
    description: "While what it opens is open: a menu's button, a disclosure.",
    prefixes: ["aria-expanded", "data-popup-open", "data-open", "data-[state=open]"],
    write: (element) =>
      has(element, "data-popup-open") ? "data-popup-open" : has(element, "data-open") ? "data-open" : dataState(element, "open", "closed") ? "data-[state=open]" : "aria-expanded",
  },
  { key: "current", kind: "condition", label: "Current", description: "While it's the page you're on: a link in a navigation.", prefixes: ["aria-[current=page]"] },
  {
    key: "invalid",
    kind: "condition",
    label: "Invalid",
    description: "While what it holds isn't valid.",
    prefixes: ["aria-invalid", "user-invalid", "invalid", "data-invalid"],
    write: (element) => (has(element, "data-invalid") ? "data-invalid" : "aria-invalid"),
  },
  {
    key: "disabled",
    kind: "condition",
    label: "Disabled",
    description: "While it can't be used. Moves don't apply then.",
    prefixes: ["disabled", "aria-disabled", "data-disabled"],
    write: (element) =>
      element.matches("button, input, select, textarea, fieldset, optgroup, option") ? "disabled" : has(element, "data-disabled") ? "data-disabled" : "aria-disabled",
  },
  { key: "read-only", kind: "condition", label: "Read-only", description: "While it can be read but not changed.", prefixes: ["read-only"] },
  { key: "empty", kind: "condition", label: "Empty", description: "While it shows its placeholder.", prefixes: ["placeholder-shown"] },
];

// What Hover, Focus and Press start with: the moves the toolbar's movement
// chips used to write. Hover and focus bring it closer, a press pushes it in.
const HOVER: StateStart = { surface: "up" };
const FOCUS: StateStart = { surface: "up" };
const PRESS: StateStart = { surface: "down" };

/** Kinds of component, most specific first; the last matches anything. */
export const COMPONENT_KINDS: ComponentKind[] = [
  {
    key: "field",
    label: "Text field",
    matches:
      'textarea, select, [role="textbox"], [role="combobox"], [role="searchbox"], [contenteditable=""], [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="reset"], [type="color"], [type="file"], [type="image"])',
    states: { hover: HOVER, focus: FOCUS, invalid: {}, disabled: {}, "read-only": {}, empty: {} },
  },
  {
    key: "toggle",
    label: "Toggle",
    matches: '[role="switch"], [role="checkbox"], [role="radio"], input[type="checkbox"], input[type="radio"], [aria-checked], [data-checked], [data-unchecked]',
    states: { hover: HOVER, focus: FOCUS, press: PRESS, checked: {}, disabled: {} },
  },
  {
    key: "option",
    label: "Option",
    matches: '[role="option"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="treeitem"], [role="row"], [aria-selected]',
    states: { hover: HOVER, focus: FOCUS, press: PRESS, selected: {}, disabled: {} },
  },
  {
    key: "menu-button",
    label: "Menu button",
    matches: "[aria-haspopup], [aria-expanded]",
    states: { hover: HOVER, focus: FOCUS, press: PRESS, open: {}, disabled: {} },
  },
  {
    key: "link",
    label: "Link",
    matches: "a[href]",
    states: { hover: HOVER, focus: FOCUS, press: PRESS, current: {} },
  },
  {
    key: "button",
    label: "Button",
    matches: 'button, summary, [role="button"], input[type="button"], input[type="submit"], input[type="reset"]',
    states: { hover: HOVER, focus: FOCUS, press: PRESS, disabled: {} },
  },
  {
    key: "field-group",
    label: "Field group",
    matches: "label, fieldset, :has(> input, > textarea, > select)",
    states: { hover: HOVER, "focus-within": FOCUS, disabled: {} },
  },
  {
    key: "element",
    label: "Element",
    matches: "*",
    states: { hover: HOVER, focus: FOCUS, press: PRESS },
  },
];

/** Whether the element matches a selector, false where the browser can't read it. */
function matches(element: Element, selector: string): boolean {
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
}

/** The element's kind: the first that matches it. */
export function kindOf(element: Element | null | undefined): ComponentKind {
  const fallback = COMPONENT_KINDS[COMPONENT_KINDS.length - 1]!;
  if (!element) return fallback;
  return COMPONENT_KINDS.find((kind) => matches(element, kind.matches)) ?? fallback;
}

/** The state a situation is, when it's one state's prefix alone: `hover`, `aria-checked`. Null for anything else (`md`, `md:hover`). */
export function stateOfPrefix(prefix: string): StateDefinition | null {
  return STATES.find((state) => state.prefixes.includes(prefix)) ?? null;
}

/** The prefix to write a state with: the one the element's attributes already use for it, else the one that fits the element. */
export function prefixFor(state: StateDefinition, element: Element | null | undefined, written: string[]): string {
  return written.find((prefix) => state.prefixes.includes(prefix)) ?? (element && state.write ? state.write(element) : state.prefixes[0]!);
}

/** Whether a state offers an aspect: not one kept to conditions (the color) in an interaction (hover). */
export function offersIn(aspect: Aspect, state: StateDefinition): boolean {
  return aspect.inStates !== "none" && !(aspect.inStates === "conditions" && state.kind === "interaction");
}

/** Whether a token is one the states edit: behind one state's prefix alone, on a part the aspect offers in states (a text's ink, not its role). */
export function inStates(aspect: Aspect, token: Token): boolean {
  if (aspect.inStates === "none" || !stateOfPrefix(token.prefix)) return false;
  return aspect.inStates !== "suffixes" || token.value.base === null;
}

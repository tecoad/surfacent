import { property } from "../chain.ts";
import { defineAspect } from "../define.ts";
import type { CssRules } from "../types.ts";
import { ELEVATED } from "./surface.ts";

// One physical law, the same for every element: attention brings it closer,
// force pushes it in. An element only chooses what it answers to (any mix of
// hover, focus and press), never the direction, so a press can't make
// anything rise.
//
// The response only moves the element's level (`--_surface-dz-state`); tone,
// top-edge light and shadow follow from the surface rules, which read nothing
// but the level. It sets no radius and no paint of its own.
//
// What an element answers to are flags, set by the attribute's values or by
// their classes under a variant, which add to them. What's happening to it now
// are states. One rule turns both into its level, so a class and the attribute
// combine like the attribute's own values.

const ENABLED = ':not(:disabled, [aria-disabled="true"])';
// In use: focused, or holding the focus (a field wrapper around an input).
const IN_USE = ":is(:focus-visible, :has(:focus-visible))";
// Pressed: held down, or dragged. A drag holds the press on parts the pointer
// isn't on (a slider's fill and thumb while its track is dragged), which
// :active misses; libraries mark them with data-dragging (Base UI, React Aria).
const PRESSED = ":is(:active, [data-dragging])";

const VALUES = ["hover", "focus", "press"] as const;
type Value = (typeof VALUES)[number];
/** The state each value answers to. */
const STATE: Record<Value, string> = { hover: "hovered", focus: "in-use", press: "pressed" };
/** 1 when the element answers to the value. */
const flag = (value: Value) => `--_response-${value}`;
/** 1 while the state the value answers to is on. */
const state = (value: Value) => `--_response-${STATE[value]}`;

// A press sinks it below its rest by Press, and wins over attention, which
// (pointer over it, or in use) brings it closer by Rise.
const PRESS = `(var(${flag("press")}) * var(${state("press")}))`;
const ATTENTION = `max(var(${flag("hover")}) * var(${state("hover")}), var(${flag("focus")}) * var(${state("focus")}))`;
const LEVEL = `calc((1 - ${PRESS}) * ${ATTENTION} * var(--config-response-rise) - ${PRESS} * var(--config-response-press))`;

export default defineAspect({
  key: "response",
  label: "Response",
  why: "Hover and press classes (hover:bg-*, hover:shadow-*, active:scale-*) each invent their own motion, so similar controls answer differently. One law keeps every element coherent: attention brings it closer, a press pushes it in.",
  description:
    "What the element answers to, in any mix. The physics is always the same: attention brings it closer, a press pushes it in.",
  multiple: true,
  values: [
    {
      value: "hover",
      label: "Hover",
      when: "Elements that react to the pointer and lead somewhere: buttons, clickable cards, list rows, links styled as surfaces. Not static content.",
      description: "Rises while the pointer is over it.",
    },
    {
      value: "focus",
      label: "Focus",
      when: "Fields, and anything reached by keyboard that should rise while in use.",
      description: "Rises while it's in use: a field being typed in, or keyboard focus.",
    },
    {
      value: "press",
      label: "Press",
      when: "Anything people press or drag: buttons, toggles, clickable cards and rows, a slider's fill and thumb.",
      description: "Sinks below its rest while pressed, and while dragged.",
    },
  ],
  settings: [
    {
      key: "response-rise",
      group: "Response",
      label: "Rise",
      description: "Levels an element comes closer when it gets attention: pointer over it, or in use.",
      min: 0,
      max: 1.5,
      step: 0.05,
      default: 0.6,
    },
    {
      key: "response-press",
      group: "Response",
      label: "Press",
      description: "Levels an element sinks below its rest when pressed.",
      min: 0,
      max: 2,
      step: 0.05,
      default: 0.6,
    },
  ],
  agent: {
    migrate: [
      "Buttons: `hover press`. Fields: `focus`. Clickable cards: `hover`.",
      "Ghost buttons, menu items and list rows (no fill at rest): data-response without data-surface; they're part of their plane at rest and show a fill at their level only while they move, with no edge or shadow.",
      "Remove hover:bg-*, active:bg-*, focus:bg-*, hover:shadow-*, active:scale-* and hover:-translate-y-*. Keep focus-visible outlines.",
    ],
    find: "\\b(hover|active|focus):(bg|shadow|scale|-?translate)-",
    replaces:
      "hover, focus, active and pressed styling (hover:bg-*, focus:bg-*, active:bg-*, hover:shadow-*, active:shadow-*, hover:-translate-y-*, active:scale-* and the like)",
    notes: [
      "A response only moves the element's level; tone, light and shadow come from the surface rules, the same with or without data-surface. It sets no radius: corners come from data-corner.",
      "Without data-surface the element is part of its plane at rest and shows only a fill while it moves: lighter risen, darker pressed, never an edge or a shadow (ghost buttons, list rows).",
      "Elements without data-response don't move at all. Typical sets: buttons `hover press`, fields `focus`, cards `hover`.",
      "Interaction is the response's job: never switch a surface under hover:, active: or focus: (hover:surface-raised). A response moves the element from wherever it rests, so it still answers in any state: a selected tab (aria-selected:surface-raised) rises on hover too.",
      "Under a variant, a value's class adds what it answers to (md:response-hover; response-hover, response-focus, response-press), the way values combine in the attribute. The element needs data-response or data-surface.",
    ],
  },
  // A value under a variant: it adds its flag, like a value in the attribute.
  classes: () => Object.fromEntries(VALUES.map((value) => [`response-${value}`, { [flag(value)]: "1" }])),
  previewCss: ({ selector: R, is }): CssRules => {
    // While a value is hovered in the toolbar, the element carries
    // data-design-try="response:<value>" and shows that state, like the
    // DevTools :hov toggles, without leaving edit mode.
    const tries = (value: Value) => `[data-design-try="response:${value}"]${is(value)}${ENABLED}`;
    return {
      // A previewed response must show over hover/focus utilities the agent will remove.
      [`[data-design-preview~="response"]${R}${ENABLED}:is(:hover, :active, [data-dragging], :focus-visible, :has(:focus-visible))`]: {
        "background-color": "var(--_surface-fill) !important",
      },
      ...Object.fromEntries(VALUES.map((value) => [tries(value), { [state(value)]: "1" }])),
    };
  },
  css: ({ is }): CssRules => ({
    // Flags and states: numbers that stay on the element they're set on.
    ...Object.assign({}, ...VALUES.flatMap((value) => [flag(value), state(value)]).map((name) => property(name.slice(2), { inherits: false, initial: "0" }))),

    // What it answers to.
    ...Object.fromEntries(VALUES.map((value) => [is(value), { [flag(value)]: "1" }])),

    // What's happening to it. Hover only where a pointer can hover, so nothing stays up after a tap.
    "@media (hover: hover)": { [`${ELEVATED}${ENABLED}:hover`]: { [state("hover")]: "1" } },
    [`${ELEVATED}${ENABLED}${IN_USE}`]: { [state("focus")]: "1" },
    [`${ELEVATED}${ENABLED}${PRESSED}`]: { [state("press")]: "1" },

    // Its level, from both.
    [ELEVATED]: { "--_surface-dz-state": LEVEL },
  }),
});

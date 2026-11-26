import { nestingChain, property } from "../chain.ts";
import { defineAspect } from "../define.ts";
import { DARK_SELECTOR, DIMMER, LIGHT_FILL_L } from "../theme.ts";
import type { AspectValue, CssRules } from "../types.ts";

// Ariakit's LAYER_L_FLOOR: below this lightness, additive steps are hard to see
// on real displays, so raising a near-black parent first lifts it to the floor.
const VISIBLE_L_FLOOR = 0.13;
const INK_ON_LIGHT_L = 0.21;
const INK_ON_DARK_L = 0.96;

// Light comes from above and only touches the top edge, subtly: per level of
// elevation above the ground, at Highlight 1. The closer a surface is to the
// viewer, the brighter its top edge. It's drawn on the edge line, which every
// surface draws inside its box: the same size and curve whatever its value. A
// child flush with the edge that paints its own background covers it.
const RIM_PER_LEVEL = 0.1;
// The lower lip of a recess catches a little light too.
const LIP = 0.03;
// The cast shadow grows with height above the ground: per level, it drops
// this much, blurs this much and tucks in this much. It drops more than it
// tucks in, so a higher surface's shadow visibly reaches further below it.
// Past MAX_CAST_LEVELS it stops growing.
const CAST_OFFSET_PER_LEVEL = 3;
const CAST_BLUR_PER_LEVEL = 8;
const CAST_SPREAD_PER_LEVEL = 1;
const MAX_CAST_LEVELS = 6;

const NO_SHADOW = "0 0 #0000";

// How a surface moves to a new tone, light or shadow: three springs, the same
// as HappyKit's motion tiers (Motion springs by duration and bounce, sampled
// every 10ms into CSS linear()). Fast and moderate are critically damped and
// land exactly; slow keeps a little bounce.
const MOTIONS = [
  { label: "Fast", css: "80ms linear(0, 0.3208, 0.6711, 0.8601, 0.9445, 0.9789, 0.9922, 0.9972, 1)" },
  {
    label: "Moderate",
    css: "160ms linear(0, 0.1144, 0.3208, 0.5164, 0.6711, 0.7831, 0.8601, 0.9113, 0.9445, 0.9656, 0.9789, 0.9871, 0.9922, 0.9953, 0.9972, 0.9983, 1)",
  },
  {
    label: "Slow",
    css: "240ms linear(0, 0.0515, 0.1675, 0.3072, 0.4464, 0.5725, 0.6797, 0.7668, 0.8352, 0.887, 0.9253, 0.9527, 0.9717, 0.9846, 0.9928, 0.9979, 1.0008, 1.0023, 1.0029, 1.0029, 1.0027, 1.0023, 1.0019, 1.0015, 1)",
  },
];
/** What eases: the tone and level the paint derives from, and the paint itself. */
const MOVING = ["--surface-l", "--surface-z", "background-color", "color", "border-color", "box-shadow"];

/**
 * What a surface is made of: the hue and chroma of its fill and ink, how fast
 * that chroma tapers toward black and white (so tones derived from it stay
 * inside sRGB), its tone on the page plane (`--surface-anchor`) and how much
 * a level of elevation moves it (`--surface-follow`, a share of Step). The
 * neutral material is the page itself: the ground tone, moved a full step.
 * Inherited: whatever sits on a surface is made of the same material unless
 * it says otherwise. The color aspect brings other materials (the accent),
 * each with its own `--surface-material` number.
 */
export const NEUTRAL_MATERIAL: Record<string, string> = {
  "--surface-hue": "var(--tint-hue)",
  "--surface-chroma": "var(--tint-chroma)",
  "--surface-taper-light": "0.6",
  "--surface-taper-dark": "0.2",
  "--surface-material": "0",
  "--surface-anchor": "var(--tone-ground)",
  "--surface-follow": "1",
};

/** One step per level; raising a near-black base first lifts it to the visible floor. */
const levelDelta = (base: string) =>
  `calc(var(--surface-dz) * var(--tone-step) + max(0, ${VISIBLE_L_FLOOR} - ${base}) * clamp(0, var(--surface-dz) * 1000, 1))`;

// 1 when the parent is made of the same material.
const SAME_MATERIAL =
  "(1 - min(1, max(var(--surface-material) - var(--surface-material-parent), var(--surface-material-parent) - var(--surface-material))))";
// What the element starts from before its own level: on the same material,
// the parent's tone; where the material changes, the new material's tone in
// the parent's light (its page-plane tone, moved by its share of how far the
// neutral there is from the ground).
const BASE_L = `calc(${SAME_MATERIAL} * var(--surface-l-parent) + (1 - ${SAME_MATERIAL}) * (var(--surface-anchor) + var(--surface-follow) * (var(--surface-n-parent) - var(--tone-ground))))`;

/**
 * Elements that take part in elevation: surfaces, and elements that only move
 * when touched (`data-response` without a surface). They all read the level
 * of what they sit on, so a moving element carries its contents with it.
 */
export const ELEVATED = ":is([data-surface], [data-response])";

/**
 * Box-shadow that layers Tailwind's ring and inset utilities over the surface
 * shadow (`--tw-shadow`), so `focus-visible:ring-2` keeps the elevation.
 */
const SHADOW_STACK =
  "var(--tw-inset-shadow, 0 0 #0000), var(--tw-inset-ring-shadow, 0 0 #0000), var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)";

/** Where a surface's tone heads with no value of its own to change it: its base, moved by its level. */
export const SURFACE_L_TARGET = "clamp(0, calc(var(--surface-base) + var(--surface-delta)), 1)";
/** The neutral tone at an element's spot, and its elevation: the parent's, moved by its level. */
const N_HERE = `clamp(0, calc(var(--surface-n-parent) + ${levelDelta("var(--surface-n-parent)")}), 1)`;
const Z_HERE = "calc(var(--surface-z-parent) + var(--surface-dz))";

/** A surface's paint: fill, ink, edge and shadow, from its tone and level. */
const PAINT: Record<string, string> = {
  "background-color": "var(--surface-fill)",
  color: "var(--surface-ink)",
  "border-color": "var(--surface-edge)",
  "--tw-shadow": "var(--surface-shadow)",
  "box-shadow": SHADOW_STACK,
};

/** What each value sets on a surface. */
const VALUES: Record<string, Record<string, string>> = {
  raised: { "--surface-dz-rest": "var(--surface-steps)", "--surface-shadow": "var(--surface-shadow-raised)" },
  flat: { "--surface-shadow": "var(--surface-shadow-flat)" },
  sunken: { "--surface-dz-rest": "calc(-1 * var(--surface-steps))", "--surface-shadow": "var(--surface-shadow-sunken)" },
  // The page plane, in its material: the ground for the neutral, the brand color for the accent.
  ground: { "--surface-n": "var(--tone-ground)", "--surface-l-target": "var(--surface-anchor)", "--surface-z": "0" },
};

/** What a surface has before its value: a class switching values resets what another value set. */
const REST: Record<string, string> = {
  "--surface-dz-rest": "0",
  "--surface-shadow": NO_SHADOW,
  "--surface-n": N_HERE,
  "--surface-l-target": SURFACE_L_TARGET,
  "--surface-z": Z_HERE,
};

/** `color` at `amount` (0 to 1) of its strength. */
const fade = (color: string, amount: string) => `color-mix(in oklab, ${color} calc((${amount}) * 100%), transparent)`;

/**
 * A raised surface's shadow: top-edge light, contact and cast shadow, each at
 * `lit`, and a dent at `dented`. The edge line only on a light fill: on a dark
 * one it would light the whole outline, so the top-edge light alone draws it.
 */
const raised = (lit: string, dented: string) =>
  [
    `inset 0 1px 0 0 ${fade("var(--surface-rim)", lit)}`,
    `inset 0 0 0 1px ${fade("var(--surface-edge)", "var(--surface-light)")}`,
    `0 1px 2px -1px ${fade("var(--surface-shade)", lit)}`,
    `0 calc(var(--surface-height) * ${CAST_OFFSET_PER_LEVEL}px) calc(var(--surface-height) * ${CAST_BLUR_PER_LEVEL}px) calc(var(--surface-height) * -${CAST_SPREAD_PER_LEVEL}px) ${fade("var(--surface-shade)", lit)}`,
    `inset 0 1px 2px 0 ${fade("var(--surface-shade)", dented)}`,
  ].join(", ");

/** How many steps raised and sunken take: one, or the modifier's. */
/** The values that take steps. */
const STEPPED = ["raised", "sunken"];

const STEPS: AspectValue[] = [
  {
    value: "2",
    label: "2",
    when: "A raised or sunken part that reaches the edge of an opposite surface it sits in, so one step would bring it back to the tone around that surface: a slider's fill or thumb in its track, a switch's knob, a sunken footer flush with a raised card. The toolbar notes these.",
    description: "Two steps instead of one: twice as far from what it sits on.",
  },
  {
    value: "3",
    label: "3",
    when: "The same, inside a surface that itself takes two steps. Rarely needed.",
    description: "Three steps instead of one.",
  },
];

/** `<div class="h-1.5 w-full">`, for the agent to find the element in source. */
function describe(element: Element): string {
  const classes = typeof element.className === "string" ? element.className.split(/\s+/).filter(Boolean) : [];
  const shown = classes.slice(0, 8).join(" ") + (classes.length > 8 ? " …" : "");
  return `<${element.localName}${shown ? ` class="${shown}"` : ""}>`;
}

// Toolbar check: a raised surface in a sunken one (or the other way round)
// comes back to the tone around its parent. Where it reaches the parent's
// edge, the two meet and it doesn't stand out: it needs another step.
function inspect(element: Element): string[] {
  const view = element.ownerDocument.defaultView;
  const tokens = (element.getAttribute("data-surface") ?? "").split(/\s+/);
  const value = tokens.find((token) => token === "raised" || token === "sunken");
  const parent = element.parentElement?.closest("[data-surface]");
  if (!view || !value || !parent) return [];
  const style = view.getComputedStyle(element);
  const number = (from: CSSStyleDeclaration, name: string) => Number.parseFloat(from.getPropertyValue(name)) || 0;
  // Its tone at rest: whatever a response is doing to it now aside.
  const tone =
    number(style, "--surface-l-target") -
    number(style, "--surface-follow") * number(style, "--surface-dz-state") * number(style, "--tone-step");
  const around = number(view.getComputedStyle(parent), "--surface-l-parent");
  if (Math.abs(tone - around) > 0.005) return [];
  const own = element.getBoundingClientRect();
  const box = parent.getBoundingClientRect();
  const reaches = own.top <= box.top + 1 || own.left <= box.left + 1 || own.bottom >= box.bottom - 1 || own.right >= box.right - 1;
  const steps = Number(tokens.find((token) => STEPS.some((option) => option.value === token)) ?? 1);
  if (!reaches || steps >= STEPS.length + 1) return [];
  const parentValue = parent.getAttribute("data-surface")?.split(/\s+/)[0] ?? "";
  return [
    `It reaches the edge of ${describe(parent)}, the ${parentValue} surface it sits in, and comes back to the tone around it, so where they meet it doesn't stand out. Take another step: data-surface="${value} ${steps + 1}".`,
  ];
}

/** Derived paint tokens. Declared on :root and on every elevated element, so each recomputes them from its own tone and level, and its descendants inherit them. */
const tokens: Record<string, string> = {
  // The material's chroma, tapering to 0 at black and white at the material's rate.
  "--surface-c":
    "max(0, min(var(--surface-chroma), (1 - var(--surface-l)) * var(--surface-taper-light), var(--surface-l) * var(--surface-taper-dark)))",
  "--surface-fill": "oklch(var(--surface-l) var(--surface-c) var(--surface-hue))",
  // 1 when the fill reads as light (dark ink), 0 when it reads as dark (light
  // ink). Decided by the tone at rest, so ink never flips while it moves. It
  // reads the target tone, which a state changes at once: the tone itself
  // eases toward it, and subtracting the state from that would undershoot.
  "--surface-light": `clamp(0, (var(--surface-l-target) - var(--surface-follow) * var(--surface-dz-state) * var(--tone-step) - ${LIGHT_FILL_L}) * 1000, 1)`,
  "--surface-ink-l": `calc(${INK_ON_DARK_L} - var(--surface-light) * ${INK_ON_DARK_L - INK_ON_LIGHT_L})`,
  "--surface-ink-c":
    "max(0, min(var(--surface-chroma) * 1.5, (1 - var(--surface-ink-l)) * 0.6, var(--surface-ink-l) * 0.2))",
  "--surface-ink": "oklch(var(--surface-ink-l) var(--surface-ink-c) var(--surface-hue))",
  "--surface-ink-muted": "oklch(var(--surface-ink-l) var(--surface-ink-c) var(--surface-hue) / 0.7)",
  "--surface-ink-faint": "oklch(var(--surface-ink-l) var(--surface-ink-c) var(--surface-hue) / 0.48)",
  "--surface-edge": "oklch(var(--surface-ink-l) var(--surface-ink-c) var(--surface-hue) / 0.11)",
  "--surface-edge-strong": "oklch(var(--surface-ink-l) var(--surface-ink-c) var(--surface-hue) / 0.2)",
  // A drop shadow falls on what the surface sits on, so its strength follows the parent tone.
  "--surface-shade": "oklch(0 0 0 / calc(0.08 + (1 - var(--surface-l-parent)) * 0.3))",
  // Highlight grows with elevation above the ground; surfaces at or below it get none.
  "--surface-zpos": "max(0, var(--surface-z))",
  "--surface-rim": `oklch(1 0 0 / min(0.3, var(--light-highlight) * ${RIM_PER_LEVEL} * var(--surface-zpos)))`,
  "--surface-lip": `oklch(1 0 0 / calc(var(--light-highlight) * ${LIP}))`,
  // Closer to the viewer, further from what's below: the cast shadow moves
  // down and spreads with height. The contact shadow at the edge stays crisp.
  "--surface-height": `min(${MAX_CAST_LEVELS}, var(--surface-zpos))`,
  // Off its rest: 1 while something brings it closer (up) or pushes it in
  // (down), 0 otherwise. Whatever moves it, the paint reads only its level.
  "--surface-up": "clamp(0, var(--surface-dz-state) * 1000, 1)",
  "--surface-down": "clamp(0, var(--surface-dz-state) * -1000, 1)",
  // Edge and light inside the box, like every surface's edge; only the shadows
  // fall outside, on what's below. The rim comes first, so it lights the top of
  // the edge line it overlaps. Pushed in, the light and the cast shadow give
  // way to a dent.
  "--surface-shadow-raised": raised("1 - var(--surface-down)", "var(--surface-down)"),
  "--surface-shadow-sunken":
    "inset 0 0 0 1px var(--surface-edge), inset 0 1px 2px 0 var(--surface-shade), inset 0 -1px 0 0 var(--surface-lip)",
  "--surface-shadow-flat": "inset 0 0 0 1px var(--surface-edge)",
};

export default defineAspect({
  key: "surface",
  label: "Surface",
  why: "Fixed backgrounds and shadows (bg-white, bg-gray-50, shadow-sm) look the same wherever they sit: a card in a modal is the same gray as a card on the page, and nesting loses its depth. A surface states its level instead; its tone, light and shadow follow from what it sits on.",
  description:
    "How the element behaves in a physical world. Light comes from above: raised catches more of it, sunken less.",
  values: [
    {
      value: "raised",
      label: "Raised",
      when: "Things that sit on top and hold content or take an action: cards, popovers, menus, dialogs, filled buttons. Not layout wrappers, and not every row of a list.",
      description: "Sits above what it's on: one step lighter. The higher it is, the more light on its top edge and the longer its shadow. Cards, popovers, buttons.",
    },
    {
      value: "flat",
      label: "Flat",
      when: "A group on its parent's plane that still needs an edge: outlined panels, table rows, segmented controls, ghost buttons. Without a visible edge, leave the element without a surface.",
      description: "Same plane as what it sits on: takes that tone, separated only by a hairline. Outlined groups, rows, ghost controls.",
    },
    {
      value: "sunken",
      label: "Sunken",
      when: "What you type into or look into: inputs, search fields, wells, code blocks, progress and slider tracks. Not the body of a card.",
      description: "Recessed into what it's on: one step darker, inner shadow. Inputs, wells, tracks, code.",
    },
    {
      value: "ground",
      label: "Ground",
      when: "Back to the page tone deep in a tree: page regions and full-bleed sections inside a raised shell. Rarely needed.",
      description: "Back to the page tone wherever it is nested. Page regions, full-bleed sections.",
    },
  ],
  modifiers: STEPS,
  modifierGroups: [
    { label: "Steps", values: STEPS.map((option) => option.value), appliesTo: STEPPED, ordered: true, noneLabel: "1" },
  ],
  settings: [
    {
      key: "tone-ground-min",
      group: "Surface",
      label: "Darkest ground",
      description: "The ground with the dimmer at 0: the darkest the page gets. 0 is black, 1 white.",
      min: 0,
      max: 1,
      step: 0.005,
      default: 0.17,
    },
    {
      key: "tone-ground-max",
      group: "Surface",
      label: "Lightest ground",
      description: "The ground with the dimmer at 100: the lightest the page gets. 0 is black, 1 white.",
      min: 0,
      max: 1,
      step: 0.005,
      default: 0.97,
    },
    {
      key: "tone-step",
      group: "Surface",
      label: "Step",
      description: "One level of elevation: raised is this much lighter than what it sits on, sunken this much darker.",
      min: 0,
      max: 0.15,
      step: 0.001,
      default: 0.03,
    },
    {
      key: "tint-chroma",
      group: "Surface",
      label: "Tint chroma",
      description: "Chroma of neutral fills and inks, held inside sRGB near black and white.",
      min: 0,
      max: 0.06,
      step: 0.001,
      default: 0.008,
    },
    {
      key: "tint-hue",
      group: "Surface",
      label: "Tint hue",
      description: "Hue of the neutral tint, in degrees.",
      min: 0,
      max: 360,
      step: 1,
      default: 260,
    },
    {
      key: "light-highlight",
      group: "Surface",
      label: "Highlight",
      description:
        "Light from above, on the top edge only. Each level a surface rises above the ground lights its top edge a little more: the closer to the viewer, the brighter. 0 turns it off.",
      min: 0,
      max: 1,
      step: 0.01,
      default: 0.6,
    },
    {
      key: "surface-motion",
      group: "Surface",
      label: "Motion",
      description:
        "How surfaces move to a new tone, light or shadow, whatever changed it: a response, a new value, the theme. Fast (80ms) for small things that react at once, Moderate (160ms), Slow (240ms, a little bounce) for large surfaces.",
      min: 0,
      max: MOTIONS.length - 1,
      step: 1,
      default: 1,
      options: MOTIONS,
    },
  ],
  // The ground's two ends, edited as one range.
  rangeFields: [
    {
      key: "ground",
      group: "Surface",
      label: "Ground",
      description:
        'Tone of the page and of every data-surface="ground" surface, from the darkest (the dimmer at 0, a dark system) to the lightest (the dimmer at 100, a light system). Every other tone is relative to it.',
      ends: { min: "tone-ground-min", max: "tone-ground-max" },
    },
  ],
  colors: {
    ink: "var(--surface-ink)",
    "ink-muted": "var(--surface-ink-muted)",
    "ink-faint": "var(--surface-ink-faint)",
    edge: "var(--surface-edge)",
    "edge-strong": "var(--surface-edge-strong)",
    surface: "var(--surface-fill)",
  },
  agent: {
    global: "Paints <body> with the ground tone and its ink (background and text color) and sets color-scheme. The ground follows a dimmer, `--surface-dimmer` on <html>: 0 is the darkest ground, 100 the lightest, anything between works. Without it a dark system starts at 0 and a light one at 100, and a `dark` class or data-theme=\"dark\" on <html> pins it to 0. A background or text color on <html> or <body> fights it: remove it.",
    migrate: [
      "Intents that change with a state (data-surface={active ? \"raised\" : undefined}, data-color={checked ? \"accent\" : undefined}) keep their value at rest in the attribute and switch with a class under the state's variant: aria-[current=page]:surface-raised, aria-checked:color-accent, aria-selected:text-ink.",
      "Cards, popovers, dialogs, menus and filled buttons: `raised`. Remove bg-white and shadow-*.",
      "Outlined groups, rows and chips that keep the tone of what they sit on: `flat`. Remove their border-gray-* (the hairline is drawn for them).",
      "Inputs, wells, tracks and code blocks, darker and recessed: `sunken`.",
      "Page regions and full-bleed sections back on the page tone: `ground`. Layout-only wrappers get nothing.",
      "Inside a surface: border-gray-* → border-edge, divide-gray-* → divide-edge; text colors become text roles (see data-text).",
      "There's no dark palette to keep: every tone follows the dimmer. Delete dark:bg-*, dark:text-* and dark:border-* as you go. A theme switch sets `--surface-dimmer` on <html> (0 to 100) instead of a class; to keep `dark:` utilities and native controls in step, it also sets the `dark` class and color-scheme while the ground is below 0.645.",
    ],
    find: "\\b(dark:)?(bg|border|divide|ring)-(white|black|gray|neutral|zinc|slate|stone)(-[0-9]+)?\\b|\\bshadow(-[a-z0-9]+)?\\b",
    replaces:
      "neutral backgrounds (bg-white, bg-gray-*, bg-neutral-*, dark:bg-*), neutral text colors (text-gray-*, dark:text-*), neutral border/ring/divide colors and box shadows (shadow-*)",
    notes: [
      "Keep layout, spacing, radius and typography. It owns only the neutral material: brand colors stay unless data-color is set too.",
      "Neutral text and dividers inside it inherit the material: use text-ink, text-ink-muted, text-ink-faint, border-edge, divide-edge instead of fixed grays.",
      "Never repeat a surface on wrappers that are only layout: a new surface is a new material.",
      "It owns no radius: corners come from data-corner. Its paint follows only its level, whatever moves it.",
      'raised is one step above what it sits on and sunken one step below; a step modifier takes more (data-surface="raised 2"). One step the other way comes back to the tone around the parent: where the element reaches its parent\'s edge (a slider\'s fill or thumb in its track, a switch\'s knob, a sunken footer flush with a raised card), give it 2. Steps go only with raised and sunken.',
      "Every value draws its edge line inside its box, except a raised surface on a dark fill, which the top-edge light alone outlines; only a raised surface's shadows fall outside. A child flush with the edge that paints its own background (a sticky header) covers the line: inset it by 1px (mx-px mt-px).",
      "An element with data-response and no data-surface (ghost buttons, menu items, list rows) is part of its plane at rest; while a response moves it, it shows only a fill at its new level, never an edge or a shadow. Those need a value (flat, raised).",
      "A state switches the value with a class under a Tailwind variant, never with a conditional attribute in JSX: data-surface stays the value at rest, and aria-selected:surface-raised, aria-[current=page]:surface-raised or data-checked:surface-raised switches it (surface-raised, surface-flat, surface-sunken, surface-ground; with steps surface-raised-2, surface-raised-3, surface-sunken-2, surface-sunken-3). A class is the whole value: surface-raised is one step even on an element whose attribute has steps. The element needs data-surface or data-response; a ghost (data-response alone) becomes a painted surface in that state.",
    ],
  },
  inspect,
  // A value under a state: aria-selected:surface-raised. On anything that takes
  // part in elevation (data-surface, or data-response for a ghost that becomes
  // a surface), with its paint, and every value's properties reset first, its
  // steps included: surface-raised is one step whatever the attribute says,
  // surface-raised-2 two, as color-red is solid and color-red-tint a tint.
  classes: () => {
    const surface = (value: string, steps = "1") => ({ [`&${ELEVATED}`]: { ...PAINT, ...REST, ...VALUES[value], "--surface-steps": steps } });
    return {
      ...Object.fromEntries(Object.keys(VALUES).map((value) => [`surface-${value}`, surface(value)])),
      ...Object.fromEntries(STEPPED.flatMap((value) => STEPS.map((option) => [`surface-${value}-${option.value}`, surface(value, option.value)]))),
    };
  },
  // While the tool previews an intent, the element may still carry the classes
  // the agent will remove (bg-white, shadow-sm…), so the preview outranks them.
  previewCss: ({ selector: S }): CssRules => ({
    [`[data-design-preview~="surface"]${S}`]: {
      "background-color": "var(--surface-fill) !important",
      color: "var(--surface-ink) !important",
      "border-color": "var(--surface-edge) !important",
      "box-shadow": "var(--surface-shadow) !important",
    },
  }),
  css: ({ selector: S, is }): CssRules => ({
    // Where the page sits between its darkest and lightest ground, and the ground there.
    ...property(DIMMER.slice(2), { initial: "100" }),
    ...property("tone-ground", { initial: "1" }),
    ...property("surface-l", { initial: "1" }),
    // Where the tone is heading. `--surface-l` follows it, eased by the response's transition.
    ...property("surface-l-target", { inherits: false, initial: "1" }),
    ...property("surface-l-parent", { inherits: false, initial: "1" }),
    ...property("surface-z", { initial: "0" }),
    ...property("surface-z-parent", { inherits: false, initial: "0" }),
    ...property("surface-dz-rest", { inherits: false, initial: "0" }),
    ...property("surface-steps", { inherits: false, initial: "1" }),
    ...property("surface-dz-state", { inherits: false, initial: "0" }),
    ...property("surface-dz", { inherits: false, initial: "0" }),
    ...property("surface-delta", { inherits: false, initial: "0" }),
    ...property("surface-n", { initial: "1" }),
    ...property("surface-n-parent", { inherits: false, initial: "1" }),
    ...property("surface-material", { initial: "0" }),
    ...property("surface-material-parent", { inherits: false, initial: "0" }),
    ...property("surface-base", { inherits: false, initial: "1" }),

    ":root": {
      "color-scheme": "light",
      [DIMMER]: "100",
      "--tone-ground": `calc(var(--tone-ground-min) + (var(--tone-ground-max) - var(--tone-ground-min)) * var(${DIMMER}) / 100)`,
      "--surface-l": "var(--tone-ground)",
      "--surface-l-target": "var(--tone-ground)",
      "--surface-l-parent": "var(--tone-ground)",
      "--surface-n": "var(--tone-ground)",
      "--surface-z": "0",
      ...NEUTRAL_MATERIAL,
    },
    // A dark system starts at the darkest ground, and so does a dark theme set
    // the usual way. A value on <html> (style="--surface-dimmer: 40") wins.
    "@media (prefers-color-scheme: dark)": { ":root": { "color-scheme": "dark", [DIMMER]: "0" } },
    [DARK_SELECTOR]: { "color-scheme": "dark", [DIMMER]: "0" },

    // Each element reads what it sits on: its tone, the neutral tone there, its elevation and its material.
    ...nestingChain({
      selector: ELEVATED,
      values: {
        "surface-l": "var(--tone-ground)",
        "surface-n": "var(--tone-ground)",
        "surface-z": "0",
        "surface-material": "0",
      },
    }),

    // Level = where it rests (raised +1, sunken −1, times its steps) + where
    // interaction moved it (`--surface-dz-state`, set by the response aspect).
    // Tone, top-edge light and cast shadow all follow from the level.
    [ELEVATED]: {
      "--surface-dz": "calc(var(--surface-dz-rest) + var(--surface-dz-state))",
      // The neutral tone here: the light at this spot, for any material that starts on it.
      "--surface-n": N_HERE,
      "--surface-base": BASE_L,
      "--surface-delta": `calc(var(--surface-follow) * ${levelDelta("var(--surface-base)")})`,
      "--surface-l-target": SURFACE_L_TARGET,
      "--surface-l": "var(--surface-l-target)",
      "--surface-z": Z_HERE,
    },

    // Paint. Attribute specificity beats preflight's `button, input { background: transparent }`;
    // utilities still win because they live in a later cascade layer.
    [S]: { "--surface-shadow": NO_SHADOW, ...PAINT },
    ...Object.fromEntries(Object.entries(VALUES).map(([value, declarations]) => [is(value), declarations])),
    ...Object.fromEntries(STEPS.map((option) => [is(option.value), { "--surface-steps": option.value }])),

    [`:root, ${ELEVATED}`]: tokens,

    // Every change eases, whatever made it: a response moving it, a new value,
    // the theme. What sits on a moving surface follows it frame by frame.
    "@media (prefers-reduced-motion: no-preference)": {
      [`:root, ${ELEVATED}`]: { transition: MOVING.map((property) => `${property} var(--surface-motion)`).join(", ") },
    },

    // An element that moves without being a surface (data-response alone) is
    // part of its plane at rest. Off its rest it shows only its fill at its
    // level, lighter risen and darker pressed: no value, so no edge or shadow.
    [`${ELEVATED}:not(${S})`]: {
      "background-color": fade("var(--surface-fill)", "max(var(--surface-up), var(--surface-down))"),
    },

    body: {
      "background-color": "var(--surface-fill)",
      color: "var(--surface-ink)",
    },
  }),
});

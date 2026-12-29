import { nestingChain, property } from "../chain.ts";
import { defineAspect, easesVariable, keptColor } from "../define.ts";
import { away, fade, HIGHLIGHT, INK_ON_DARK_L, INK_ON_LIGHT_L, layers, LINE, LINE_ALPHA, LIP, RIM } from "../edge.ts";
import { restToken, withRest } from "../syntax.ts";
import { ENCODED_GAP, insideCss, SRGB } from "../gamut.ts";
import { CONES, DARK_SELECTOR, DIMMER, LIGHT_FILL_L, LIGHT_FILL_Y, luminance, NEUTRAL_ID, PAINT, REGIONS } from "../theme.ts";
import type { AspectValue, CssRules, ParsedValue } from "../types.ts";

// A surface has two parts. Its position (flat, raised, sunken, ground) is
// measured from its parent, always, at rest or behind a prefix. A move (up,
// down) only comes after a prefix (`hover:up`) and is measured from the
// element's own position, so a prefix that moves it keeps its position, and a
// selected tab (`aria-selected:raised`) still rises on hover.
//
// Both only change the element's level, and its tone follows from the level,
// whatever moved it. Above its parent its top edge is lit and it casts a
// shadow, as far as its height; below it, it's a recess as deep as it is,
// whatever its position, so a raised surface pushed in casts less and less
// until it reaches its parent, then sinks into it. Flat draws its line
// wherever it is. Without a position the element is a ghost: on its
// parent's level with no paint, until a move shows it as a surface of its new
// level, with a fill and a line, as flat draws one, and the light and cast of
// the level it reaches.

// Ariakit's LAYER_L_FLOOR: below this lightness, additive steps are hard to see
// on real displays, so raising a near-black parent first lifts it to the floor.
const VISIBLE_L_FLOOR = 0.13;
// The contrast the ink keeps on its fill: WCAG's 4.5:1 for text, aimed 4%
// higher, since it's found from the ink's lightness and its chroma can take a
// little of it away. Black or white still reach 4.58:1 on any fill. Near the
// switch between the two inks (edge.ts), where neither keeps it, the ink moves
// toward black or white until it does.
const INK_RATIO = 4.68;
// The ink is found on every frame for what's painted then, so it can change
// side only where the fill crosses the switch, and black or white keep 4.58:1
// there. A move doesn't take it across: it takes the fill toward the switch
// no further than where the ink at rest still reaches this, on its side.
// Black or white on a surface with a position, whose ink follows its fill,
// stop just short of the switch, where they reach 4.58:1; on a ghost, whose
// text eases back to the color around it, the ink it has at rest stops
// sooner. Near the switch, the tone moves less, so a press on flat or a ghost,
// which shows in its tone alone, barely shows there.
const MOVE_RATIO = 4.6;

// Light comes from one direction, surface-light (above by default), and only
// touches the edge that faces it, subtly: per level of elevation above the
// ground, at Highlight 1. The closer a surface is to the viewer, the brighter
// that edge. It's drawn on the edge line, which every surface draws inside its
// box: the same size and curve whatever its value. A child flush with the edge
// that paints its own background covers it.
const RIM_PER_LEVEL = 0.1;
// The far lip of a recess, across from the light, catches a little light too.
const LIP_PER_LEVEL = 0.03;
// What a raised surface casts is layered, as Beautiful Shadows (the Figma
// plugin) layers it: an umbra under the edge, a penumbra further out. Each
// layer falls further from the light than the one before, by the square of its
// place, so the near ones bunch up under the edge and the far ones spread out;
// its blur grows fast, then levels off; its strength falls in an S, so the far
// ones fade out. surface-shadow-distance is how far the farthest one falls for
// each level of height above the ground, and the blur follows it: a far light
// casts a long, soft shadow, a close one a short, crisp one. Past
// MAX_CAST_LEVELS it stops growing.
const CAST_LAYERS = 5;
// The plugin's curves: a layer at t (its place over the layers plus one) falls
// 5t² of the light's distance and blurs t(2 − t) of it.
const CAST_REACH = 5;
const MAX_CAST_LEVELS = 6;
// A recess's shade is a cast shadow's distance divided by these, a level deep: it falls on a floor a
// level down, close under the edge facing the light (1px away and 2px of blur at the default 16px).
const RECESS_DISTANCE = 16;
const RECESS_BLUR = 8;

const cubicInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const rounded = (number: number) => Math.round(number * 1000) / 1000;
/** Each layer's distance and blur, as shares of the farthest one's distance, and its strength. */
const CAST = Array.from({ length: CAST_LAYERS }, (_, index) => {
  const t = (index + 1) / (CAST_LAYERS + 1);
  const farthest = CAST_REACH * (CAST_LAYERS / (CAST_LAYERS + 1)) ** 2;
  return { reach: rounded((CAST_REACH * t ** 2) / farthest), blur: rounded((t * (2 - t)) / farthest), strength: rounded(1 - cubicInOut(t)) };
});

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

/**
 * What colors a surface is one number, its pigment, `--_surface-pigment`,
 * inherited: whatever sits on a surface has the same pigment unless it says
 * otherwise. The neutral one is the page itself, -1: the ground tone, moved a
 * full step per level, in the surface settings' hue and chroma, which taper
 * toward black and white at these rates, chroma per lightness: inside sRGB at
 * any hue (gamut.ts), so the tint hue can be any. A surface's ink keeps under
 * them too, whatever its pigment. The color aspect brings the others and
 * derives from the number what every pigment is: its hue and chroma
 * (`--_surface-hue`, `--_surface-chroma`), their tapers, its tone on the page
 * plane (`--_surface-anchor`), how much a level moves it
 * (`--_surface-follow`, a share of Step) and how light and how dark it gets
 * (`--_surface-lightest` and `-darkest`). What light does to a surface,
 * whether it stops there or goes through, is its material (material.ts).
 */
export const NEUTRAL = { id: NEUTRAL_ID, taperLight: 0.46, taperDark: 0.168 } as const;

/**
 * A surface's pigment without a color of its own: its parent's, or the
 * page's for ground, which starts over from the page plane at any depth.
 */
export const PIGMENT_AROUND = `calc((1 - var(--_surface-from-ground)) * (var(--_surface-pigment-parent) + ${-NEUTRAL.id}) + ${NEUTRAL.id})`;

/** 1 when pigments `a` and `b` are the same one, else 0. */
const samePigment = (a: string, b: string) => `max(0, 1 - max(${a} - ${b}, ${b} - ${a}) * 100)`;

/** One step per level; raising a near-black base first lifts it to the visible floor. */
const levelDelta = (base: string) =>
  `calc(var(--_surface-dz) * var(--config-surface-step) + max(0, ${VISIBLE_L_FLOOR} - ${base}) * clamp(0, var(--_surface-dz) * 1000, 1))`;

/** The share of its distance a move travels without `/`, so every element moves alike: 60% of a level. */
const SHARE = 60;

/** How far `levels` take the pigment's tone. */
const rise = (levels: string | number) => `${levels} * var(--_surface-follow) * var(--config-surface-step)`;

// Where an element starts from: its parent, or the page plane for ground
// (`--_surface-from-ground` 1), where the ground tone and elevation 0 are. A
// sheet that turns light or dark with what's behind it (surfacent/material)
// starts as much lighter or darker (`--_surface-turn`) as the page would be.
const FROM_GROUND = "var(--_surface-from-ground)";
const TURN = "var(--_surface-turn)";
const N_FROM = `calc((1 - ${FROM_GROUND}) * (var(--_surface-n-parent) + ${TURN}) + ${FROM_GROUND} * var(--_surface-ground))`;

// 1 when it starts from a parent of the same pigment.
const SAME_PIGMENT = "var(--_surface-same)";
// What the element starts from before its own level: on the same pigment,
// the parent's tone; where the pigment changes, the new one's tone in the
// parent's light (its page-plane tone, moved by its share of how far the
// neutral there is from the ground), or from the ground its page-plane tone.
// A pigment that only gets so light starts a level and a move under that, so
// what's raised on it and pointed at still lightens.
const BASE_L = `calc(${SAME_PIGMENT} * (var(--_surface-l-parent) + ${TURN}) + (1 - ${SAME_PIGMENT}) * min(var(--_surface-anchor) + var(--_surface-follow) * (${N_FROM} - var(--_surface-ground)), var(--_surface-lightest) - ${rise(1 + SHARE / 100)}))`;

/**
 * Where a surface's tone heads: its base, moved by its level, as light and as
 * dark as its pigment gets. At rest it stops a move under the lightest, or on
 * its base where a parent of its pigment is past that, pointed at, and a move
 * goes on from there.
 */
const SURFACE_L_TARGET = `clamp(var(--_surface-darkest), min(var(--_surface-base) + var(--_surface-delta), max(var(--_surface-base), var(--_surface-lightest) - ${rise(SHARE / 100)}) + ${rise("var(--_surface-dz-move)")}), min(1, var(--_surface-lightest)))`;

/**
 * How much of its paint a surface shows, 0 or 1: all of it with a position or
 * while it moves, none for a ghost at rest.
 */
export const SHOWN = "var(--_surface-shown)";

/** How much of its paint shows now: that, eased as its paint eases, so between while it fades in or out. */
export const SHOWN_NOW = "var(--_surface-shown-now)";

/**
 * How much of what's behind it its fill covers, where it lands and now: all
 * of what it shows, but for what its material lets through (material.ts).
 */
export const ALPHA = "var(--_surface-alpha)";
export const ALPHA_NOW = "var(--_surface-alpha-now)";

/** 1 where its text is its own ink, found on every frame for what shows behind it (`--_surface-placed`). */
const PLACED = "var(--_surface-placed)";

/**
 * A surface's text, and the full ink inside it on a colored surface: its own
 * ink, found on every frame for what shows behind it, where it's placed
 * (`--_surface-placed`); elsewhere the one it eases to and from
 * (keptColor()): the ink it has without paint (`--_surface-ink-rest`) at rest,
 * which keeps the color around it or takes its data-color's as on what it
 * sits on, and its own while a move shows its paint.
 */
export const SURFACE_INK = `color-mix(in oklab, var(--_surface-ink-own) calc(${PLACED} * 100%), var(${keptColor("surface")}))`;

/** How wide a surface's edge is in forced colors: a pixel wherever it shows its paint, one more while it moves. */
const FORCED_EDGE = "calc((var(--_surface-shown) + var(--_surface-rising) + var(--_surface-sinking)) * 1px)";

/**
 * What a position and a move also set: they show the surface's paint, so its
 * text and the full ink inside, which text takes, are its own. A ghost at rest
 * sets none: its text keeps the color around it, and the text inside the full
 * ink around it (`--_surface-ink-kept`), and both ease back to those.
 */
const SHOWS = { [keptColor("surface")]: "var(--_surface-ink-own)", "--_surface-ink-kept": "var(--_surface-ink-own)" };

// Everything a surface draws inside its box and under it, the same layers
// on every surface, each as strong as its position and its move ask, so a
// change from one to another eases layer by layer. It owns box-shadow whole:
// Tailwind's shadow, ring and inset layers don't show on a surface, and a
// focus ring there is an outline.
const shade = (amount: string) => `oklch(0 0 0 / calc(var(--_surface-shade) * ${amount}))`;
/** Inside its box. */
export const INSIDE = layers([
  RIM,
  LINE,
  // A recess's shade, under the edge facing the light, while it's below its parent.
  `inset ${away("var(--_surface-recess)")} var(--_surface-recess-blur) 0 ${shade("var(--_surface-below)")}`,
  LIP,
]);
/** Outside it: a raised surface's contact shadow and the layers it casts, on what it sits on, away from the light. */
export const OUTSIDE = layers([
  `${away("1px")} 2px -1px ${shade("var(--_surface-lit)")}`,
  ...CAST.map(
    ({ reach, blur, strength }) =>
      `${away(`var(--_surface-cast) * ${reach}`)} calc(var(--_surface-cast) * ${blur}) ${shade(`var(--_surface-lit) * ${strength}`)}`,
  ),
]);

/**
 * What a surface paints eases when a prefix changes it, a move or a new
 * position, and so does everything on it: each element eases its own paint,
 * all at once. Never the tone or level, which what sits on it reads. The page
 * is the ground: its paint eases with a new dimmer.
 */
const EASES = ["background-color", "color", "border-color", "box-shadow"];

/** The positions that take steps, and the way each one goes. */
const STEPPED: Record<string, number> = { raised: 1, sunken: -1 };

const STEPS: AspectValue[] = [
  {
    value: "2",
    label: "2",
    when: "A raised or sunken part that reaches the edge of an opposite surface it sits in, so one step would bring it back to the tone around that surface: a slider's fill or thumb in its track (raised-2), a switch's knob, a sunken footer flush with a raised card. The toolbar notes these.",
    description: "Two steps instead of one: twice as far from what it sits on (raised-2, sunken-2).",
  },
  {
    value: "3",
    label: "3",
    when: "The same, inside a surface that itself takes two steps. Rarely needed.",
    description: "Three steps instead of one (raised-3, sunken-3).",
  },
];

const DISTANCES: AspectValue[] = [
  {
    value: "2",
    label: "2",
    when: "A move that must stand out more than every other: a featured card that rises twice as far (hover:up-2). Rarely needed: moves are alike on purpose.",
    description: "Two levels instead of one: up-2 travels twice as far as up.",
  },
  {
    value: "3",
    label: "3",
    when: "Rarer still: a hero element that should leap.",
    description: "Three levels instead of one: up-3 travels three times as far as up.",
  },
];

/**
 * A number a position or a move sets, as much as the page paints
 * (`--config-paint`): all of it at 1; at 0 none, so every surface rests like a
 * ghost on its parent's level, and its tone, its ink and what sits on it are
 * the page's, legible on the ground that shows behind them.
 */
const painted = (value: string) => (value === "0" ? "0" : value === "1" ? `var(${PAINT})` : `calc(${value} * var(${PAINT}))`);

/**
 * What a position sets, whole: a later situation replaces everything an
 * earlier one set. What it draws follows from its level at rest: raised
 * above its parent, sunken below, flat and ground on its plane (ground
 * starting over from the page, with no line). All of it as the page paints.
 */
function position(base: string, steps: number): Record<string, string> {
  return {
    "--_surface-position": painted("1"),
    "--_surface-dz-rest": painted(String((STEPPED[base] ?? 0) * steps)),
    // Ground starts over from the page plane, in its pigment; anything else from its parent.
    "--_surface-from-ground": painted(base === "ground" ? "1" : "0"),
    ...SHOWS,
  };
}

/** What a move sets: how far it moves the element from its position, in levels, as the page paints. */
function move({ base, suffix, share }: ParsedValue): Record<string, string> {
  const levels = (base === "down" ? -1 : 1) * Number(suffix ?? 1);
  return { "--_surface-dz-move": painted(String((levels * (share ?? SHARE)) / 100)), ...SHOWS };
}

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
  const raw = element.getAttribute("data-surface");
  const rest = restToken(surface, raw)?.value;
  const parent = element.parentElement?.closest("[data-surface]");
  if (!view || !rest?.base || !(rest.base in STEPPED) || !parent) return [];
  const style = view.getComputedStyle(element);
  const number = (of: CSSStyleDeclaration, name: string) => Number.parseFloat(of.getPropertyValue(name)) || 0;
  // Its tone at rest: whatever a move is doing to it now aside.
  const tone =
    number(style, "--_surface-l-target") -
    number(style, "--_surface-follow") * number(style, "--_surface-dz-move") * number(style, "--config-surface-step");
  const around = number(view.getComputedStyle(parent), "--_surface-l-parent");
  if (Math.abs(tone - around) > 0.005) return [];
  const own = element.getBoundingClientRect();
  const box = parent.getBoundingClientRect();
  const reaches = own.top <= box.top + 1 || own.left <= box.left + 1 || own.bottom >= box.bottom - 1 || own.right >= box.right - 1;
  const steps = Number(rest.suffix ?? 1);
  if (!reaches || steps >= STEPS.length + 1) return [];
  const parentWord = restToken(surface, parent.getAttribute("data-surface"))?.word;
  return [
    `It reaches the edge of ${describe(parent)}, the ${parentWord ? `${parentWord} ` : ""}surface it sits in, and comes back to the tone around it, so where they meet it doesn't stand out. Take another step: data-surface="${withRest(surface, raw, `${rest.base}-${steps + 1}`)}".`,
  ];
}

/** A surface's tone at rest: where it is, without what a move does to it now. */
const REST_L = `calc(var(--_surface-l-target) - ${rise("var(--_surface-dz-move)")})`;

/** The ground's tone where the dimmer is now, between the darkest ground and the lightest. */
const GROUND_NOW = `calc(var(--config-surface-ground-min) + (var(--config-surface-ground-max) - var(--config-surface-ground-min)) * var(${DIMMER}) / 100)`;

/** The page's luminance, exact, worked out on :root: what's behind a surface that sits on the page. */
const PAGE_Y = "var(--_surface-luminance-page)";

/** A cube root, as CSS takes it. */
const cbrt = (value: string) => `pow(${value}, 0.333333)`;

/** The pigment's tapers toward black and white (a colored one's follow sRGB's edge at its hue: gamut.ts). */
const TAPERS = { dark: "var(--_surface-taper-dark)", light: "var(--_surface-taper-light)", curve: "var(--_surface-taper-curve)" };

/** The pigment's chroma at tone `l`, tapering to 0 at black and white at its rate. */
const chromaAt = (l: string) => `max(0, min(var(--_surface-chroma), ${insideCss(l, "0", TAPERS)}))`;

/**
 * 1 on a fill whose luminance `y` reads as light, which takes dark ink, 0 on
 * one that reads as dark: the side where an ink reaches more contrast on it,
 * or, over a sheet, the sheet's own (`at` is then where that ends). One or the
 * other, never between.
 */
export const lightSide = (y: string, at: string | number = LIGHT_FILL_Y) => `max(0, sign(${y} - ${at}))`;

/** The luminance past which what shows behind what sits on a surface reads as light, there and on its parent. */
export const SWITCH = "var(--_surface-switch)";
export const SWITCH_AROUND = "var(--_surface-switch-parent)";

/**
 * How much of the contrast that every solid fill has room for is left on a
 * tone of luminance `y`, whose ink is dark where `light` is 1: all of it (1)
 * but over a sheet, whose text keeps less. Every floor is kept in that measure.
 */
export const reach = (y: string, light: string) =>
  `min(1, (${light} * (${y} + 0.05) / 0.05 + (1 - ${light}) * 1.05 / (${y} + 0.05)) / ${((LIGHT_FILL_Y + 0.05) / 0.05).toFixed(4)})`;

// The browser composites a fill that fades in or out, or lets light through,
// over what's behind it channel by channel, in sRGB's encoding: luminance
// alone can't tell what shows, a saturated fill's least of all (up to 15% off
// near the switch).

/** A linear sRGB channel, or a luminance, in sRGB's encoding, whose first stretch from black is straight. */
export const encoded = (linear: string) => `max(min(12.92 * ${linear}, 0.04045), 1.055 * pow(${linear}, 0.416667) - 0.055)`;
/** And back, without that stretch: near black, up to 0.0008 more. */
const decoded = (value: string) => `pow((${value} + 0.055) / 1.055, 2.4)`;

/** WCAG's weight of each sRGB channel in luminance. */
const WEIGHTS = [0.2126, 0.7152, 0.0722];

/** Channel `k` of its fill that shows now, linear, from its cones (`--_surface-cone-<i>`). */
const channel = (k: number) => `clamp(0, ${SRGB[k]!.map((weight, cone) => `${weight} * var(--_surface-cone-${cone + 1})`).join(" + ")}, 1)`;

/**
 * The channels of its fill that shows now in sRGB's encoding, weighted as
 * luminance weighs them: what text blends with, channel by channel, so the
 * floors of muted and faint text are kept against it (text.ts).
 */
export const FILL_ENCODED = `(${WEIGHTS.map((weight, k) => `${weight} * var(--_surface-channel-${k + 1})`).join(" + ")})`;

/** The pigment's chroma at the tone that shows now. */
const CHROMA_SHOWN = "var(--_surface-c-shown)";

/** What's behind it where it shows no paint: its parent's luminance, and that in sRGB's encoding. */
export const AROUND_Y = "var(--_surface-luminance-parent)";
export const AROUND = "var(--_surface-around)";

/** Of what's behind it and a fill, in sRGB's encoding, the one that leaves less contrast to the ink on the side it rests on. */
const worse = (fill: string) => `(${AROUND} + clamp(-1 * var(--_surface-light-rest), ${fill} - ${AROUND}, 1 - var(--_surface-light-rest)))`;

/** The ink on side `light` of a fill of luminance `y`: moved toward black or white as far as it takes to keep its contrast there. */
const inkLevel = (y: string, light: string) =>
  `calc(${light} * min(${INK_ON_LIGHT_L}, ${cbrt(`max(0, (${y} + 0.05) / ${INK_RATIO} - 0.05)`)}) + (1 - ${light}) * max(${INK_ON_DARK_L}, ${cbrt(`min(1, ${INK_RATIO} * (${y} + 0.05) - 0.05)`)}))`;

/**
 * Derived paint tokens. Declared on :root and on every surface, so each
 * recomputes them from its own tone and level, and its descendants inherit
 * them. Every color is worked out from the tone painted now
 * (`--_surface-l-now`, which eases where the tone changes) and how much of its
 * paint it shows, on every frame: the ink is found for the fill painted then,
 * with its exact luminance, so the two never disagree.
 */
const tokens: Record<string, string> = {
  // The pigment's chroma at the tone painted now: inside sRGB there.
  "--_surface-c": chromaAt("var(--_surface-l-now)"),
  "--_surface-fill": "oklch(var(--_surface-l-now) var(--_surface-c) var(--_surface-hue))",
  // The tone of the fill that shows now: the one painted, or, while it fades
  // in or out, the tone it has where it's opaque, as its paint eases (from or
  // to the one it starts from, where it shows none).
  "--_surface-l-shown": `clamp(0, (var(--_surface-l-now) - (1 - ${SHOWN_NOW}) * var(--_surface-base)) / max(0.001, ${SHOWN_NOW}), 1)`,
  "--_surface-c-shown": chromaAt("var(--_surface-l-shown)"),
  // Its cone responses, cubed, its luminance, exact, which its ink keeps its
  // contrast against, and its channels in sRGB's encoding.
  ...Object.fromEntries(
    CONES.map(([a, b], index) => [
      `--_surface-cone-${index + 1}`,
      `pow(var(--_surface-l-shown) + ${a} * ${CHROMA_SHOWN} * cos(var(--_surface-hue) * 1deg) + ${b} * ${CHROMA_SHOWN} * sin(var(--_surface-hue) * 1deg), 3)`,
    ]),
  ),
  "--_surface-y": `calc(${WEIGHTS.map((weight, k) => `${weight} * ${channel(k)}`).join(" + ")})`,
  ...Object.fromEntries(WEIGHTS.map((_, k) => [`--_surface-channel-${k + 1}`, encoded(channel(k))])),
  // How much of what's behind it its fill covers, where it lands and now, and
  // what's left of what's behind it, in sRGB's encoding, as the browser blends
  // them. A material that lets light through says both (material.ts).
  "--_surface-alpha": `calc(${SHOWN} * var(--_surface-cover))`,
  "--_surface-alpha-now": SHOWN_NOW,
  "--_surface-around": encoded(AROUND_Y),
  "--_surface-behind": `calc((1 - ${ALPHA}) * ${AROUND})`,
  "--_surface-behind-now": `calc((1 - ${ALPHA_NOW}) * ${AROUND})`,
  // What shows behind what sits on it: its fill over what's behind it.
  "--_surface-encoded": `calc(${ALPHA_NOW} * ${FILL_ENCODED} + (1 - ${ALPHA_NOW}) * var(--_surface-encoded-parent))`,
  // At rest: its tone, its exact luminance and the side its ink takes there.
  "--_surface-l-rest": REST_L,
  "--_surface-c-rest": chromaAt("var(--_surface-l-rest)"),
  "--_surface-y-rest": luminance("var(--_surface-l-rest)", "var(--_surface-c-rest)", "var(--_surface-hue)"),
  "--_surface-light-rest": lightSide("var(--_surface-y-rest)"),
  // The luminance of the fill it lands on.
  "--_surface-c-landed": chromaAt("var(--_surface-l)"),
  "--_surface-y-landed": luminance("var(--_surface-l)", "var(--_surface-c-landed)", "var(--_surface-hue)"),
  "--_surface-encoded-landed": encoded("var(--_surface-y-landed)"),
  // The luminance behind what sits on it, which text keeps its contrast
  // against: its fill's, or, while it shows none (a ghost at rest), what's
  // behind it, whatever its color. A ghost's text where a move shows its fill
  // eases to its own ink once (keptColor()), so that ink is found for what's
  // behind it at rest or its fill, whichever leaves less contrast, and reads
  // on both and all between. Where it lands (`--_surface-luminance`), which
  // colored text and rings inside take and ease to once, and on every frame,
  // as it shows while its fill fades in or out (`--_surface-luminance-now`),
  // which text inside takes, worked out on every frame too.
  "--_surface-luminance": decoded(
    `${ALPHA} * (${PLACED} * var(--_surface-encoded-landed) + (1 - ${PLACED}) * ${worse("var(--_surface-encoded-landed)")}) + var(--_surface-behind)`,
  ),
  "--_surface-luminance-now": `calc(${PLACED} * (${WEIGHTS.map((weight, k) => `${weight} * ${decoded(`${ALPHA_NOW} * var(--_surface-channel-${k + 1}) + var(--_surface-behind-now)`)}`).join(" + ")}) + (1 - ${PLACED}) * ${decoded(`${SHOWN_NOW} * ${worse(encoded("var(--_surface-y)"))} + (1 - ${SHOWN_NOW}) * ${AROUND}`)})`,
  // What its own ink is found for: what shows now where it's placed, where it
  // lands elsewhere; and the side that ink takes: what shows now reads as, or
  // the side of what's behind it at rest, which a move keeps its fill on.
  "--_surface-y-ink": `calc(${PLACED} * var(--_surface-luminance-now) + (1 - ${PLACED}) * var(--_surface-luminance))`,
  "--_surface-light": `calc(${PLACED} * ${lightSide("var(--_surface-luminance-now)", SWITCH)} + (1 - ${PLACED}) * ${lightSide(AROUND_Y, SWITCH_AROUND)})`,
  // Where that side ends: at the ink switch on a solid fill; on a part of a
  // sheet, and on what fades in over one, where the sheet's does (material.ts).
  "--_surface-switch": `calc(${SWITCH_AROUND} + ${ALPHA_NOW} * (1 - sign(var(--_surface-through))) * (${LIGHT_FILL_Y} - ${SWITCH_AROUND}))`,
  "--_surface-reach": reach("var(--_surface-y-ink)", "var(--_surface-light)"),
  // Its ink on that side.
  "--_surface-ink-l": inkLevel("var(--_surface-y-ink)", "var(--_surface-light)"),
  "--_surface-ink-c": `max(0, min(var(--_surface-chroma) * 1.5, (1 - var(--_surface-ink-l)) * ${NEUTRAL.taperLight}, var(--_surface-ink-l) * ${NEUTRAL.taperDark}))`,
  "--_surface-ink": "oklch(var(--_surface-ink-l) var(--_surface-ink-c) var(--_surface-hue))",
  "--_surface-edge": `oklch(var(--_surface-ink-l) var(--_surface-ink-c) var(--_surface-hue) / ${LINE_ALPHA})`,
  // How dark a drop shadow is: it falls on what the surface sits on, so its strength follows the parent
  // tone, and it's the light the surface stops, so as much of it as its fill covers.
  "--_surface-shade": "calc((0.08 + (1 - var(--_surface-l-parent)) * 0.3) * var(--config-surface-shadow) * var(--_surface-cover))",
  // Away from the light, where shadows fall: surface-light is where it comes from, counterclockwise
  // from the right, so 90deg (above) makes it straight down (0, 1) on the screen.
  "--_surface-away-x": "calc(-1 * cos(var(--config-surface-light)))",
  "--_surface-away-y": "sin(var(--config-surface-light))",
  // How far its farthest cast layer falls: the light's distance for each level of height.
  "--_surface-cast": "calc(var(--_surface-height) * var(--config-surface-shadow-distance))",
  // Inside a recess, the edge facing the light shades the floor: further and softer the deeper it
  // is, wherever a move takes it, with the same distance as a cast shadow, scaled to stay close (1px
  // away and 2px of blur a level at the default).
  "--_surface-recess": `calc(max(0, -1 * var(--_surface-dz)) * var(--config-surface-shadow-distance) / ${RECESS_DISTANCE})`,
  "--_surface-recess-blur": `calc(max(0, -1 * var(--_surface-dz)) * var(--config-surface-shadow-distance) / ${RECESS_BLUR})`,
  // Highlight grows with elevation above the ground; surfaces at or below it
  // get none. It shows above its parent, the recess's lip below it.
  "--_surface-zpos": "max(0, var(--_surface-z))",
  "--_surface-rim": `oklch(1 0 0 / calc(min(0.3, var(--config-surface-highlight) * ${RIM_PER_LEVEL} * var(--_surface-zpos)) * var(--_surface-lit)))`,
  "--_surface-lip": `oklch(1 0 0 / calc(var(--config-surface-highlight) * ${LIP_PER_LEVEL} * var(--_surface-below)))`,
  // Closer to the viewer, further from what's below: the cast shadow moves
  // down and spreads with height. The contact shadow at the edge stays crisp.
  "--_surface-height": `min(${MAX_CAST_LEVELS}, var(--_surface-zpos))`,
  // Its level above its parent: where its position puts it and where a move takes it.
  "--_surface-dz": "calc(var(--_surface-dz-rest) + var(--_surface-dz-move))",
  // 1 while a move brings it closer (up) or pushes it in (down), 0 otherwise.
  "--_surface-rising": "clamp(0, var(--_surface-dz-move) * 1000, 1)",
  "--_surface-sinking": "clamp(0, var(--_surface-dz-move) * -1000, 1)",
  "--_surface-shown": "max(var(--_surface-position), var(--_surface-rising), var(--_surface-sinking))",
  // 1 where its text is its own ink, found on every frame for what shows
  // behind it: with a position or while one comes or goes, and on a ghost
  // whose fill, where a move takes it, is across the switch from what's behind
  // it at rest, while it moves and while its fill fades. Its ink changes side
  // where what shows does, where both keep 4.5:1, instead of easing across.
  "--_surface-placed": `max(var(--_surface-position), sign(var(--_surface-position-now)), abs(var(--_surface-light-rest) - ${lightSide(AROUND_Y, SWITCH_AROUND)}) * max(${SHOWN}, sign(${SHOWN_NOW})))`,
  // Whether its shadows show, from its level, whatever moved it: above its
  // parent its top edge is lit and it casts (a raised surface; flat, sunken or
  // a ghost a move takes up), as far as its height, so pushed in it casts less
  // and less; below it, it's a recess (a sunken surface; anything a move
  // pushes in past its parent), as deep as it is.
  "--_surface-lit": "clamp(0, var(--_surface-dz) * 1000, 1)",
  "--_surface-below": "clamp(0, var(--_surface-dz) * -1000, 1)",
  "--_surface-raised": "clamp(0, var(--_surface-dz-rest) * 1000, 1)",
  // The edge line, wherever it shows its paint, a moving ghost too: not on
  // ground, the page plane again, nor on a raised dark fill, which its
  // top-edge light outlines alone.
  "--_surface-line":
    "calc(var(--_surface-shown) * (1 - var(--_surface-raised) * (1 - var(--_surface-light))) * (1 - var(--_surface-from-ground)))",
};

/** What each surface works out as a number, once, for what it and what's in it read: its light and ink, its level, its rest, where the light falls and the page's own tone. */
const NUMBERS = [
  "light", "ink-l", "ink-c", "line", "base", "delta", "ink-l-rest", "limit",
  "same", "dz", "zpos", "height", "shown", "placed", "l-shown", "l-rest", "light-rest",
  "rising", "sinking", "lit", "below", "raised", "shade", "away-x", "away-y",
  "luminance-page", "encoded-page",
];

const surface = defineAspect({
  key: "surface",
  label: "Surface",
  why: "Fixed backgrounds, shadows and hover colors (bg-white, bg-gray-50, shadow-sm, hover:bg-gray-100) look the same wherever they sit: a card in a modal is the same gray as a card on the page, nesting loses its depth, and every control invents its own hover. A surface states its position instead, and its tone, light and shadow follow from what it sits on; its moves follow one law for every element: attention brings it closer, a press pushes it in.",
  description:
    "How the element sits in a physical world: its position on what it's on, and how it moves. Light comes from one direction, above by default: raised catches more of it, sunken less. Attention brings it closer, a press pushes it in.",
  tiles: true,
  values: [
    {
      value: "flat",
      label: "Flat",
      when: "A group on its parent's plane that still needs an edge: outlined panels, table rows, segmented controls, outlined buttons, status badges. Without a visible edge, give it no position.",
      description: "Same plane as what it sits on: takes that tone, separated only by a hairline. Outlined groups, rows, badges.",
    },
    {
      value: "raised",
      label: "Raised",
      when: "Things that sit on top and hold content or take an action: cards, popovers, menus, dialogs, filled buttons. Not layout wrappers, and not every row of a list.",
      description: "Sits above what it's on: one step lighter. The higher it is, the more light on the edge facing the light and the longer its shadow. Cards, popovers, buttons.",
    },
    {
      value: "sunken",
      label: "Sunken",
      when: "What you type into or look into: inputs, search fields, wells, code blocks, progress and slider tracks, a switch's track. Not the body of a card.",
      description: "Recessed into what it's on: one step darker, inner shadow. Inputs, wells, tracks, code.",
    },
    {
      value: "ground",
      label: "Ground",
      when: "Back to the page tone deep in a tree: page regions and full-bleed sections inside a raised shell. Rarely needed.",
      description: "Back to the page tone wherever it is nested. Page regions, full-bleed sections.",
    },
  ],
  suffixes: STEPS,
  suffixGroups: [{ label: "Steps", values: STEPS.map((option) => option.value), appliesTo: Object.keys(STEPPED), ordered: true, noneLabel: "1" }],
  moves: {
    label: "Move",
    values: [
      {
        value: "up",
        label: "Up",
        when: "What people point at or focus: hover:up on buttons, clickable cards and rows, focus:up on fields, focus-within:up on a field's wrapper, group-hover:up on a part that rises with its row.",
        description: `Rises from wherever it is, whatever its position says: ${SHARE}% of a level, so every element rises alike.`,
      },
      {
        value: "down",
        label: "Down",
        when: "What people press or drag: active:down on buttons, toggles, clickable cards and rows; data-dragging:down on a slider's thumb, so it stays pressed while dragged off it.",
        description:
          `Sinks from wherever it is, by ${SHARE}% of a level, so every element sinks alike. A raised surface pushed in casts less and less, and past its parent sinks into a recess as deep as it goes.`,
      },
    ],
    suffixes: DISTANCES,
    share: SHARE,
    // Nothing moves that can't be used: a disabled element, or anything inside
    // one (a part of a disabled button, an item of a disabled menu, what a
    // disabled fieldset holds), but what HTML leaves enabled there: the
    // fieldset's first legend, which can hold the control that turns it on.
    when: ':not(:disabled, [aria-disabled="true"], [aria-disabled="true"] *, :disabled:not(fieldset) *, fieldset:disabled > :not(legend:first-of-type), fieldset:disabled > :not(legend:first-of-type) *)',
    presets: [
      { label: "Hover", token: "hover:up", description: "Rises while the pointer is over it." },
      { label: "Focus", token: "focus:up", description: "Rises while it has focus: a field being typed in." },
      { label: "Press", token: "active:down", description: "Sinks while it's pressed." },
    ],
  },
  settings: [
    {
      key: "surface-ground-min",
      group: "Surface",
      label: "Darkest ground",
      description: "The ground with the dimmer at 0: the darkest the page gets. 0 is black, 1 white.",
      min: 0,
      max: 1,
      step: 0.005,
      default: 0.17,
    },
    {
      key: "surface-ground-max",
      group: "Surface",
      label: "Lightest ground",
      description: "The ground with the dimmer at 100: the lightest the page gets. 0 is black, 1 white.",
      min: 0,
      max: 1,
      step: 0.005,
      default: 0.97,
    },
    {
      key: "surface-step",
      group: "Surface",
      label: "Step",
      description: "One level of elevation: raised is this much lighter than what it sits on, sunken this much darker.",
      min: 0,
      max: 0.15,
      step: 0.001,
      default: 0.03,
    },
    {
      key: "surface-chroma",
      group: "Surface",
      label: "Tint chroma",
      description:
        "Chroma of neutral fills and inks, held inside sRGB at any tint hue: under 0.168 × L toward black and 0.46 × (1 − L) toward white. A surface's own ink keeps under the same lines, whatever its color.",
      min: 0,
      max: 0.06,
      step: 0.001,
      default: 0.008,
    },
    {
      key: "surface-hue",
      group: "Surface",
      label: "Tint hue",
      description: "Hue of the neutral tint, in degrees.",
      min: 0,
      max: 360,
      step: 1,
      default: 260,
    },
    {
      key: "surface-highlight",
      group: "Surface",
      label: "Highlight",
      description:
        "The light on the edge that faces it (the top, with the light above). Each level a surface rises above the ground lights that edge a little more: the closer to the viewer, the brighter. 0 turns it off.",
      min: 0,
      max: 1,
      step: 0.01,
      default: HIGHLIGHT,
    },
    {
      key: "surface-light",
      group: "Surface",
      label: "Light direction",
      description:
        "Where the light comes from, in degrees counterclockwise from the right: 90 is above, 0 the right, 180 the left, 270 below. Past 359 it's 0 again. Every surface follows it: the edge facing it catches the highlight, and shadows fall away from it, inside a recess too.",
      min: 0,
      max: 359,
      step: 1,
      default: 90,
      unit: "deg",
    },
    {
      key: "surface-shadow",
      group: "Surface",
      label: "Shadow",
      description:
        "How dark shadows are, the light's strength: what a raised surface casts and the shade inside a recess, darker on a light ground than on a dark one. 1 as designed, 0 turns them off, 2 twice as dark.",
      min: 0,
      max: 2,
      step: 0.05,
      default: 1,
    },
    {
      key: "surface-shadow-distance",
      group: "Surface",
      label: "Shadow distance",
      description:
        "How far the light is, which is how far a cast shadow reaches: its farthest layer's distance from the surface, away from the light, for each level the surface rises above the ground. Its blur grows with it, so a far light casts a long, soft shadow and a close one a short, crisp one. Inside a recess, the shade under the edge facing the light falls a sixteenth of it and blurs an eighth of it for each level of depth. 0 keeps every shadow right under its surface.",
      min: 0,
      max: 40,
      step: 0.5,
      default: 16,
      unit: "px",
    },
    {
      key: "surface-motion",
      group: "Surface",
      label: "Motion",
      description:
        "How what the attributes paint eases when it changes, on the element that has them: a move, a new value behind a prefix, the dimmer. Fast (80ms) for small things that react at once, Moderate (160ms), Slow (240ms, a little bounce) for large surfaces. Nothing eases under prefers-reduced-motion.",
      min: 0,
      max: MOTIONS.length - 1,
      step: 1,
      default: 1,
      options: MOTIONS,
    },
  ],
  // Where the light is and how strong, edited as one light.
  lightFields: [
    {
      key: "light",
      group: "Surface",
      label: "Light",
      description:
        "Where the light is around the surfaces: the direction it comes from, how far it is and how strong. The edge facing it catches the highlight and every shadow falls away from it; the further it is, the further and softer the shadows reach, and the stronger, the darker they are.",
      parts: { direction: "surface-light", distance: "surface-shadow-distance", strength: "surface-shadow" },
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
      ends: { min: "surface-ground-min", max: "surface-ground-max" },
    },
  ],
  // Surfaces own elevation: strict turns off shadow-* and inset-shadow-*.
  strictTheme: ["shadow", "inset-shadow"],
  eases: EASES,
  // A ghost at rest keeps the color around it, which its text follows, and
  // eases back to it when it stops moving.
  keepsAround: ["color"],
  // Its ink is found on every frame for the tone it paints then and how much
  // of a position shows, which ease in its place: it never eases across its
  // fill, even where a change takes the fill across the ink switch.
  easesThrough: { color: ["--_surface-l-now", "--_surface-position-now", "--_surface-shown-now", "--_surface-ink-kept"] },
  agent: {
    global:
      "Paints <body> with the ground tone and its ink (background and text color) and sets color-scheme. Every border without a color class (border, divide-y) takes the hairline of the surface it's on. The ground follows a dimmer, `--config-surface-dimmer` on <html>: 0 is the darkest ground, 100 the lightest, anything between works, and the page eases to a new one. Without it a dark system starts at 0 and a light one at 100, and a `dark` class or data-theme=\"dark\" on <html> pins it to 0. A background or text color on <html> or <body> fights it: remove it.",
    migrate: [
      "Cards, popovers, dialogs, menus and filled buttons: `raised`. Remove bg-white and shadow-*.",
      "A menu or popover is relative to where it is in the DOM: portaled to <body>, it sits on the ground, not on the dialog that opened it. Portal it into its opener (libraries take a `container`), or, where that can't be done, give it one more step: data-surface=\"raised-2\".",
      "Outlined groups, rows and chips that keep the tone of what they sit on: `flat`. Remove their border-gray-* (the hairline is drawn for them).",
      "Inputs, wells, tracks and code blocks, darker and recessed: `sunken`.",
      "Page regions and full-bleed sections back on the page tone: `ground`. Layout-only wrappers get nothing.",
      "A region that keeps one theme whatever the page has (a dark footer on a light page, a preview pinned to light): `ground`, with the `dark` or `light` class (or data-theme) on the same element. Everything in it follows that ground.",
      "Hover, focus and press styling becomes moves after the position: buttons, clickable cards and rows `hover:up active:down` (data-surface=\"raised hover:up active:down\"), fields `sunken focus:up`, a field's wrapper around an input `focus-within:up`. Ghost buttons, menu items and list rows, with no fill at rest, take the moves alone: data-surface=\"hover:up active:down\". Remove hover:bg-*, active:bg-*, focus:bg-*, hover:shadow-*, active:scale-* and hover:-translate-y-*, and the transition-*, duration-*, ease-* and delay-* classes that timed them: the surface eases its own paint over surface-motion, and a transition class on it would take that away. A transition-transform or transition-opacity stays while the element still animates a transform or opacity (the toolbar's instruction adds a line: while it's there, the surface's changes don't ease); it goes with the active:scale-* that active:down replaces.",
      "A surface owns box-shadow whole: a ring or an inset shadow (ring-*, inset-ring-*, ring-offset-*, inset-shadow-*) doesn't show on it. A focus or selection ring there is an outline, which takes the accent by itself: focus-visible:ring-2 becomes focus-visible:outline-2, and a selected card's aria-selected:ring-2 becomes aria-selected:outline-2. A ring-1 drawn as a card's border goes: the surface draws its line.",
      "A surface that changes with a state takes the state's Tailwind variant as a prefix in the attribute: data-surface={selected ? \"raised\" : undefined} becomes data-surface=\"aria-selected:raised\" (aria-[current=page]:, data-checked:, data-[state=open]: and any other variant work the same), and a breakpoint is md:sunken. Never choose the value in JSX.",
      "Inside a surface, lines lose their color class: border-gray-* → border, divide-gray-* → divide-y (they take the surface's hairline). Text colors become text roles and inks (see data-text).",
      `There's no dark palette to keep: every tone follows the dimmer. Delete dark:bg-*, dark:text-* and dark:border-* as you go. A theme switch sets \`--config-surface-dimmer\` on <html> (0 to 100) instead of a class; to keep \`dark:\` utilities and native controls in step, it also sets the \`dark\` class and color-scheme while the ground is below ${LIGHT_FILL_L}, where the page's ink turns light.`,
    ],
    find: "\\b(dark:)?(bg|border|divide|ring)-(white|black|gray|neutral|zinc|slate|stone)(-[0-9]+)?\\b|\\bshadow(-[a-z0-9]+)?\\b|\\b(hover|active|focus):(bg|shadow|scale|-?translate)-",
    replaces:
      "backgrounds (bg-white, bg-gray-*, bg-neutral-*, dark:bg-*; a brand fill becomes data-color on the same element), the text color on it (text-gray-*, text-white, dark:text-*), border, divide and ring colors, box shadows and rings (shadow-*, inset-shadow-*, ring-*, ring-offset-*), and hover, focus and active styling (hover:bg-*, focus:bg-*, active:bg-*, hover:shadow-*, hover:-translate-y-*, active:scale-* and the like) with the transition-*, duration-*, ease-* and delay-* classes that timed it",
    notes: [
      "It owns background-color, color, border-color and box-shadow: on the element, the attribute wins over any class for them, whatever its variant and even with !important (bg-white, text-gray-900, border-gray-200, shadow-md, hover:bg-gray-50). Remove those classes: they do nothing there. It owns box-shadow whole, so a ring (ring-2, inset-ring-*, ring-offset-*) or an inset shadow doesn't show on it either: a focus or selection ring there is an outline (outline-2, focus-visible:outline-2), which takes the accent by itself. A border class (border, border-2) keeps its width with the surface's line.",
      "Its position is flat, raised, sunken or ground, always measured from the parent, at rest or behind a prefix: data-surface=\"flat md:sunken\" is one step below its parent from md on, not below flat, and data-surface=\"flat hover:sunken\" is sunken on hover, one step below its parent, with no move. raised is one step above what it sits on, sunken one step below; raised-2 and raised-3 (sunken-2, sunken-3) take more. Steps go only with raised and sunken.",
      "One step the other way comes back to the tone around the parent: where the element reaches its parent's edge (a slider's fill or thumb in its track, a switch's knob, a sunken footer flush with a raised card), give it two steps (raised-2).",
      "Its moves are up and down, only after a prefix, measured from wherever the element is: data-surface=\"raised hover:up\" stays raised on hover and rises from there. A prefix replaces only the part it writes (the position or the move), so a selected tab, data-surface=\"hover:up active:down aria-selected:raised\", still rises on hover. When two moves apply at once, the one Tailwind applies last wins: active: comes after hover:, so a press sinks. A move changes the element's level, and its tone follows. Above the parent, the top edge is lit and it casts, as far as its height, whatever the position: a raised surface's grow as it rises and shrink as it's pushed in, and flat or a ghost that rises casts like a raised surface at the level it reaches; a sunken one that rises casts nothing until it's above its parent. Below the parent it's a recess as deep as it is: a sunken one's deepens as it sinks and fades as it rises, and a raised one pushed in past its parent sinks into one. Flat keeps its line. Its ink is found on every frame for the fill painted then, dark or light, never a gray between. Near the ink switch a move changes the tone less, so its fill doesn't cross the switch, and a press on flat or a ghost shows there mostly in its shallow recess; where a fill does cross (a position behind a prefix, a still surface on a moving one), the ink changes side on that frame, and black or white keep 4.58:1 there.",
      "Prefer moves for interaction: a move keeps the element's position, while a position behind hover:, focus: or active: replaces it (flat hover:sunken jumps to sunken, measured from the parent, with no move). Attention brings closer, force pushes in: buttons `hover:up active:down`, fields `focus:up`, a field's wrapper `focus-within:up`, a part that rises with its row `group-hover:up`, a slider's thumb `active:down data-dragging:down` (it stays pressed while dragged off it). Moves never apply to a disabled element (disabled, aria-disabled=\"true\") or to anything inside one: a part of a disabled button, an item of an aria-disabled menu, anything in a disabled fieldset but its first legend, which HTML leaves enabled (a checkbox there can turn the fieldset on).",
      `A move travels ${SHARE}% of its distance, so every element moves alike; -2 and -3 take two and three levels (hover:up-2). A share after \`/\`, 0 to 100, sets it for one element: hover:up-2/50 rises one level. Write a share only where an element must move differently from the rest.`,
      "Without a position, only prefixed tokens (data-surface=\"hover:up active:down\"), the element is a ghost: on its parent's level with no fill, line or shadow, as if it had no attribute, and its text keeps the color around it. While it moves it shows its fill and its line at its new level, as flat draws them, faded in with the move; risen, it casts the shadow of the level it reaches. At rest its text is the color around it, whatever that color is (a data-color, a muted data-text, a class's). While a move shows its fill, its text eases to an ink that reads on both what's behind it and its fill, and leaving the move it eases back to the color around it with its fill, never at once. Ghost buttons, menu items, list rows. A prefixed position paints it in that state: data-surface=\"hover:up active:down aria-[current=page]:raised\" is a raised surface on the current page.",
      "It eases its own paint (background-color, color, border-color, box-shadow) over surface-motion when it changes (a move, a new value behind a prefix, the dimmer), and what sits on it moves with it; nothing eases under prefers-reduced-motion. What its classes change otherwise doesn't ease, as without the attribute. A transition, transition-all, transition-colors or transition-shadow class on it would replace that easing, and so would the duration-*, ease-* and delay-* classes timing them: remove them. A transition-transform or transition-opacity stays while the element animates a transform or opacity, but while it's there the surface's changes don't ease.",
      "Its color is neutral unless data-color is on the same element. A brand fill or text color on it (bg-indigo-600 text-white) does nothing, since it owns the fill, ink and line: the brand becomes data-color on the same element (accent, a hue, or its -tint), or goes. It owns no radius: corners come from data-corner.",
      "What sits on it takes its color: text its ink, borders and dividers without a color class (border, divide-y) its hairline, placeholders the faint ink there. Never write a neutral color, as a gray class or a variable: secondary text is data-text=\"muted\".",
      "A `light` or `dark` class (or data-theme) on a data-surface=\"ground\" gives that region a ground of its own, whatever theme the page has, and everything in it follows; style=\"--config-surface-dimmer: 40\" beside the class puts it anywhere between. Something portaled out of the region to <body> follows the page: give it the same class and ground, or portal it into the region.",
      "It's relative to where it is in the DOM: a menu or popover portaled to <body> sits on the ground, not on the dialog that opened it. Portal it into its opener (libraries take a `container`), or, where that can't be done, give it one more step: data-surface=\"raised-2\".",
      "Never repeat a surface on wrappers that are only layout: a new surface is a new level.",
      "flat, raised, sunken and a moving ghost draw their edge line inside their box (a raised surface on a dark fill only where its top-edge light falls); only the shadows of a surface above its parent fall outside, and ground draws none. A child flush with the edge that paints its own background (a sticky header) covers the line: inset it by 1px (mx-px mt-px).",
    ],
  },
  inspect,
  // A position or a move, whole: what it doesn't set goes back to its default.
  rules: (value): CssRules => {
    if (value.part === "move") return move(value);
    return value.base === null ? {} : position(value.base, Number(value.suffix ?? 1));
  },
  css: ({ selector: S }): CssRules => ({
    // Where the page sits between its darkest and lightest ground, and the ground there.
    ...property(DIMMER.slice(2), { initial: "100" }),
    // Whether the page paints: 1, unless the app turns it off on <html>.
    ...property(PAINT.slice(2), { initial: "1" }),
    ...property("_surface-ground", { initial: "1" }),
    ...property("_surface-l", { initial: "1" }),
    // The tone its level gives it, which `--_surface-l` takes.
    ...property("_surface-l-target", { inherits: false, initial: "1" }),
    // The tone painted now and how much of a position shows, which ease with
    // its paint: every color it paints is worked out from them on every frame.
    ...property("_surface-l-now", { inherits: false, initial: "1" }),
    ...property("_surface-position-now", { inherits: false, initial: "0" }),
    ...property("_surface-shown-now", { inherits: false, initial: "0" }),
    ...property("_surface-z", { initial: "0" }),
    // 1 with a position, at rest or behind a prefix; 0 for a ghost.
    ...property("_surface-position", { inherits: false, initial: "0" }),
    ...property("_surface-from-ground", { inherits: false, initial: "0" }),
    ...property("_surface-turn", { inherits: false, initial: "0" }),
    ...property("_surface-dz-rest", { inherits: false, initial: "0" }),
    ...property("_surface-dz-move", { inherits: false, initial: "0" }),
    ...property("_surface-n", { initial: "1" }),
    ...property("_surface-pigment", { initial: String(NEUTRAL.id) }),
    // How far a level moves its pigment's tone: a number, which the toolbar's check reads.
    ...property("_surface-follow", { initial: "1" }),
    // How light and how dark its pigment gets: the neutral, as light and dark as its level.
    ...property("_surface-lightest", { inherits: false, initial: "9" }),
    ...property("_surface-darkest", { inherits: false, initial: "0" }),
    ...property("_surface-y", { inherits: false, initial: "1" }),
    ...property("_surface-y-rest", { inherits: false, initial: "1" }),
    ...Object.assign({}, ...CONES.map((_, index) => property(`_surface-cone-${index + 1}`, { inherits: false, initial: "1" }))),
    ...Object.assign({}, ...WEIGHTS.map((_, k) => property(`_surface-channel-${k + 1}`, { inherits: false, initial: "1" }))),
    // How much its fill covers of what's behind it while it shows: all of it, unless its material lets light through.
    ...property("_surface-cover", { inherits: false, initial: "1" }),
    ...Object.assign(
      {},
      ...["alpha", "alpha-now", "around", "behind", "behind-now", "encoded-landed"].map((name) => property(`_surface-${name}`, { inherits: false, initial: "0" })),
    ),
    // The share of the light behind it that reaches what sits on it: none, unless its material lets it.
    ...property("_surface-through", { inherits: false, initial: "0" }),
    // The pigment's chroma at the tone painted now, that shows, at rest and where it lands, worked out once.
    ...Object.assign({}, ...["", "-shown", "-rest", "-landed"].map((at) => property(`_surface-c${at}`, { inherits: false, initial: "0" }))),
    // What's behind what sits on it, a number at each surface: where it lands
    // and on every frame, and what its own ink is found for.
    ...property("_surface-luminance", { initial: "1" }),
    ...property("_surface-luminance-now", { initial: "1" }),
    ...property("_surface-encoded", { initial: "1" }),
    ...property("_surface-switch", { initial: String(LIGHT_FILL_Y) }),
    ...property("_surface-reach", { initial: "1" }),
    ...property("_surface-y-landed", { inherits: false, initial: "1" }),
    ...property("_surface-y-ink", { inherits: false, initial: "1" }),
    // The full ink a ghost keeps inside, which eases with its text.
    ...property("_surface-ink-kept", { syntax: "<color>", initial: "black" }),
    // Its light, level, rest and ink and what they're found from, worked out
    // once on each surface. Unregistered, their formulas would be copied into everything
    // that reads them (the edge into every element's border color) and worked
    // out again there, on every element, each time a setting changes.
    ...Object.assign(
      {},
      ...NUMBERS.map((name) => property(`_surface-${name}`, { initial: "0" })),
    ),
    ...property("_surface-ink", { syntax: "<color>", initial: "black" }),
    ...property("_surface-edge", { syntax: "<color>", initial: "transparent" }),

    ":root": {
      "color-scheme": "light",
      [DIMMER]: "100",
      [PAINT]: "1",
      "--_surface-ground": GROUND_NOW,
      "--_surface-l": "var(--_surface-ground)",
      "--_surface-l-target": "var(--_surface-ground)",
      "--_surface-l-now": "var(--_surface-ground)",
      "--_surface-l-parent": "var(--_surface-ground)",
      // The page's luminance, exact: its ground with the tint it has.
      "--_surface-luminance-page": "var(--_surface-y-rest)",
      "--_surface-luminance-parent": PAGE_Y,
      // And in sRGB's encoding, its channels weighted as luminance weighs
      // them: its luminance's, less what its tint's chroma can take from it
      // (gamut.ts).
      "--_surface-encoded-page": `calc(${encoded(PAGE_Y)} - ${ENCODED_GAP} * var(--_surface-c-rest) * var(--_surface-c-rest))`,
      "--_surface-encoded-parent": "var(--_surface-encoded-page)",
      "--_surface-switch-parent": String(LIGHT_FILL_Y),
      "--_surface-n": "var(--_surface-ground)",
      "--_surface-z": "0",
      // The full ink, which text takes: the page's ink, until a surface or a color changes it.
      "--_surface-ink-full": "var(--_surface-ink)",
      "--_surface-ink-kept": "var(--_surface-ink)",
    },
    // A dark system starts at the darkest ground, and so does a dark theme set
    // the usual way. A value on <html> (style="--config-surface-dimmer: 40") wins.
    "@media (prefers-color-scheme: dark)": { ":root": { "color-scheme": "dark", [DIMMER]: "0" } },
    [DARK_SELECTOR]: { "color-scheme": "dark", [DIMMER]: "0" },
    // A region with a theme of its own has a ground of its own, which
    // `ground` starts from and everything on it follows.
    ...Object.fromEntries(REGIONS.map(({ scheme, selector, dimmer }) => [selector, { "color-scheme": scheme, [DIMMER]: dimmer, "--_surface-ground": GROUND_NOW }])),

    // Each surface reads what it sits on: its tone, the neutral tone there, its
    // elevation, its pigment, what shows behind what sits on it (where it lands
    // and, for its material, on every frame) and the light that goes through
    // it. Eleven deep, a level more than the ten that still step apart; every
    // level is a rule, which the CSS's size pays for.
    // A surface deeper still reads the one two levels up.
    ...nestingChain({
      selector: S,
      depth: 11,
      values: {
        "_surface-l": "var(--_surface-ground)",
        "_surface-n": "var(--_surface-ground)",
        "_surface-z": "0",
        "_surface-pigment": String(NEUTRAL.id),
        "_surface-luminance": PAGE_Y,
        "_surface-luminance-now": PAGE_Y,
        "_surface-encoded": "var(--_surface-encoded-page)",
        "_surface-through": "0",
        "_surface-switch": String(LIGHT_FILL_Y),
      },
    }),

    // Level = where its position puts it (raised +1, sunken −1, times its
    // steps) + where a move takes it. The tone follows from the level, and so
    // do the top-edge light and the cast shadow of whatever is above its
    // parent. What a position doesn't change, a ghost has too.
    [S]: {
      // What colors it: its parent's pigment, or the page's for ground. data-color gives it its own.
      "--_surface-pigment": PIGMENT_AROUND,
      // The neutral tone here: the light at this spot, for any pigment that starts on it.
      "--_surface-n": `clamp(0, calc(${N_FROM} + ${levelDelta(N_FROM)}), 1)`,
      "--_surface-same": `calc((1 - ${FROM_GROUND}) * ${samePigment("var(--_surface-pigment)", "var(--_surface-pigment-parent)")})`,
      // On the page plane, ground takes its pigment's tone there: the page's, unless data-color is on it.
      "--_surface-base": BASE_L,
      "--_surface-delta": `calc(var(--_surface-follow) * ${levelDelta("var(--_surface-base)")})`,
      "--_surface-l-target": SURFACE_L_TARGET,
      // The ink it has at rest.
      "--_surface-ink-l-rest": inkLevel("var(--_surface-y-rest)", "var(--_surface-light-rest)"),
      // The tone it paints, which what sits on it steps from: its level's,
      // unless a move would take it toward the switch past the tone where the
      // ink it has at rest still reaches MOVE_RATIO, on that side: black or
      // white with a position, as its ink follows its fill; on a ghost, the
      // ink for its fill at rest, so the color around it, which its text eases
      // back to, reads on it. Found from its luminance at rest, whose cube root
      // moves with its tone. A fill at rest never moves.
      "--_surface-limit": `calc(var(--_surface-l-rest) + ${cbrt(`max(0, ((1 - var(--_surface-position)) * pow(var(--_surface-ink-l-rest), 3) + var(--_surface-position) * (1 - var(--_surface-light-rest)) + 0.05) * pow(${MOVE_RATIO}, var(--_surface-light-rest) * 2 - 1) - 0.05)`)} - ${cbrt("var(--_surface-y-rest)")})`,
      "--_surface-l":
        "clamp(calc(var(--_surface-light-rest) * min(var(--_surface-limit), var(--_surface-l-rest))), var(--_surface-l-target), calc(1 - (1 - var(--_surface-light-rest)) * (1 - max(var(--_surface-limit), var(--_surface-l-rest)))))",
      // The tone painted now and how much of a position shows: those, eased
      // where they change.
      "--_surface-l-now": "var(--_surface-l)",
      "--_surface-position-now": "var(--_surface-position)",
      "--_surface-shown-now": "var(--_surface-shown)",
      "--_surface-z": `calc((1 - var(--_surface-from-ground)) * var(--_surface-z-parent) + var(--_surface-dz))`,
      // Its ink on its own fill (data-color makes it the color on a tint), and
      // without paint the color around it (data-color's own on a colored ghost).
      "--_surface-ink-own": "var(--_surface-ink)",
      "--_surface-ink-rest": "currentColor",
      // The full ink inside, which text takes: its own ink where it's placed;
      // elsewhere its own where a move shows its paint and the full ink around
      // it at rest, eased between (`--_surface-ink-kept`, inherited).
      "--_surface-ink-full": `color-mix(in oklab, var(--_surface-ink-own) calc(${PLACED} * 100%), var(--_surface-ink-kept))`,
      // Its text: the ink it has without paint, its own where a position or a
      // move shows its paint (SHOWS), through a variable that eases instead
      // of color, so at rest it follows the color around it (keptColor()).
      [keptColor("surface")]: "var(--_surface-ink-rest)",
      // Paint. Important, so the attribute wins over any class (bg-white,
      // hover:bg-gray-100, shadow-md!, ring-2) and over unlayered CSS; a ghost
      // at rest paints nothing and keeps the color around it. While any of a
      // position shows, its text is its ink, found on every frame for what
      // shows behind it, so a position that comes or goes across the switch
      // changes its side there, where both keep 4.5:1, never easing across.
      "background-color": `${fade("var(--_surface-fill)", ALPHA)} !important`,
      color: `${SURFACE_INK} !important`,
      "border-color": "var(--_surface-edge) !important",
      "box-shadow": `${layers([INSIDE, OUTSIDE])} !important`,
    },

    [`:root, ${S}`]: tokens,

    // Forced colors (a high-contrast theme) paint fills in the system's colors
    // and drop every shadow, and with them the edge a surface draws: an outline
    // of the system's text color draws it instead, inside the box like the
    // edge, over any outline class (outline-none would take it away). With
    // keyboard focus it's the system's focus ring, outside the box, whatever
    // the element's own focus style does: a ring (a shadow) doesn't show there.
    "@media (forced-colors: active)": {
      [S]: {
        outline: `${FORCED_EDGE} solid CanvasText !important`,
        "outline-offset": `calc(-1 * ${FORCED_EDGE}) !important`,
      },
      [`${S}:focus-visible`]: {
        outline: "2px solid Highlight !important",
        "outline-offset": "0px !important",
      },
    },

    // The page is the ground, whose paint a new dimmer eases.
    body: {
      "background-color": "var(--_surface-fill)",
      color: "var(--_surface-ink)",
      [easesVariable("surface")]: EASES.join(", "),
    },

    // What sits on a surface takes its color: a border or a divider without
    // a color class draws the hairline there (a placeholder, the faint ink: text.ts).
    // After preflight's `border: 0 solid`, at the same specificity, so any class wins.
    "*, ::before, ::after, ::backdrop, ::file-selector-button": { "border-color": "var(--_surface-edge)" },
  }),
});

export default surface;

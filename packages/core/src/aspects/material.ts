import { property } from "../chain.ts";
import { defineAspect } from "../define.ts";
import { fade, SHEET_EDGE, VIVID } from "../edge.ts";
import type { CssRules } from "../types.ts";
import { LIGHT_FILL_Y } from "../theme.ts";
import { ALPHA, ALPHA_NOW, AROUND, AROUND_Y, encoded, FILL_ENCODED, INSIDE, lightSide, OUTSIDE, SHOWN, SHOWN_NOW, SWITCH_AROUND } from "./surface.ts";

// Material is what light does at a surface: it stops there (solid), or goes
// through, so what's behind it shows: frosted (glass) or clear (liquid). A
// material is three numbers: how much it lets through (clarity), how much it
// softens it (blur) and how much its edge bends it (bend). Glass and liquid
// have the ones that make them, drawn by surfacent/material, Apple's regular
// and clear glass. An app can name others in its `@plugin` block.
//
// Legibility comes first. Anything can be behind glass, from black to white, so
// nothing on it counts on what's there. Glass keeps as much of its own fill as
// its text needs over the worst of it, and clarity is the share it lets go of
// the rest: at 1 it's as clear as its text allows, at 0 solid. That depends on
// its tone alone. Then it tells what sits on it the tone it has over the worst
// of what could be behind it (`--_surface-luminance-now` and what comes with
// it), and every ink, line, color and ring is found for that tone, as on any
// surface, but for two thirds of the contrast it keeps on a solid one
// (`--_surface-reach`): 3:1 for text, which is as close to Apple's glass, that
// keeps none, as text that always reads allows. Which ink that is, white or
// black, is up to the sheet's own fill (`--_surface-switch`), never to the
// worst behind it, so no move of the element changes its text's side.
//
// The surface's level does the rest. It's how far the sheet is from what's
// behind it, which already says where its shadow falls: the further, the
// softer what shows through, and the more its edge bends it, outwards where it
// rises from its parent, inwards where it sinks, not at all where it's flat.
// The shadow falls where a solid surface's would, and is as dark as the sheet
// is opaque: the light that goes through it isn't missing below.
//
// What sits on the sheet without standing out of it is part of it: flat is a
// line on it, sunken a recess in it, and what a move shows a tone of it. A
// raised surface, one of another color and the ground are pieces of their own,
// solid, with everything on them. data-material on any of them makes a sheet
// of its own.

/** The material an app's own ones are like: what they don't set is its. */
const GLASS = "glass";
const LIQUID = "liquid";
const SOLID = "solid";

/**
 * The contrast text keeps on glass over the worst that could be behind it:
 * WCAG's for large text. Apple's glass keeps none, so this is as close to it
 * as text that always reads allows. Aimed 4% higher.
 */
const FLOOR = 3;
const RATIO = FLOOR * 1.04;
/** The darkest luminance where black ink keeps `ratio`, and the lightest where white ink does. */
const darkest = (ratio: number) => 0.05 * ratio - 0.05;
const lightest = (ratio: number) => 1.05 / ratio - 0.05;
const encodedNumber = (y: number) => 1.055 * y ** (1 / 2.4) - 0.055;
/** In sRGB's encoding, the first, and how far from white the second is. */
const LIGHT_LEAST = encodedNumber(darkest(RATIO));
const DARK_LEAST = 1 - encodedNumber(lightest(RATIO));

/**
 * The most a fill can let through and keep its text legible: over black where
 * it's light (`light` 1), which takes black ink, over white where it's dark.
 * `weighed` is its channels in sRGB's encoding, weighted as luminance weighs
 * them, and `tone` its luminance there: a colored fill over black is at least
 * as light as the first says, and over white at most as light as the second.
 */
const open = (light: string, weighed: string, tone: string) =>
  `max(0, 1 - (${DARK_LEAST.toFixed(4)} - ${(DARK_LEAST - LIGHT_LEAST).toFixed(4)} * ${light}) / (${light} * ${weighed} + (1 - ${light}) * (1 - ${tone})))`;

/** 1 where the sheet's fill is light, where it lands and now: the worst behind it is then black (0), else white (1). */
const LIGHT = "var(--_material-light)";
const LIGHT_NOW = "var(--_material-light-now)";
const LANDED = "var(--_surface-encoded-landed)";
/** The share of what's behind the sheet that reaches what sits there: a part of it passes on what it gets. */
const THROUGH = "var(--_surface-through)";
/** 1 where the sheet lets anything through, or still does. */
const GLASSY = `sign(${THROUGH} + var(--_material-clarity-now) * var(--_surface-position-now))`;
/** What shows of what's behind it: the worst that could be there where the sheet lets it through, what it sits on where it paints nothing. */
const behind = (shown: string, alpha: string, light: string, around: string) => `(${shown} - ${alpha}) * (1 - ${light}) + (1 - ${shown}) * ${around}`;

const SELF = "[data-material]";
/** A sheet, and the surfaces on one. */
const SHEET = `[data-surface]${SELF}`;
const PART = `${SELF} [data-surface]:not(${SELF})`;
/**
 * A sheet paints itself on a layer of its own, under its content
 * (`::before`), so that a sheet inside it still sees what's behind both, and
 * a fixed element inside it isn't caught in its filter. These have no such
 * layer (a field, a picture), or would scroll it away with their content (a
 * menu whose classes make it scroll): they carry the filter themselves.
 */
const PLAIN = ["input", "textarea", "select", "img", "svg", "video", "canvas", "iframe", ...["auto", "scroll", "x", "y"].map((end) => `[class*="flow-${end}"]`)].join(", ");
const LAYERED = `${SHEET}:not(${PLAIN})`;

const filter = { "-webkit-backdrop-filter": "var(--_material-filter) !important", "backdrop-filter": "var(--_material-filter) !important" };

/** A material's number `what`, from the page's settings: its own, or glass's where an app's own sets none. */
const setting = (name: string, what: string) =>
  name === GLASS || name === LIQUID ? `var(--config-material-${name}-${what})` : `var(--config-material-${name}-${what}, var(--config-material-${GLASS}-${what}))`;

// Toolbar check: a sheet that isn't one, and one that its place or its content takes away.
function inspect(element: Element): string[] {
  const view = element.ownerDocument.defaultView;
  if (!view || !element.hasAttribute("data-material")) return [];
  if (!element.hasAttribute("data-surface")) {
    return ['It has data-material but no data-surface, so there is no surface for it to be the material of. Give it a position, like data-surface="raised", or remove data-material.'];
  }
  if (element.matches(PLAIN)) return [];
  const style = view.getComputedStyle(element);
  const notes: string[] = [];
  if (style.position === "static") {
    notes.push("A class makes it static, so its sheet fills the positioned element around it instead: use relative.");
  }
  if (/auto|scroll/.test(`${style.overflowX} ${style.overflowY}`)) {
    notes.push("It scrolls, and its sheet scrolls away with its content: scroll it with a class (overflow-y-auto), or scroll an element inside it.");
  }
  if (Number.parseFloat(style.borderTopWidth) > 0) {
    notes.push("Its sheet doesn't reach under its border: remove the border class, since the surface draws its own line.");
  }
  return notes;
}

/** A registered number an element has on the page. */
const read = (element: Element, name: string) => Number(element.ownerDocument.defaultView?.getComputedStyle(element).getPropertyValue(name)) || 0;

/** Whether a surface without the attribute is solid where it sits: what its parent lets through would show in it otherwise, unless it's a piece of its own (PART's rule, in `css`). */
function solidAlone(element: Element): boolean {
  const parent = element.parentElement?.closest("[data-surface]");
  if (!parent || read(parent, "--_surface-through") === 0) return true;
  return read(element, "--_surface-dz-rest") > 0 || read(element, "--_surface-from-ground") > 0 || read(element, "--_surface-pigment") !== read(parent, "--_surface-pigment");
}

export default defineAspect({
  key: "material",
  label: "Material",
  why: "A translucent fill with a blur (bg-white/70 backdrop-blur-md) reads over what it was tried on and nowhere else, needs another one for the dark page, and every bar picks its own blur. A material says what light does at the surface: glass keeps as much of its own tone as its text needs over anything, from black to white, and its blur and its shadow follow from how high it sits.",
  description:
    "What the surface is made of: solid stops the light, glass lets it through, frosted, and liquid, clear. The further it is from what's behind it, the softer that looks, as its shadow is longer. An app can name more in its `@plugin` block.",
  values: [
    {
      value: GLASS,
      label: "Glass",
      when: "What floats over content that moves or shows under it, where a glimpse of it helps: a sticky header, a toolbar over a map or a photo, a menu, a player's controls. Not a card on a plain page, which has nothing to show, nor a page of text.",
      description:
        "Frosted: shows what's behind it, softened, and more so the higher it sits, with its edge bending it like a lens. It keeps as much of its own tone as the text on it needs over anything: the least on a light page, the most near the middle of the dimmer. Its shadow falls where a solid one's does, lighter, since light goes through it.",
    },
    {
      value: LIQUID,
      label: "Liquid",
      when: "A few controls over a picture, a video or a map that is the point of the screen: a player's buttons, a close button on a photo, a price on a team's art. Where text sits over other text, glass.",
      description: "Clear: shows what's behind it almost as sharp as it is, and bends it more at its edge. It lets through as much as the text on it can spare, as glass does.",
    },
    {
      value: SOLID,
      label: "Solid",
      when: "Back to solid behind a prefix (glass md:solid), or a part of a sheet that must hide what's behind it. A surface that isn't on glass is solid without it.",
      description: "Stops the light: it hides what's behind it, as any surface does without the attribute.",
    },
  ],
  named: GLASS,
  defaultValue: SOLID,
  defaultHolds: solidAlone,
  // With only prefixed values, solid until one applies: a header that turns to glass once the page scrolls.
  restDefault: SOLID,
  // What an element is made of changes with where it is (scrolled, open), not because someone points at it.
  inStates: "conditions",
  layer: "::before",
  settings: [
    {
      key: "material-clarity",
      group: "Material",
      label: "Clarity",
      description: "How much of what each material lets through the page takes, for all of them at once: 1 as each one says, 0 makes every surface solid.",
      min: 0,
      max: 1,
      step: 0.01,
      default: 1,
    },
    {
      key: "material-glass-clarity",
      group: "Material",
      label: "Glass clarity",
      description:
        "How much of what's behind it glass lets through, as a share of the most that keeps the text on it legible over anything, from black to white: 0 is solid, 1 all of it. That most depends on its tone: more on a light or a dark page than near the middle of the dimmer.",
      min: 0,
      max: 1,
      step: 0.01,
      default: 1,
    },
    {
      key: "material-glass-blur",
      group: "Material",
      label: "Glass blur",
      description: "How soft what's behind glass looks where it sits on the ground, and as much again for each level above it: twice as soft on a raised surface on the page. From 2.5px it's frosted, under 0.75px clear.",
      min: 0,
      max: 40,
      step: 0.5,
      default: 4,
      unit: "px",
    },
    {
      key: "material-glass-bend",
      group: "Material",
      label: "Glass bend",
      description:
        "How much the edge of glass bends what's behind it, like a lens: outwards where it rises from what it sits on, more the higher it is, inwards where it sinks, not at all where it's flat. 0 is a plain sheet. It takes surfacent/material in the app; without it, glass is a plain blur.",
      min: 0,
      max: 2,
      step: 0.05,
      default: 1,
    },
    {
      key: "material-liquid-clarity",
      group: "Material",
      label: "Liquid clarity",
      description: "How much of what's behind it liquid lets through, as a share of the most that keeps the text on it legible over anything: 0 is solid, 1 all of it.",
      min: 0,
      max: 1,
      step: 0.01,
      default: 1,
    },
    {
      key: "material-liquid-blur",
      group: "Material",
      label: "Liquid blur",
      description: "How soft what's behind liquid looks where it sits on the ground, and as much again for each level above it. Under 0.75px it's clear, from 2.5px as frosted as glass.",
      min: 0,
      max: 40,
      step: 0.5,
      default: 0.5,
      unit: "px",
    },
    {
      key: "material-liquid-bend",
      group: "Material",
      label: "Liquid bend",
      description: "How much the edge of liquid bends what's behind it, as glass's does: outwards where it rises, inwards where it sinks, not at all where it's flat. It takes surfacent/material in the app; without it, liquid is a plain, clear sheet.",
      min: 0,
      max: 2,
      step: 0.05,
      default: 1,
    },
  ],
  // Its fill, its filter and its bend ease through the numbers they're made of, on the element.
  eases: ["backdrop-filter"],
  easesThrough: { "backdrop-filter": ["--_material-clarity-now", "--_material-soft", "--_material-edge"] },
  agent: {
    migrate: [
      "A translucent panel with a blur (bg-white/70 backdrop-blur-md, dark:bg-black/50, supports-[backdrop-filter]:bg-background/60): `glass`, beside its data-surface. The blur and the translucent fill go, on every theme.",
      "A header that turns translucent once the page scrolls takes that state's prefix: data-material=\"data-scrolled:glass\", solid until then.",
      "A scrim behind a dialog (bg-black/40, with a blur or without) isn't a surface: it stays in classes.",
    ],
    find: "\\bbackdrop-(blur|brightness|contrast|filter|grayscale|hue-rotate|invert|opacity|saturate|sepia)\\b",
    replaces: "backdrop filters (backdrop-blur-*, backdrop-saturate-* and the like) on a surface, with the translucent fill they came with (bg-white/70, dark:bg-black/50), which data-surface already owns",
    notes: [
      "It goes on a surface, beside data-surface, which still gives its position, its ink and its shadow; without data-surface it does nothing.",
      "Text on glass reads over anything, and nothing has to be done for it: glass keeps enough of its own tone for the ink on it to have 3:1 over the worst that could be behind it, black or white, and every ink, line and color there is found for that. That's two thirds of what text keeps on a solid surface, so what's small and has to be read (a paragraph, a caption, a price) sits on a `raised` piece on the sheet, or not on glass. Never add a scrim, a text shadow or a darker fill, and never set how clear one element is.",
      "Text in a color has no contrast to spare for it on glass, so it comes out black or white, whatever its data-color; an icon keeps some of its color. A status that has to show its color sits on a `raised` piece on the sheet.",
      'How much glass lets through depends on its tone. A solid color sits where it lets the least through, so glass of one is nearly solid: colored glass is a tint, data-color="accent-tint".',
      "What doesn't stand out of a sheet is part of it: on glass, `flat` is a line, `sunken` a recess and a ghost's hover a tone of it. A `raised` surface, one with another data-color and `ground` are solid pieces, and so is everything on them. `data-material` on one of them makes it a sheet of its own, and `solid` closes a part.",
      "How high it sits says how soft what's behind it looks: its material's blur, and as much again for each level above the ground, so `hover:up` softens it a little more. Its shadow falls where a solid surface's does, as dark as the sheet is opaque.",
      "An app names more materials in its `@plugin` block, each by what it changes from glass: `material-fog-clarity: 0.4; material-fog-blur: 30;` makes data-material=\"fog\". Use the ones the app has, and never name one for a single element.",
      "Glass and liquid bend what's behind them along their edge, like a lens, and take their light there (`material-glass-bend`, `material-liquid-bend`). That takes `import \"surfacent/material\"` once in the app's client entry: without it, or without WebGL, they are a plain blur. With it, a small neutral sheet (a bar, a button) also turns dark or light, its text with it, where what's behind it is too dark or too light for the page's side.",
      "The sheet is painted on the element's ::before, so before:* classes do nothing on it. The element is `relative` unless a class places it (fixed, sticky, absolute), it needs no border class (the surface draws its line), and one that scrolls takes its overflow from a class (overflow-y-auto).",
      "Under prefers-reduced-transparency and in forced colors every material is solid.",
    ],
  },
  inspect,
  // The three numbers of the material a word names. Solid lets nothing through.
  rules: ({ base }): CssRules =>
    base === SOLID || base === null
      ? { "--_material-clarity": "0", "--_material-blur": "0px", "--_material-bend": "0" }
      : {
          "--_material-clarity": `calc(var(--config-material-clarity) * ${setting(base, "clarity")})`,
          "--_material-blur": setting(base, "blur"),
          "--_material-bend": setting(base, "bend"),
        },
  css: (): CssRules => ({
    ...Object.assign(
      {},
      ...["clarity", "clarity-now", "bend", "edge", "light", "light-now", "open"].map((name) => property(`_material-${name}`, { inherits: false, initial: "0" })),
      ...["blur", "soft"].map((name) => property(`_material-${name}`, { syntax: "<length>", inherits: false, initial: "0px" })),
    ),

    // The most a fill here can let through, where it lands.
    [`${SHEET}, ${PART}`]: {
      "--_material-light": lightSide("var(--_surface-y-landed)"),
      "--_material-open": open(LIGHT, LANDED, LANDED),
    },

    // A sheet lets through its material's share of that, where it has a
    // position: what a move shows without one is solid. What it says of itself
    // is its fill over the worst that could be behind it, black under a light
    // fill and white under a dark one, where it lands and on every frame, as
    // its tone, its clarity and its position ease.
    [SHEET]: {
      "--_surface-through": "calc(var(--_material-clarity) * var(--_surface-position))",
      "--_surface-cover": `calc(1 - var(--_material-open) * ${THROUGH})`,
      "--_surface-behind": `calc(${behind(SHOWN, ALPHA, LIGHT, AROUND)})`,
      "--_material-clarity-now": "var(--_material-clarity)",
      // Before any of its fill shows, the side it lands on.
      "--_material-light-now": `max(${lightSide("var(--_surface-y)")}, (1 - sign(${SHOWN_NOW})) * ${LIGHT})`,
      "--_surface-alpha-now": `calc(${SHOWN_NOW} * (1 - ${open(LIGHT_NOW, FILL_ENCODED, encoded("var(--_surface-y)"))} * var(--_material-clarity-now) * var(--_surface-position-now)))`,
      "--_surface-behind-now": `calc(${behind(SHOWN_NOW, ALPHA_NOW, LIGHT_NOW, AROUND)})`,
      "--_surface-encoded": `calc(${ALPHA_NOW} * ${FILL_ENCODED} + ${behind(SHOWN_NOW, ALPHA_NOW, LIGHT_NOW, "var(--_surface-encoded-parent)")})`,
      // Its ink is the one its own fill takes, whatever is behind it, while
      // that keeps FLOOR: over the worst, the tone may be past the ink switch.
      "--_surface-switch": `calc(${GLASSY} * (${lightest(FLOOR).toFixed(4)} - ${(lightest(FLOOR) - darkest(FLOOR)).toFixed(4)} * ${LIGHT_NOW}) + (1 - ${GLASSY}) * (${SWITCH_AROUND} + ${SHOWN_NOW} * (${LIGHT_FILL_Y} - ${SWITCH_AROUND})))`,
      // How soft what shows through is, and how far its edge bends it: the
      // material's, by how far the sheet is from the ground, and the way it
      // leaves its parent's level. Nothing where nothing goes through.
      "--_material-soft": `calc(var(--_material-blur) * (1 + var(--_surface-height)) * sign(${THROUGH}))`,
      "--_material-edge": `calc(var(--_material-bend) * clamp(-1, var(--_surface-dz), 1) * (1 + max(var(--_surface-height), -1 * var(--_surface-dz))) / 2 * sign(${THROUGH}))`,
      "--_material-filter": `blur(var(--_material-soft)) saturate(calc(1 + ${VIVID} * var(--_surface-position-now)))`,
    },

    // A surface on a sheet gets the light its parent lets through, unless it's
    // a piece of its own. Flat covers none of it; anything on another level
    // shows its tone, as opaque as a sheet of it would be, which eases with its
    // fill. Its ink is found on every frame for what shows through it then.
    [PART]: {
      "--_material-light": lightSide(AROUND_Y, SWITCH_AROUND),
      "--_surface-through": "calc(var(--_surface-same) * (1 - var(--_surface-raised)) * var(--_surface-through-parent))",
      "--_surface-cover": `calc(1 - sign(${THROUGH}) * (1 - sign(abs(var(--_surface-dz))) * (1 - var(--_material-open) * ${THROUGH})))`,
      "--_surface-alpha-now": ALPHA,
      "--_surface-behind-now": `calc((1 - ${ALPHA_NOW}) * ${encoded("var(--_surface-luminance-now-parent)")})`,
      "--_surface-edge": SHEET_EDGE,
      "--_material-eases": "--_surface-alpha-now",
    },

    // The sheet's layer: its fill as it is on this frame, over what its filter
    // makes of what's behind it, and what the surface draws inside its box. The
    // shadow it casts stays the element's own.
    [LAYERED]: {
      isolation: "isolate",
      "--_material-fill": fade("var(--_surface-fill)", ALPHA_NOW),
      "background-color": "transparent !important",
      "box-shadow": `${OUTSIDE} !important`,
    },
    // What the browser places on top of the page (a dialog, a popover) keeps its place.
    [`${LAYERED}:not(dialog, [popover])`]: { position: "relative" },
    [`${LAYERED}::before`]: {
      all: "unset !important",
      content: '"" !important',
      position: "absolute !important",
      inset: "0 !important",
      "z-index": "-1 !important",
      "border-radius": "inherit !important",
      "background-color": "var(--_material-fill) !important",
      "--_surface-edge": SHEET_EDGE,
      "box-shadow": `${INSIDE} !important`,
      transition: "inherit !important",
      "transition-property": "box-shadow !important",
      ...filter,
    },
    [`${SHEET}:is(${PLAIN})`]: filter,

    // Whoever asks for less transparency, or for the system's colors, gets solid surfaces.
    "@media (prefers-reduced-transparency: reduce), (forced-colors: active)": {
      [SELF]: { "--config-material-clarity": "0" },
      [SHEET]: { "--_material-filter": "none" },
    },
  }),
});

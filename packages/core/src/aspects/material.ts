import { property } from "../chain.ts";
import { defineAspect } from "../define.ts";
import { fade, SHEET_EDGE, VIVID } from "../edge.ts";
import type { CssRules } from "../types.ts";
import { ALPHA, ALPHA_NOW, AROUND, encoded, FILL_ENCODED, INK_RATIO, INSIDE, lightSide, OUTSIDE, SHOWN, SHOWN_NOW } from "./surface.ts";

// Material is what light does at a surface: it stops there (solid), or goes
// through (glass), so what's behind it shows. A material is three numbers: how
// much it lets through (clarity), how much it softens it (blur) and how much
// its edge bends it (bend). An app can name others in its `@plugin` block.
//
// Legibility comes first. Anything can be behind glass, from black to white, so
// nothing on it counts on what's there. Glass keeps as much of its own fill as
// its text needs over the worst of it, and clarity is the share it lets go of
// the rest: at 1 it's as clear as its text allows, at 0 solid. That depends on
// its tone alone, so near the middle of the dimmer, where no ink has contrast
// to spare, it closes by itself. Then it tells what sits on it the tone it has
// over the worst of what could be behind it (`--_surface-luminance-now` and
// what comes with it), and every ink, line, color and ring is found for that
// tone, as on any surface.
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
const SOLID = "solid";

const encodedNumber = (y: number) => 1.055 * y ** (1 / 2.4) - 0.055;
/** In sRGB's encoding, the darkest tone where black ink keeps INK_RATIO, and how far from white the lightest one is where white ink does. */
const LIGHT_LEAST = encodedNumber(0.05 * INK_RATIO - 0.05);
const DARK_LEAST = 1 - encodedNumber(1.05 / INK_RATIO - 0.05);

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

/** A material's number `what`, from the page's settings: its own, or glass's where it sets none. */
const setting = (name: string, what: string) => {
  const like = `var(--config-material-${GLASS}-${what})`;
  return name === GLASS ? like : `var(--config-material-${name}-${what}, ${like})`;
};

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
    "What the surface is made of: solid stops the light, glass lets it through, so what's behind it shows, softened. The further it is from what's behind it, the softer that looks, as its shadow is longer. An app can name more in its `@plugin` block.",
  values: [
    {
      value: GLASS,
      label: "Glass",
      when: "What floats over content that moves or shows under it, where a glimpse of it helps: a sticky header, a toolbar over a map or a photo, a menu, a player's controls. Not a card on a plain page, which has nothing to show, nor a page of text.",
      description:
        "Shows what's behind it, blurred, and more so the higher it sits. It keeps as much of its own tone as the text on it needs over anything, so near the middle of the dimmer it closes by itself. Its shadow falls where a solid one's does, lighter, since light goes through it.",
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
        "How much of what's behind it glass lets through, as a share of the most that keeps the text on it legible over anything, from black to white: 0 is solid, 1 all of it. That most depends on its tone: a lot on a light or a dark page, nothing near the middle of the dimmer.",
      min: 0,
      max: 1,
      step: 0.01,
      default: 0.5,
    },
    {
      key: "material-glass-blur",
      group: "Material",
      label: "Glass blur",
      description: "How soft what's behind glass looks where it sits on the ground, and as much again for each level above it: twice as soft on a raised surface on the page.",
      min: 0,
      max: 40,
      step: 0.5,
      default: 12,
      unit: "px",
    },
    {
      key: "material-glass-bend",
      group: "Material",
      label: "Glass bend",
      description:
        "How much the edge of glass bends what's behind it, like a lens: outwards where it rises from what it sits on, more the higher it is, inwards where it sinks, not at all where it's flat. 0 is a plain sheet. It takes surfacent/material in the app; without it, glass is the same, unbent.",
      min: 0,
      max: 2,
      step: 0.05,
      default: 0,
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
      "It goes on a surface, beside data-surface, which still gives its position, its tone, its line and its shadow; without data-surface it does nothing.",
      "Text on glass reads over anything, and nothing has to be done for it: glass keeps enough of its own tone for the ink on it to have 4.5:1 over the worst that could be behind it, black or white, and every ink, line and color there is found for that. So never add a scrim, a text shadow or a darker fill, and never set how clear one element is.",
      'How much glass lets through depends on its tone, and near the middle of the dimmer it closes by itself. A solid color sits there, so glass of one is as good as solid: colored glass is a tint, data-color="accent-tint".',
      "What doesn't stand out of a sheet is part of it: on glass, `flat` is a line, `sunken` a recess and a ghost's hover a tone of it. A `raised` surface, one with another data-color and `ground` are solid pieces, and so is everything on them. `data-material` on one of them makes it a sheet of its own, and `solid` closes a part.",
      "How high it sits says how soft what's behind it looks: its material's blur, and as much again for each level above the ground, so `hover:up` softens it a little more. Its shadow falls where a solid surface's does, as dark as the sheet is opaque.",
      "An app names more materials in its `@plugin` block, each by what it changes from glass: `material-ice-clarity: 1; material-ice-blur: 2;` makes data-material=\"ice\". Use the ones the app has, and never name one for a single element.",
      "`material-glass-bend` bends what's behind the sheet along its edge, like a lens. That takes `import \"surfacent/material\"` once in the app's client entry: without it, or without WebGL, glass is the same, unbent.",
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
      "--_material-light-now": lightSide("var(--_surface-y)"),
      "--_surface-alpha-now": `calc(${SHOWN_NOW} * (1 - ${open(LIGHT_NOW, FILL_ENCODED, encoded("var(--_surface-y)"))} * var(--_material-clarity-now) * var(--_surface-position-now)))`,
      "--_surface-behind-now": `calc(${behind(SHOWN_NOW, ALPHA_NOW, LIGHT_NOW, AROUND)})`,
      "--_surface-encoded": `calc(${ALPHA_NOW} * ${FILL_ENCODED} + ${behind(SHOWN_NOW, ALPHA_NOW, LIGHT_NOW, "var(--_surface-encoded-parent)")})`,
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
      "--_surface-through": "calc(var(--_surface-same) * (1 - var(--_surface-raised)) * (1 - var(--_surface-from-ground)) * var(--_surface-through-parent))",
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

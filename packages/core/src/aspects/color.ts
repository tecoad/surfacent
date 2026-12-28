import { property } from "../chain.ts";
import { defineAspect, keptColor } from "../define.ts";
import { gamutCss, insideCss, type GamutCss } from "../gamut.ts";
import { hueLift, PAINT } from "../theme.ts";
import type { AspectValue, CssRules, ParsedValue } from "../types.ts";
import { AROUND_Y, lightSide, NEUTRAL, PIGMENT_AROUND, reach, SURFACE_INK, SWITCH, SWITCH_AROUND } from "./surface.ts";

// Color is an element's pigment. A pigment has a tone on the page plane and a
// step scale: each level up moves it that many steps lighter, each level down
// darker, relative to what it sits on. The neutral is the page itself (the
// ground tone, one step per level). The others share one chroma, one tone and
// one step scale: the accent (the brand hue) and the hue colors (red, green…
// at fixed hues). Every color in the product has the same weight and reacts to
// elevation the same way.
//
// A color comes solid (`red`) or as a dye (`red-tint`): a neutral surface that
// leans toward the color by Tint strength, with text in the color.
//
// On a surface, data-color sets the pigment of the surface and of what sits
// on it. On anything else (text, icons, native controls) it colors the ink:
// the text color, unless data-text paints it from that ink, and the mark of a
// checkbox, radio or range.
//
// A value says one thing, its pigment's number (`--_color-id`): its hue, plus
// TINT_ID for a tint, or the neutral's. Everything else follows from it in the
// aspect's own rules, so each value is one declaration. Without a value, the
// number isn't set, and neither is anything that follows from it: the element
// keeps what's around it.

// The text on a solid color is white, or dark on colors an app makes light,
// and nothing the element does changes that: which one is said by the colors'
// tone alone, and the fill never gets as light, or as dark, as where the other
// would take over. WCAG's formula has dark text winning from a relative
// luminance of 0.18 up, while white reads better (APCA's measure) up to about
// 0.36, so a tone in between has no good text: a color too light for white is
// darkened, as little as its hue needs (`--_color-limit`), rather than given
// dark text.

/** Hue colors: fixed OKLCH hues at the shared chroma and tone, for meaning instead of a palette. */
const HUES = [
  { value: "red", label: "Red", hue: 25, use: "Danger, errors, destructive actions." },
  { value: "orange", label: "Orange", hue: 50, use: "Warnings that need attention." },
  { value: "amber", label: "Amber", hue: 70, use: "Caution, between a warning and an alert." },
  { value: "yellow", label: "Yellow", hue: 90, use: "Alerts and pending states." },
  { value: "lime", label: "Lime", hue: 130, use: "Categories and tags, between yellow and green." },
  { value: "green", label: "Green", hue: 150, use: "Success: done, healthy, ready." },
  { value: "emerald", label: "Emerald", hue: 165, use: "Categories and tags, between green and teal." },
  { value: "teal", label: "Teal", hue: 190, use: "Secondary information." },
  { value: "cyan", label: "Cyan", hue: 215, use: "Categories and tags, between teal and blue." },
  { value: "blue", label: "Blue", hue: 255, use: "Information." },
  { value: "indigo", label: "Indigo", hue: 275, use: "Categories and tags, between blue and violet." },
  { value: "violet", label: "Violet", hue: 290, use: "Categories and tags, between indigo and purple." },
  { value: "purple", label: "Purple", hue: 300, use: "Highlights: new, beta." },
  { value: "fuchsia", label: "Fuchsia", hue: 320, use: "Categories and tags, between purple and pink." },
  { value: "pink", label: "Pink", hue: 350, use: "Categories and tags." },
  { value: "rose", label: "Rose", hue: 15, use: "Categories and tags, between pink and red." },
];

const ACCENT_HUE = "var(--config-color-accent-hue)";
const CHROMA = "var(--config-color-chroma)";
const TONE = "var(--config-color-tone)";
const SCALE = "var(--config-color-step-scale)";
const TINT = "var(--config-color-tint)";

/** Past this tone solid colors take dark text: about where it starts reading better than white, by APCA's measure (0.69 to 0.73, by hue). */
const DARK_TEXT_TONE = 0.7;
/** 1 where the colors take dark text, else 0. */
const DARK_TEXT = `max(0, sign(${TONE} - ${DARK_TEXT_TONE}))`;

// A pigment's number is its hue: two colors of one hue are the same pigment,
// since they share chroma, tone and step scale. A tint is another one, its hue
// plus this; the neutral's is the page's (NEUTRAL.id, below any hue).
const TINT_ID = 1000;

/** A value's pigment, as its number. */
function pigmentOf({ base, suffix }: ParsedValue): string {
  if (base === "neutral") return String(NEUTRAL.id);
  const hue = base === "accent" ? ACCENT_HUE : String(HUES.find((color) => color.value === base)?.hue);
  if (suffix !== "tint") return hue;
  return base === "accent" ? `calc(${hue} + ${TINT_ID})` : String(Number(hue) + TINT_ID);
}

/**
 * The pigment's number as the page paints (`--config-paint`): the value's at
 * 1, the neutral's at 0, so nothing is colored and the page shows its
 * structure. Unset without a value, as the number is.
 */
const PAINTED = `calc(var(${PAINT}) * (var(--_color-id) + ${-NEUTRAL.id}) + ${NEUTRAL.id})`;

/** 1 for a tint's number, else 0. */
const tintOf = (id: string) => `clamp(0, ${id} - ${TINT_ID - 1}, 1)`;
/** 1 for the neutral's number, else 0. */
const neutralOf = (id: string) => `clamp(0, ${NEUTRAL.id + 1} - ${id}, 1)`;
/** The hue of a color's number. */
const hueOf = (id: string) => `calc(${id} - ${TINT_ID} * ${tintOf(id)})`;

// Every colored fill and ink stays inside sRGB (gamut.ts), so its luminance,
// which its contrast is worked out from, is what any screen shows. At each
// lightness a color takes the colors' chroma, or as much as sRGB holds there
// at its hue, nearly all of it: under its hue's most chroma per lightness
// toward black and a curve toward white, which each element works out for the
// hue it paints (`--_color-gamut-dark`, `-light` and `-curve`), the accent's
// once on :root.

/** Where a hue's chroma stays inside sRGB, and how its chroma lifts its luminance: CSS numbers. */
interface Gamut extends GamutCss {
  lift: string;
}

/** The hue an element paints with: its color's, or on a surface its pigment's. */
const OWN: Gamut = { dark: "var(--_color-gamut-dark)", light: "var(--_color-gamut-light)", curve: "var(--_color-gamut-curve)", lift: "var(--_color-lift)" };
/** The accent's, worked out on :root. */
const ACCENT: Gamut = {
  dark: "var(--_color-accent-gamut-dark)",
  light: "var(--_color-accent-gamut-light)",
  curve: "var(--_color-accent-gamut-curve)",
  lift: "var(--_color-accent-lift)",
};

/** The cone responses at its hue's cusp, cubed, which its curve is worked out from. */
const CUSP = [1, 2, 3].map((index) => `_color-gamut-cusp-${index}`);

/** Each element's numbers for its hue (cosine `--_color-cos`, sine `--_color-sin`). */
const { cusp, ...HUE_GAMUT } = gamutCss("var(--_color-cos)", "var(--_color-sin)", "var(--_color-gamut-hue)", { ...OWN, cusp: CUSP.map((name) => `var(--${name})`) });

/** A color's chroma at lightness `l`: the colors', inside sRGB. */
const chroma = (l: string, gamut: Gamut) => `max(0, min(${CHROMA}, ${insideCss(l, "0", gamut)}))`;

// Legibility first, then color. A colored ink keeps its contrast on the fill
// behind it (`--_surface-luminance`): 4.5:1 for text, 3:1 for a mark (SVG
// content, a native control's mark) and for the accent that outlines and
// unmarked controls take, each aimed 4% higher for what the model below
// leaves out. It goes darker on a light fill and lighter on a dark one, from
// the color's tone where it is (on its own color, the surface's), as little as
// it takes, with 90% or more of the chroma sRGB holds at the lightness that
// leaves it (gamut.ts).
// Near the middle of the dimmer, where black and white only just reach 4.5:1,
// text is close to black or white; marks keep more color.
//
// A color's luminance is about a neutral's at its lightness plus `lift` × its
// chroma, as cube roots (theme.ts's hueLift; exact for the neutral). So the
// ink is found as a neutral (`n`, its luminance's cube root) and moved along
// that line at its hue, with the most chroma the gamut holds on it.
const TEXT_RATIO = 4.5 * 1.04;
const MARK_RATIO = 3 * 1.04;
const cbrt = (value: string) => `pow(${value}, 0.333333)`;
/** The fill an ink keeps its contrast on: a surface's own, or, off one, where the surface around lands. */
const FILL_Y = "var(--_color-fill-y)";
/** How much of its contrast an ink keeps on it: all of it, but over a sheet, in the measure its text does. */
const REACH = "var(--_color-reach)";

/** A color's cube root of luminance at its tone where it is (`--_color-plane`). */
const toneLevel = (gamut: Gamut) => `calc(var(--_color-plane) + ${gamut.lift} * ${chroma("var(--_color-plane)", gamut)})`;

/**
 * A colored ink's cube root of luminance: what keeps `ratio` on the fill whose
 * luminance is `y`, on the side `dark` says, or `tone`, the color's own at its
 * tone where it is, where that keeps more.
 */
function inkLevel(y: string, ratio: string | number, dark: string, tone: string): string {
  const below = cbrt(`max(0, (${y} + 0.05) / ${ratio} - 0.05)`);
  const above = cbrt(`min(1, ${ratio} * (${y} + 0.05) - 0.05)`);
  return `calc(${dark} * min(${below}, ${tone}) + (1 - ${dark}) * max(${above}, ${tone}))`;
}

/** The chroma of a colored ink at cube root of luminance `n`: the most sRGB holds on its line there, up to the colors'. */
const inkChroma = (n: string, gamut: Gamut) => `max(0, min(${CHROMA}, ${insideCss(n, gamut.lift, gamut)}))`;

/** A colored ink at cube root of luminance `n` and chroma `c`: its lightness is `n` less what its chroma lifts. */
const ink = (n: string, c: string, gamut: Gamut, hue: string) => `oklch(calc(${n} - ${gamut.lift} * ${c}) ${c} ${hue})`;

/** The color a value names where it is, or for the neutral the ink of the surface it's on. */
const paint = () =>
  `color-mix(in oklab, ${ink("var(--_color-ink-n)", "var(--_color-ink-c)", OWN, "var(--_color-hue)")} calc(${neutralOf("var(--_color-painted)")} * -100% + 100%), var(--_surface-ink))`;

/**
 * The cube root of luminance of the lightest fill white text keeps 4.5:1 on,
 * aimed 5% higher: what the model leaves out takes up to 2.5% of it, and the
 * rest keeps the fill on its side of the ink switch (LIGHT_FILL_Y).
 */
const LIMIT_N = String(Number(Math.cbrt(1.05 / (4.5 * 1.05) - 0.05).toFixed(5)));
/** How much lighter than that a fill with dark text always is: past the switch, so its ink stays dark. */
const LIMIT_GAP = 0.02;
/** 1 on a solid color, 0 on the neutral and on a tint, whose tone is as light as where they are. */
const SOLID = `(1 - var(--_color-neutral)) * (1 - ${tintOf("var(--_surface-pigment)")})`;

/** What each element works out as a number for what follows: registered, so their formulas aren't copied into everything that reads them. */
const NUMBERS = [
  "_color-gamut-dark",
  "_color-gamut-light",
  "_color-gamut-curve",
  ...CUSP,
  "_color-lift",
  "_color-accent-tone",
  "_color-ink-n",
  "_color-ink-c",
  "_color-accent-n",
  "_color-accent-c",
  "_color-ring-ratio",
  "_color-ring-n",
  "_color-ring-c",
  "_color-limit",
];
/** The accent's, worked out once on :root and inherited. */
const ACCENT_NUMBERS = ["_color-accent-gamut-dark", "_color-accent-gamut-light", "_color-accent-gamut-curve", "_color-accent-lift"];
/** A color's tone where each surface is, inherited by the colors on it. */
const PLANE = "_color-plane";
/** The hue its gamut is found at, and each surface's pigment, with its hue, chroma, tapers and tone on the page plane: numbers what's inside reads too. */
const PIGMENT = [
  "_color-hue",
  "_color-gamut-hue",
  "_color-cos",
  "_color-sin",
  "_color-neutral",
  "_color-strength",
  "_color-ring-dark",
  ...["hue", "chroma", "taper-light", "taper-dark", "taper-curve", "anchor"].map((name) => `_surface-${name}`),
];

/**
 * SVG content and native controls' marks: graphics, which keep 3:1 (WCAG
 * 1.4.11) and more of their color. What's inside one is a mark too, so its
 * ratio can be inherited.
 */
const MARKS = ':is(svg, svg *, [type="checkbox"], [type="radio"], [type="range"], progress)[data-color]';

/**
 * A value's rules, whole: its pigment's number. The formulas it feeds are in
 * the aspect's own CSS. And a ghost's text at rest: the color's ink as on what
 * it sits on, or for the neutral the color around it. A color, or
 * currentcolor, never a mix of both, so its text eases to it (keptColor()).
 */
const rules = (value: ParsedValue): CssRules => ({
  "--_color-id": pigmentOf(value),
  "--_color-ink-rest": value.base === "neutral" ? "currentColor" : "var(--_color-ink)",
});

/** When each hue fits: hues carry meaning, never decoration. */
const HUE_WHEN: Record<string, string> = {
  red: "Errors and destructive actions only: a delete button, an error message, a failed status.",
  orange: "Warnings that need action soon: an expiring plan, a degraded service.",
  amber: "Cautions softer than a warning: a draft, a limit getting close.",
  yellow: "Alerts and in-between states: pending, in review, attention without urgency.",
  lime: "Categories, tags and chart series that need a yellow-green of their own. Success stays green.",
  green: "Success and healthy states: done, active, paid, online.",
  emerald: "Categories, tags and chart series that need a color between green and teal. Success stays green.",
  teal: "Secondary information that needs a color of its own next to blue.",
  cyan: "Categories, tags and chart series that need a color between teal and blue. Information stays blue.",
  blue: "Neutral information: tips, info badges, informational callouts.",
  indigo: "Categories, tags and chart series that need a color between blue and violet. Information stays blue.",
  violet: "Categories, tags and chart series that need a color between indigo and purple.",
  purple: "Highlights that mark something as new: new, beta, pro.",
  fuchsia: "Categories, tags and chart series that need a color between purple and pink.",
  pink: "Categories and tags that only need to look different from one another.",
  rose: "Categories, tags and chart series that need a color between pink and red. Errors stay red.",
};

const swatch = (hue: string) => `oklch(var(--config-color-tone) var(--config-color-chroma) ${hue})`;

const values: AspectValue[] = [
  {
    value: "accent",
    label: "Accent",
    when: "The one action or state that matters most where it sits (the primary button, a switch that is on) and links. Not decoration, and not large areas.",
    description:
      "The brand color, lit by elevation like any surface: the brand color itself on the page plane, darker where its white text needs it, lighter per level up and darker per level down by Step scale. What sits on it takes accent tones. Primary buttons, switches that are on, links.",
    swatch: swatch("var(--config-color-accent-hue)"),
  },
  {
    value: "neutral",
    label: "Neutral",
    when: "Only inside a colored element, for the parts that stay neutral.",
    description:
      "Back to neutral inside a color: its tone follows elevation again. A switch knob, a white card in a brand section.",
    swatch: "oklch(var(--_surface-ground) var(--config-surface-chroma) var(--config-surface-hue))",
  },
  ...HUES.map((color) => ({
    value: color.value,
    label: color.label,
    when: HUE_WHEN[color.value]!,
    description: `${color.use} Same chroma, tone and step scale as the accent.`,
    swatch: swatch(String(color.hue)),
  })),
];

export default defineAspect({
  key: "color",
  label: "Color",
  why: "Palette classes (bg-blue-500, text-red-600, bg-red-50) pick a value and ignore what's under it: the same badge reads differently on each surface, and every hue needs its own hand-picked shades. A color keeps one chroma, tone and step scale for every hue, so it sits right on any level and its ink stays legible.",
  description:
    "The element's color: neutral, the accent (the brand color) or a hue color, solid (`red`) or as a tint (`red-tint`). Colors share one chroma, tone and step scale. On a surface it's the fill and all it paints; on anything else, only the ink, kept legible.",
  values,
  suffixes: [
    {
      value: "tint",
      label: "Tint",
      when: "Soft versions of a color: status badges, callouts, soft buttons, a selected row (red-tint). The solid color is for the main action.",
      description:
        "The color as a dye instead of a pigment: a neutral surface leaning toward the color by Tint strength, with that share of its chroma, and text in the color, kept at 4.5:1 on the tint. Status badges, callouts, soft buttons.",
    },
  ],
  // A tint is a neutral leaning toward a color: the neutral has none to lean to.
  suffixGroups: [{ label: "Tint", values: ["tint"], appliesTo: values.map((option) => option.value).filter((value) => value !== "neutral") }],
  // A color marks what the element is (an error, a pick, what's on), not that it's pointed at or pressed.
  inStates: "conditions",
  settings: [
    {
      key: "color-accent-hue",
      group: "Color",
      label: "Accent hue",
      description: "Hue of the brand color, in degrees. Hue colors keep their own hues.",
      min: 0,
      max: 360,
      step: 0.01,
      default: 262,
    },
    {
      key: "color-chroma",
      group: "Color",
      label: "Chroma",
      description:
        "How vivid the accent and the hue colors are. Each tone takes this chroma where sRGB holds it at its hue, and 90% or more of what sRGB holds where it doesn't (80% or more just before yellow, from 107° to 109°), so every fill and ink stays inside sRGB and its contrast is what any screen shows. At the shared tone 0.58, sRGB holds 0.10 for teal, 0.12 for yellow, 0.16 for green and more than 0.19 for red and the default accent: with 0.19, a solid teal is less vivid than red.",
      min: 0,
      max: 0.37,
      step: 0.0001,
      default: 0.19,
    },
    {
      key: "color-tone",
      group: "Color",
      label: "Tone",
      description:
        "Lightness of the accent and the hue colors on the page plane (a flat badge on the ground). It also says which text their fills take, whatever the element does: white up to 0.7, dark past it. White text keeps 4.5:1, so a color too light for it is painted darker, as little as its hue needs: the default accent at 0.541 on a flat surface, 0.556 raised and 0.565 while it's pointed at. Up to 0.7, a lighter tone than that changes colored text and marks, not the fills.",
      min: 0,
      max: 1,
      step: 0.0001,
      default: 0.58,
    },
    {
      key: "color-step-scale",
      group: "Color",
      label: "Step scale",
      description:
        "How much a level of elevation changes the tone of the colors, as a multiple of Step: at 1 as much as a neutral surface, at 0.5 half, at 2 twice, at 0 they keep their page-plane tone everywhere. Lower keeps high elevations from washing them out.",
      min: 0,
      max: 2,
      step: 0.05,
      default: 0.5,
    },
    {
      key: "color-tint",
      group: "Color",
      label: "Tint strength",
      description:
        "How much of its color a tint takes: the share of the color's chroma, and how far its tone leans from the neutral toward the color. 0 is the neutral, 1 the solid color.",
      min: 0,
      max: 1,
      step: 0.01,
      default: 0.15,
    },
  ],
  // The accent's hue, chroma and tone, edited as one color. Their steps are fine
  // enough for a hex typed in to come back the same.
  colorFields: [
    {
      key: "accent",
      group: "Color",
      label: "Accent",
      description:
        "The brand color. The hue colors share its chroma and tone, so they stay as vivid and as light. A fill too light for white text is painted darker than the color here, unless its tone is past 0.7, where text is dark.",
      channels: { lightness: "color-tone", chroma: "color-chroma", hue: "color-accent-hue" },
    },
  ],
  // Colors come from here: strict turns off Tailwind's palette (bg-red-500, text-white…).
  strictTheme: ["color"],
  // Off a surface, a new color eases its text and a native control's mark; on one, the surface eases its paint.
  eases: ["color", "accent-color"],
  // Without a value it keeps the ink and the mark around it, which follow what's
  // around them; its ink eases back to the color around it, its mark comes back at once.
  keepsAround: ["color", "accent-color"],
  // The full ink inside follows its ink, eased where its ink eases, so text
  // inside, which is worked out on every frame, eases with it.
  easesThrough: { color: ["--_surface-ink-kept"] },
  agent: {
    migrate: [
      "Brand fills (bg-indigo-600 text-white and the like): data-color=\"accent\" on the surface, and the classes go, since the surface owns the fill and ink. Set color-accent-hue, color-chroma and color-tone in the @plugin block to the brand color. Their hover and active shades (hover:bg-indigo-700) are moves on data-surface: hover:up active:down.",
      "Status fills (bg-red-600, bg-green-500): the hue (`red`, `green`…). Light status backgrounds with colored text (bg-red-50 text-red-700): the hue's tint (`red-tint`).",
      "Colored text and icons without a fill (links, status words): data-color on the element itself, no surface.",
      "A color that comes with a state (data-[state=checked]:bg-indigo-600, aria-invalid:border-red-500) is a prefix in the attribute: data-color=\"data-checked:accent\", data-color=\"aria-invalid:red-tint\". Never choose the value in JSX.",
    ],
    find: "\\b(bg|text|border|ring|fill|stroke)-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]+\\b",
    replaces:
      "colored fills and text on the element: brand and palette backgrounds (bg-accent, bg-blue-600, bg-red-500, bg-emerald-*…) with text-white, tinted backgrounds (bg-red-500/10, bg-emerald-50…) with their colored text, the hover:/active: variants of both, or colored text and icons (text-accent, text-red-600, text-emerald-500…)",
    notes: [
      "On a surface, data-color is the surface's color: it owns what the surface paints (fill, ink, line), and the surfaces and text inside take tones of that color relative to it. Keep data-surface for its position. Text on a solid color is white, or dark in an app whose color-tone is past 0.7, and no hover, press, position or dimmer changes that: a color too light for white text is painted darker, as little as its hue needs.",
      "Off a surface (links, icons, labels) it owns the text color and accent-color: the ink of the color, legible first, on the fill behind it: 4.5:1 for text (muted 3:1, faint 2:1), darker on a light fill and lighter on a dark one, as little as it takes, at the color's exact hue with 90% or more of the chroma sRGB holds at that lightness (80% or more with an accent hue from 107° to 109°). Near the middle of the dimmer, where black and white only just reach 4.5:1, text is close to black or white. Marks keep 3:1 and so more of their color: a checkbox, radio, range or progress with data-color=\"red\" has a red mark, and so does SVG content with data-color. text-* and accent-* color classes do nothing there. With data-text, the text's ink is the color: data-text=\"caption-muted\" inside data-color=\"green\" is green, softened.",
      "Tinted fills (a light colored background with colored text) are the color's tint, with a hyphen: data-color=\"red-tint\" on a surface.",
      'Mark parts that stay neutral inside a color with data-color="neutral": a switch knob, a white card in a brand section.',
      "On a ghost (data-surface with only moves), the color is its text at rest and its fill while it moves: data-surface=\"hover:up active:down\" data-color=\"red-tint\" is a soft destructive button.",
      "Use hue colors for meaning instead of palette colors: red for danger, orange or yellow for warnings, green for success, blue or teal for information.",
      "Native controls (checkbox, radio, range) and outlines take the accent by themselves, kept at 3:1 on the fill they're drawn on (a surface's own ring, on what it sits on, whatever its color): focus and selection rings are outline-2, with no color class.",
      "Anything else painted with a color (a chart mark, a bar, an icon's fill) takes data-color on it, which sets its text color, and paints with currentColor: bg-current, fill-current, stroke-current. SVG content is a mark, kept at 3:1; anything else is kept at 4.5:1, like text.",
      "A state colors with a prefix in the attribute, never with a conditional attribute in JSX: data-color=\"data-checked:accent\" on a switch's track, \"aria-invalid:red-tint\" on a field, \"neutral group-hover:accent\" on an icon that lights up with its card. Without a value at rest, the element keeps the color around it, its accent-color and the ink inside until the prefix applies, whatever color class it has. On a surface it colors what sits on it too: give a knob data-color=\"neutral\" to keep it neutral.",
      "A new color eases over surface-motion where a value applies: its ink and mark (color, accent-color), and on a surface its paint. Without a value it follows the color around it on every frame, without easing after it; when its prefix stops applying (data-color=\"aria-checked:accent\" unchecked), its ink eases back to the color around it, and its mark comes back at once.",
    ],
  },
  rules,
  css: (): CssRules => ({
    // A value's pigment, its number, only where a value applies: not inherited, and
    // no initial value, so whatever follows from it is unset without one.
    "@property --_color-id": { syntax: '"*"', inherits: "false" },
    "@property --_color-painted": { syntax: '"*"', inherits: "false" },
    "@property --_color-ink-rest": { syntax: '"*"', inherits: "false" },
    // The full ink, which text takes, as a color: where a colored element has
    // no value, its ink is unset and the full ink stays the one around it.
    "@property --_surface-ink-full": { syntax: '"<color>"', inherits: "true", "initial-value": "black" },
    // Numbers, worked out once on each element: what follows from them reads
    // a number, not their whole formula again.
    ...Object.assign({}, ...NUMBERS.map((name) => property(name, { inherits: false, initial: "0" }))),
    ...Object.assign({}, ...[...ACCENT_NUMBERS, PLANE, ...PIGMENT].map((name) => property(name, { initial: "0" }))),
    // Which side its ink takes and what it's found for: inherited numbers, so
    // the ink's formula reads them instead of copying theirs.
    ...property("_color-dark", { initial: "0" }),
    ...property("_color-fill-y", { initial: "1" }),
    ...property("_color-reach", { initial: "1" }),
    // The accent's gamut and lift, worked out here once with its hue, for every element.
    ":root": {
      "--_color-hue": ACCENT_HUE,
      "--_color-accent-gamut-dark": OWN.dark,
      "--_color-accent-gamut-light": OWN.light,
      "--_color-accent-gamut-curve": OWN.curve,
      "--_color-accent-lift": OWN.lift,
    },
    // The hue: the accent's on :root, a value's color on its element.
    ":root, [data-color]": { "--_color-gamut-hue": "var(--_color-hue)" },
    // Where its chroma stays inside sRGB at that hue, a surface's at its
    // pigment's (below, after a color's, so a colored surface takes it).
    ":root, [data-color], [data-surface]": {
      "--_color-cos": "cos(var(--_color-gamut-hue) * 1deg)",
      "--_color-sin": "sin(var(--_color-gamut-hue) * 1deg)",
      // How the hue's chroma lifts its luminance, taken where its colors are
      // most vivid for their lightness, sRGB's edge toward black
      // (`--_color-gamut-dark`), whatever the colors' chroma and tone. With
      // the colors' own chroma per lightness at their tone instead, a dark
      // tone's inks fell under their floors.
      "--_color-lift": hueLift(OWN.dark, "var(--_color-cos)", "var(--_color-sin)"),
      ...Object.fromEntries(Object.entries(HUE_GAMUT).map(([name, css]) => [`--_color-gamut-${name}`, css])),
      ...Object.fromEntries(CUSP.map((name, index) => [`--${name}`, cusp[index]!])),
    },
    ":root, [data-surface]": {
      // The element's pigment, from its number: the neutral's hue and
      // chroma, or a color's at full strength, or at Tint strength for a tint,
      // with its tone on the page plane and its step scale at that strength
      // too, so a tint's tone is the neutral one there leaning that much
      // toward the color's.
      "--_color-neutral": neutralOf("var(--_surface-pigment)"),
      "--_color-strength": `calc((1 - var(--_color-neutral)) * (1 - ${tintOf("var(--_surface-pigment)")} * (1 - ${TINT})))`,
      "--_surface-hue": `calc(var(--_color-neutral) * var(--config-surface-hue) + (1 - var(--_color-neutral)) * ${hueOf("var(--_surface-pigment)")})`,
      "--_surface-chroma": `calc(var(--_color-neutral) * var(--config-surface-chroma) + var(--_color-strength) * ${CHROMA})`,
      // Inside sRGB: a color's lines at its hue; the neutral's at any tint hue.
      "--_surface-taper-light": `calc(var(--_color-neutral) * ${NEUTRAL.taperLight} + (1 - var(--_color-neutral)) * ${OWN.light})`,
      "--_surface-taper-dark": `calc(var(--_color-neutral) * ${NEUTRAL.taperDark} + (1 - var(--_color-neutral)) * ${OWN.dark})`,
      "--_surface-taper-curve": `calc((1 - var(--_color-neutral)) * ${OWN.curve})`,
      "--_surface-anchor": `calc(var(--_surface-ground) + var(--_color-strength) * (${TONE} - var(--_surface-ground)))`,
      "--_surface-follow": `calc(1 + var(--_color-strength) * (${SCALE} - 1))`,
      // A solid color's fill stays on its text's side: as light as white text
      // reads on, or, where the colors take dark text, never that dark.
      "--_color-limit": `calc(${LIMIT_N} - ${OWN.lift} * ${inkChroma(LIMIT_N, OWN)})`,
      "--_surface-lightest": `calc(var(--_color-limit) + 9 * (1 - ${SOLID} * (1 - ${DARK_TEXT})))`,
      "--_surface-darkest": `calc(${SOLID} * ${DARK_TEXT} * (var(--_color-limit) + ${LIMIT_GAP}))`,
      // A color's tone on the page plane, moved by its share of how far the neutral here is from the ground.
      "--_color-plane": `calc(${TONE} + ${SCALE} * (var(--_surface-n) - var(--_surface-ground)))`,
      // The fill colored ink keeps its contrast on, and the side it takes
      // there: the ones the surface's own ink takes, so the two never
      // disagree, worked out on every frame where it's placed.
      "--_color-fill-y": "var(--_surface-y-ink)",
      "--_color-dark": "var(--_surface-light)",
      "--_color-reach": "var(--_surface-reach)",
      // The accent where each element is, for what takes it without a color
      // of its own: native controls (inherited) and outlines (on every element),
      // at 3:1 on the fill.
      "--_color-accent-tone": toneLevel(ACCENT),
      "--_color-accent-n": inkLevel(FILL_Y, `(${MARK_RATIO} * ${REACH})`, "var(--_color-dark)", "var(--_color-accent-tone)"),
      "--_color-accent-c": inkChroma("var(--_color-accent-n)", ACCENT),
      "--_color-accent": ink("var(--_color-accent-n)", "var(--_color-accent-c)", ACCENT, ACCENT_HUE),
      "accent-color": "var(--_color-accent)",
    },
    "*": { "outline-color": "var(--_color-accent)" },
    // A surface's own ring is drawn outside it, on what it sits on: the
    // accent at 3:1 on its parent's fill, whatever its color.
    "[data-surface]": {
      "--_color-gamut-hue": "var(--_surface-hue)",
      "--_color-ring-dark": lightSide(AROUND_Y, SWITCH_AROUND),
      "--_color-ring-ratio": `calc(${MARK_RATIO} * ${reach(AROUND_Y, "var(--_color-ring-dark)")})`,
      "--_color-ring-n": inkLevel(AROUND_Y, "var(--_color-ring-ratio)", "var(--_color-ring-dark)", "var(--_color-accent-tone)"),
      "--_color-ring-c": inkChroma("var(--_color-ring-n)", ACCENT),
      "outline-color": ink("var(--_color-ring-n)", "var(--_color-ring-c)", ACCENT, ACCENT_HUE),
    },
    // The color a value names, where the element is: its ink, legible, for
    // its text, what paints with currentColor and a native control's mark. The
    // neutral's is the ink of the surface it's on. Unset without a value.
    "[data-color]": {
      "--_color-painted": PAINTED,
      "--_color-hue": hueOf("var(--_color-painted)"),
      "--_color-ink-n": inkLevel(FILL_Y, `(var(--_color-ratio, ${TEXT_RATIO}) * ${REACH})`, "var(--_color-dark)", toneLevel(OWN)),
      "--_color-ink-c": inkChroma("var(--_color-ink-n)", OWN),
      "--_color-ink": paint(),
    },
    [MARKS]: { "--_color-ratio": String(MARK_RATIO) },
    // On a surface it's its pigment, with what follows: a tint's text in the
    // color, and a ghost's text at rest, the color on what it sits on (each
    // value's rules; without one, the color around it). The full ink inside
    // is the surface's.
    "[data-color][data-surface]": {
      "--_surface-pigment": `var(--_color-painted, ${PIGMENT_AROUND})`,
      "--_surface-ink-own": `color-mix(in oklab, var(--_color-ink, transparent) calc(${tintOf(`var(--_color-painted, ${NEUTRAL.id})`)} * 100%), var(--_surface-ink))`,
      "--_surface-ink-rest": "var(--_color-ink-rest, currentColor)",
      "--_surface-ink-full": SURFACE_INK,
    },
    // Anywhere else it owns the text color and a native control's mark; without
    // a value, they and the full ink inside stay what's around it. The text
    // color goes through a variable that eases instead of color: currentcolor
    // without a value, so it follows the color around it (keptColor()).
    "[data-color]:not([data-surface])": {
      // Off a surface, where the surface around lands, so its ink, which eases
      // as a color, eases once with it instead of after it on every frame.
      "--_color-fill-y": "var(--_surface-luminance)",
      "--_color-dark": lightSide(FILL_Y, SWITCH),
      "--_color-reach": reach(FILL_Y, "var(--_color-dark)"),
      "--_surface-ink-kept": "var(--_color-ink)",
      "--_surface-ink-full": "var(--_surface-ink-kept)",
      "accent-color": "var(--_color-ink) !important",
    },
    "[data-color]:not([data-surface]):not([data-text])": { [keptColor("color")]: "var(--_color-ink)", color: `var(${keptColor("color")}) !important` },
  }),
});

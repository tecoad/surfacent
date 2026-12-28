import { property } from "../chain.ts";
import { defineAspect } from "../define.ts";
import type { CssRules } from "../types.ts";
import density, { DEPTH, textScale } from "./density.ts";

// Text says what a piece of text is, not how big it is: a role. Each role is a
// whole style (size, line height, letter spacing, and weight for titles), so a
// size never gets paired with a line height by hand.
//
// Its ink is part of it too: full by default, or muted (secondary text) and
// faint (tertiary) after a hyphen (`caption-muted`), shares of the full ink
// where the text is: the ink of the surface it's on, or of the color around
// it, never under a contrast floor against the fill it's on. Alone, an ink
// keeps the role around it, at rest or behind a prefix: data-text="muted",
// and `caption hover:muted` is the role around it, muted, on hover. A role
// without an ink is full ink, so `hover:caption` undoes `caption-muted`, and
// muted inside muted is the same muted, never fainter.
//
// <body> has the `body` role, so interface text needs no attribute, in a
// density region too: there it's the body role at the region's density.
//
// Sizes come from one scale: the text size times the hierarchy once per step,
// rounded to whole pixels. With the defaults (14px, 1.2) the roles land on
// 36, 24, 20, 15, 14 and 12px. They follow density by its square root, and
// line height is a ratio of the size, so it follows too.

const TIGHT = "-0.025em";

const ROLES = [
  {
    value: "display",
    label: "Display",
    when: "The one page title or hero line, at most once per page.",
    step: 5.25,
    leading: 40 / 36,
    weight: 600,
    tracking: TIGHT,
    description: "The page title, or a hero line. Once per page.",
  },
  {
    value: "figure",
    label: "Figure",
    when: "A number that is the content itself: a total, a stat, a price. Not a number inside a sentence.",
    step: 3,
    leading: 32 / 24,
    weight: 600,
    tracking: TIGHT,
    description: "A number that is the point: a total, a stat, a price.",
  },
  {
    value: "title",
    label: "Title",
    when: "The title of a page section or a dialog.",
    step: 2,
    leading: 28 / 20,
    weight: 600,
    tracking: TIGHT,
    description: "The title of a section or a dialog.",
  },
  {
    value: "heading",
    label: "Heading",
    when: "The title of a card, a group or a list item, however short.",
    step: 0.5,
    leading: 1.5,
    weight: 600,
    tracking: TIGHT,
    description: "The title of a card, a group or a list item.",
  },
  {
    value: "body",
    label: "Body",
    when: "Interface text: buttons, fields, menu items, table cells, navigation. <body> has it, so most text never names it: write it only to come back to it inside another role, or behind a prefix (muted aria-[current=page]:body).",
    step: 0,
    leading: 20 / 14,
    description: "The app's text, which <body> has: controls, fields, menus, table cells.",
  },
  {
    value: "prose",
    label: "Prose",
    when: "Text meant to be read: descriptions, paragraphs, help text longer than a line.",
    step: 0,
    leading: 24 / 14,
    description: "Paragraphs: body size, with room between lines.",
  },
  {
    value: "caption",
    label: "Caption",
    when: "Supporting text: hints, metadata, timestamps, badges.",
    step: -1,
    leading: 16 / 12,
    description: "Secondary text: hints, metadata, timestamps, badges.",
  },
];

type Role = (typeof ROLES)[number];

/** What a role sets: its place on the scale, its line height, its letter spacing, and a title's weight. */
const roleVars = ({ step, leading, tracking, weight }: Role): Record<string, string> => ({
  "--_text-step": String(step),
  "--_text-leading": String(Number(leading.toFixed(4))),
  "--_text-tracking": tracking ?? "normal",
  "--_text-weight": weight === undefined ? "initial" : String(weight),
});

/** What an ink alone sets of the role: nothing of its own, the role around it. */
const AROUND = Object.fromEntries(Object.keys(roleVars(ROLES[0]!)).map((name) => [name, "inherit"]));

/**
 * Each ink: its share of the full ink, and the contrast it keeps at least
 * against the fill where the text is (WCAG's ratio). No ink is all of it.
 */
const INKS: Record<string, { share: number; floor: number }> = { muted: { share: 0.7, floor: 3 }, faint: { share: 0.48, floor: 2 } };
const FULL = { share: 1, floor: 1 };

// Where the share would fall under the floor (muted text on an accent button,
// on a mid-tone color), the ink takes more of the full ink, all of it at most.
// The text color is the full ink with that alpha, and the browser blends it
// with what's behind channel by channel, in sRGB's encoding.
//
// Lighter than what's behind, the share that reaches the floor is found from
// both colors' channels in that encoding, weighted as luminance weighs them
// (`--_surface-encoded`, and the full ink's own): luminance never falls under
// the blend of those two numbers, decoded, so it's reached whatever the hues,
// a vivid fill or a far one (it was 1.51:1 for faint teal on a vivid red).
// Darker, it's found by blending lightnesses (a luminance's cube root): a
// darker ink takes what's behind down evenly, so its hues barely move it.
// Each aims this much higher.
const FLOOR_MARGIN = 1.1;
/** What shows behind the text on this frame, which its floors are kept against, found on every frame. */
const FILL_Y = "var(--_surface-luminance-now)";
const cbrt = (y: string) => `pow(${y}, 0.333333)`;
/** The luminance that keeps `ratio` (CSS) above the fill, and the lightness that keeps it below. */
const above = (ratio: string) => `min(1, (${ratio}) * (${FILL_Y} + 0.05) - 0.05)`;
const below = (ratio: string) => cbrt(`max(0, (${FILL_Y} + 0.05) / (${ratio}) - 0.05)`);

/** A luminance in sRGB's encoding (without its toe: never more than it). */
const encoded = (linear: string) => `(1.055 * pow(${linear}, 0.416667) - 0.055)`;
/** WCAG's weight of each sRGB channel in luminance. */
const WEIGHTS = [0.2126, 0.7152, 0.0722];
/** Of the full ink, read in sRGB (`r`, `g`, `b`): its channels weighted as luminance weighs them, and its luminance's cube root (without the toe: never less). */
const INK_ENCODED = ["r", "g", "b"].map((channel, k) => `${WEIGHTS[k]} * ${channel}`).join(" + ");
const INK_L = `pow(${["r", "g", "b"].map((channel, k) => `${WEIGHTS[k]} * pow((${channel} + 0.055) / 1.055, 2.4)`).join(" + ")}, 0.333333)`;

/**
 * Text in the full ink where it is at `share`, or more of it where that keeps
 * `ratio` (CSS) against the fill, on the side the full ink is.
 */
function inkColor(share: string, ratio: string): string {
  const lighter = `clamp(0, (${INK_L} - var(--_text-fill)) * 1000, 1)`;
  const up = `(${encoded(above(ratio))} - var(--_surface-encoded)) / max(0.0001, ${INK_ENCODED} - var(--_surface-encoded))`;
  const down = `(var(--_text-fill) - ${below(ratio)}) / max(0.001, var(--_text-fill) - ${INK_L})`;
  return `color(from var(--_surface-ink-full) srgb r g b / calc(alpha * min(1, max(${share}, ${lighter} * ${up} + (1 - ${lighter}) * ${down}))))`;
}

/** The floor of an element's ink, as a ratio: over a sheet, as much less as the full ink has there. */
const floor = (of: string | number) => `${of} * ${FLOOR_MARGIN} * var(--_surface-reach)`;

/** A role's size at a density's text scale: the scale, rounded to whole pixels. */
const roleSize = (scale: string) => `round(var(--config-text-size) * pow(var(--config-text-hierarchy), var(--_text-step)) * ${scale}, 1px)`;

/** A role's type where it is: its size at the density there, its line height and its letter spacing. */
const type = (important: string): Record<string, string> => ({
  "font-size": `var(--_text-font-size)${important}`,
  "line-height": `var(--_text-leading)${important}`,
  "letter-spacing": `var(--_text-tracking)${important}`,
});

// The text a density region inherits follows it, at normal priority, so a
// class on the region still wins. It's the role around it at the region's
// density, as data-text would be there, plus how far what it inherits is from
// that role around the region, rescaled by the square root of the change.
// Plain text is that far from nothing: it's the role there, whole pixels, so
// plain text in a tight region is data-text="body" there. Text a class, a
// style or CSS sized around the region (text-3xl) keeps its distance from the
// role, rescaled. Past the depth density measures, a region keeps the text it
// inherits, as its spacing and its roles stop stepping there.
const REGION = `[${density.attribute}]`;
const deep = (levels: number) => Array<string>(levels).fill(REGION).join(" ");
const AROUND_SIZE = roleSize(textScale("var(--_density-scale-parent)"));
const REGION_SIZE = `calc(var(--_text-font-size) + (1em - ${AROUND_SIZE}) * ${textScale("var(--_density-scale) / var(--_density-scale-parent)")})`;

// Only titles own their weight, and only where they apply. A title declares
// it in its own rule, at rest or behind its prefix, and no other role declares
// one: a font-* class, an inline style, unlayered CSS, a <b>'s bold and the
// weight around apply as without the attribute. Every other role unsets
// `--_text-weight`, so where one wins over a title on the same element
// (`heading md:body` from md), the title's rule falls back to what the element
// would have without it: its font-* class's weight, or the one around it. An
// ink alone, at rest or behind a prefix, keeps the role around it, weight too:
// inside a title it declares the title's weight. Inside a title is a container
// style query on the weight around the element.
const TITLES = ROLES.filter((role) => role.weight !== undefined);
const OWNED = "var(--_text-weight, var(--tw-font-weight)) !important";
const IN_TITLE = `@container ${[...new Set(TITLES.map((role) => role.weight))].map((weight) => `style(--_text-weight: ${weight})`).join(" or ")}`;

// Toolbar check: text sizes set by hand inside a role, which win over it.
const SIZED =
  /^(?:[\w-]+:)*(?:text-(?:xs|sm|base|lg|[2-9]?xl|\[[^\]]*\d(?:px|rem|em)\])(?:\/[\w.[\]]+)?|leading-[\w.[\]-]+|tracking-[\w.[\]-]+)$/;

function inspect(element: Element): string[] {
  if (!element.hasAttribute("data-text")) return [];
  const sized: string[] = [];
  // The element's own classes lose to its role: only what's inside, without a role of its own, wins over it.
  const nodes = [...element.querySelectorAll("*:not([data-text])")].slice(0, 2000);
  for (const node of nodes) {
    if (typeof node.className !== "string") continue;
    const classes = node.className.split(/\s+/).filter((name) => SIZED.test(name));
    if (classes.length) sized.push(`<${node.localName}> (${classes.join(" ")})`);
  }
  if (!sized.length) return [];
  const shown = sized.slice(0, 3).join(", ") + (sized.length > 3 ? `, and ${sized.length - 3} more` : "");
  return [
    `${sized.length === 1 ? "One element inside sets its" : `${sized.length} elements inside set their`} own text size, line height or letter spacing, which wins over the role: ${shown}. Give ${sized.length === 1 ? "it" : "them"} a role instead.`,
  ];
}

export default defineAspect({
  key: "text",
  label: "Text",
  why: "Size, weight and gray classes chosen per element drift apart, so two card titles end up at two sizes. A role says what the text is; its size, line height, tracking, weight and ink come from the role and from the density around it.",
  description:
    "What the text is: a role that sets its size, line height, letter spacing and, for titles, weight, and how much it stands out: its ink, after a hyphen (caption-muted) or alone (muted). Everything inside inherits it until another role.",
  values: ROLES.map(({ value, label, when, description }) => ({ value, label, when, description })),
  suffixes: [
    {
      value: "muted",
      label: "Muted",
      when: "Secondary text under or beside the main one: descriptions, details under a title (prose-muted, caption-muted).",
      description: "Secondary text: the full ink where it is, softened. Descriptions, details under a title.",
    },
    {
      value: "faint",
      label: "Faint",
      when: "Tertiary text: timestamps, metadata, placeholders, hints (caption-faint).",
      description: "Tertiary text: softer still. Timestamps, metadata, placeholders, hints.",
    },
  ],
  // One ink at a time.
  suffixGroups: [{ label: "Ink", values: ["muted", "faint"] }],
  suffixesAlone: true,
  // A state changes how text paints (its ink), never its role: a size or a
  // weight that changes on hover would move what's around it.
  inStates: "suffixes",
  // Roles own text sizes: strict turns off text-xs … text-9xl.
  strictTheme: ["text"],
  // A new ink eases; sizes change at once, since they move what's around them.
  eases: ["color"],
  // Its ink is found on every frame from the full ink and the fill where it
  // is, and from its share and floor, which ease in its place: it follows a
  // surface whose fill crosses the ink switch, never easing across it, but for
  // the full ink a resting ghost passes down, which eases after that surface.
  easesThrough: { color: ["--_text-ink", "--_text-floor"] },
  settings: [
    {
      key: "text-size",
      group: "Text",
      label: "Text size",
      description: "Size of body and prose text. Every other role is a number of hierarchy steps from it.",
      min: 10,
      max: 20,
      step: 0.5,
      default: 14,
      unit: "px",
    },
    {
      key: "text-hierarchy",
      group: "Text",
      label: "Text hierarchy",
      description:
        "How far titles and captions move away from body text: how much bigger each step of the scale is. 1.2 puts the roles on 12, 14, 15, 20, 24 and 36px; higher makes titles stand out more, lower makes text even.",
      min: 1.05,
      max: 1.5,
      step: 0.01,
      default: 1.2,
    },
  ],
  agent: {
    global:
      "Gives <body> the body role: interface text takes its size, line height and the page's ink without an attribute. Placeholders take the faint ink where they are, kept at 2:1 on the fill (a placeholder:text-* class still wins).",
    migrate: [
      "text-xs → caption; text-sm → body (interface text, the default: no attribute) or prose (paragraphs); text-base → prose; text-lg → heading; text-xl → title; text-2xl → figure for numbers, title otherwise; text-3xl and up → display.",
      "Remove leading-*, tracking-* and the font-semibold or font-bold of titles. Keep font-medium on labels.",
      "Ink: text-gray-500/600 → -muted; text-gray-400 → -faint, after a role or alone (data-text=\"caption-muted\", data-text=\"muted\"). Full ink has no suffix.",
      "Text that changes with a state or a breakpoint takes a prefix in the attribute: a tab's text-gray-500 aria-selected:text-gray-900 becomes data-text=\"caption-muted aria-selected:caption\".",
      "<body> has the body role: remove text sizes and text colors set on the app's root.",
    ],
    find: "\\btext-(xs|sm|base|lg|[2-9]?xl)\\b|\\btext-\\[[0-9]|\\btext-(gray|neutral|zinc|slate|stone)-[0-9]+|\\bleading-|\\btracking-",
    replaces:
      "text size, line height and letter-spacing classes (text-xs … text-9xl, text-[…px], leading-*, tracking-*), font-semibold or font-bold on display, figure, title and heading, which set their weight, and neutral text colors (text-gray-*, text-neutral-*…), which the -muted and -faint inks replace",
    notes: [
      "Pick a role by what the text is (a card title is heading however short), not by the size you want.",
      "It owns font-size, line-height, letter-spacing and color, and font-weight on display, figure, title and heading: on the element, the attribute wins over any class for them, whatever its variant (text-sm, leading-6, tracking-tight, text-gray-500, font-semibold on a title). Remove those classes. font-medium on body or caption stays: only titles own their weight, and only where they apply, so a <b data-text=\"caption hover:heading\"> is bold at rest.",
      "Set it on the element that holds the text, or on a container: everything inside inherits it until another data-text. <body> has the body role, so interface text needs no attribute.",
      "Its ink follows the role after a hyphen, or stands alone and keeps the role around it: data-text=\"caption-muted\" for secondary text, data-text=\"faint\" for tertiary text in the role around it. An ink alone behind a prefix is the role around it too: data-text=\"caption hover:muted\" is the role around it, muted, on hover. No ink is full ink. One ink at most: never muted and faint together.",
      "The ink is a share of the full ink where the text is: the ink of its surface, or the color of a data-color around it (or on it), kept legible: muted never under 3:1 against the fill it's on and faint never under 2:1, so muted text on an accent button stays readable, on any fill and any hue, at every setting: the browser blends it with the fill channel by channel in sRGB's encoding, and a lighter ink's share is found from both colors' channels. Never write a text color: muted inside muted is the same muted.",
      "A state or a breakpoint switches the role and ink with a prefix: data-text=\"caption-muted aria-selected:caption\" is full ink when selected, data-text=\"muted aria-[current=page]:body\" on a nav link. A role without an ink is full ink, and a role that isn't a title gives a title's weight up: data-text=\"heading hover:body\" has its font-* class's weight on hover, or the one around it. With only prefixed values, the text keeps its role and ink around it until one applies, and declares no weight: inside a title it has the title's unless a font-* class gives it its own. A new ink eases over surface-motion, through its share, and is worked out on every frame from the surface it's on, so it follows a surface whose fill crosses the ink switch, but not through a resting ghost between them: there it eases after that surface, under 4.5:1 for about 200ms. Sizes change at once.",
      "Keep font-mono, font-medium on labels, uppercase, tabular-nums and truncation: a role owns size, line height, letter spacing, the weight of titles and the text color. A brand or status color comes from data-color on the element or around it: a text-* color class does nothing where data-text is.",
      "Sizes follow density: interface text in a tight toolbar is smaller, and a caption next to it shrinks in proportion.",
    ],
  },
  inspect,
  // A role, whole: its size, line height, letter spacing and ink, and a
  // title's weight. An ink alone is the role around it with that ink, the
  // weight of a title around it too.
  rules: ({ base, suffix }): CssRules => {
    const { share, floor } = (suffix === null ? undefined : INKS[suffix]) ?? FULL;
    const role = ROLES.find((entry) => entry.value === base);
    const ink = { "--_text-ink": String(share), "--_text-floor": String(floor) };
    if (!role) return { ...AROUND, ...ink, [IN_TITLE]: { "font-weight": OWNED } };
    return { ...(role.weight === undefined ? {} : { "font-weight": OWNED }), ...roleVars(role), ...ink };
  },
  css: ({ selector: S }): CssRules => ({
    // The text's share of the full ink and the contrast it keeps, inherited: a role sets them, an ink alone too.
    ...property("_text-ink", { initial: "1" }),
    ...property("_text-floor", { initial: "1" }),
    // A role's size at the density where it is: <body>'s, a role's, and a
    // density region's, for the text it inherits.
    [`body, ${REGION}, ${S}`]: { "--_text-font-size": roleSize("var(--_density-text-scale, 1)") },
    // <body> has the body role: text without one is interface text, at the page's density.
    body: { ...roleVars(ROLES.find((role) => role.value === "body")!), ...type("") },
    [`${REGION}:not(body, ${deep(DEPTH + 1)})`]: { "font-size": REGION_SIZE },
    // The fill's luminance as a lightness, for the inks on it.
    ":root, [data-surface]": { "--_text-fill": cbrt(FILL_Y) },
    // Where a role is set, the attribute wins: its size and its ink, a share of
    // the full ink where it is, kept legible on the fill there. With only
    // prefixed values, it's the role and ink around it until one applies.
    [S]: {
      ...type(" !important"),
      color: `${inkColor("var(--_text-ink)", floor("var(--_text-floor)"))} !important`,
    },
    // Placeholders take the faint ink where they are, at its floor.
    "::placeholder": { color: inkColor(String(INKS.faint!.share), floor(INKS.faint!.floor)) },
  }),
});

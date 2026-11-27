import { defineAspect } from "../define.ts";
import type { CssRules } from "../types.ts";

// Text says what a piece of text is, not how big it is: a role. Each role is a
// whole style (size, line height, letter spacing, and weight for titles), so a
// size never gets paired with a line height by hand.
//
// Its ink is part of it too: full by default, or `muted` (secondary text) and
// `faint` (tertiary) as modifiers, which take the ink of whatever it sits on.
// Alone, a modifier keeps the role around it: data-text="muted".
//
// <body> has the `body` role, so interface text needs no attribute.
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
    when: "Interface text: buttons, fields, menu items, table cells, navigation. <body> has it, so most text never names it: write it only to come back to it inside another role.",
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

/** What a role sets: its place on the scale, its line height, its letter spacing and, for titles, its weight. */
const roleRules = ({ step, leading, weight, tracking }: (typeof ROLES)[number]): Record<string, string> => ({
  "--_text-step": String(step),
  "--_text-leading": String(Number(leading.toFixed(4))),
  "--_text-tracking": tracking ?? "normal",
  ...(weight ? { "font-weight": String(weight) } : {}),
});

/** A role's size where it is: the scale, rounded to whole pixels, and density on top of it. */
const SIZE: Record<string, string> = {
  "--_text-font-size":
    "round(calc(var(--config-text-size) * pow(var(--config-text-hierarchy), var(--_text-step)) * pow(var(--_density, 1), var(--_density-text, 0))), 1px)",
  "font-size": "var(--_text-font-size)",
  "line-height": "var(--_text-leading)",
  "letter-spacing": "var(--_text-tracking)",
};

/** The softened inks: the ink of whatever the text sits on. */
const INK = { muted: "var(--_surface-ink-muted)", faint: "var(--_surface-ink-faint)" };

// Toolbar check: text sizes set by hand inside a role, which win over it.
const SIZED =
  /^(?:[\w-]+:)*(?:text-(?:xs|sm|base|lg|[2-9]?xl|\[[^\]]*\d(?:px|rem|em)\])(?:\/[\w.[\]]+)?|leading-[\w.[\]-]+|tracking-[\w.[\]-]+)$/;

function inspect(element: Element): string[] {
  if (!element.hasAttribute("data-text")) return [];
  const sized: string[] = [];
  const nodes = [element, ...element.querySelectorAll("*")].slice(0, 2000);
  for (const node of nodes) {
    if (typeof node.className !== "string") continue;
    const classes = node.className.split(/\s+/).filter((name) => SIZED.test(name));
    if (classes.length) sized.push(`<${node.localName}> (${classes.join(" ")})`);
  }
  if (!sized.length) return [];
  const shown = sized.slice(0, 3).join(", ") + (sized.length > 3 ? `, and ${sized.length - 3} more` : "");
  return [
    `${sized.length === 1 ? "One element sets its" : `${sized.length} elements set their`} own text size, line height or letter spacing, which wins over the role: ${shown}. Give ${sized.length === 1 ? "it" : "them"} a role instead.`,
  ];
}

export default defineAspect({
  key: "text",
  label: "Text",
  why: "Size, weight and gray classes chosen per element drift apart, so two card titles end up at two sizes. A role says what the text is; its size, line height, tracking, weight and ink come from the role and from the density around it.",
  description:
    "What the text is: a role that sets its size, line height, letter spacing and, for titles, weight, and how much it stands out. Everything inside inherits it until another role.",
  values: ROLES.map(({ value, label, when, description }) => ({ value, label, when, description })),
  modifiers: [
    {
      value: "muted",
      label: "Muted",
      when: "Secondary text under or beside the main one: descriptions, details under a title.",
      description: "Secondary text: the ink of what it sits on, softened. Descriptions, details under a title.",
    },
    {
      value: "faint",
      label: "Faint",
      when: "Tertiary text: timestamps, metadata, placeholders, hints.",
      description: "Tertiary text: softer still. Timestamps, metadata, placeholders, hints.",
    },
  ],
  // One ink at a time: with both, the CSS would apply only faint.
  modifierGroups: [{ label: "Ink", values: ["muted", "faint"] }],
  modifiersAlone: true,
  // Roles own text sizes: strict turns off text-xs … text-9xl.
  strictTheme: ["text"],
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
    migrate: [
      "text-xs → caption; text-sm → body (interface text, the default: no attribute) or prose (paragraphs); text-base → prose; text-lg → heading; text-xl → title; text-2xl → figure for numbers, title otherwise; text-3xl and up → display.",
      "Remove leading-*, tracking-* and the font-semibold or font-bold of titles. Keep font-medium on labels.",
      "Ink: text-gray-500/600 → `muted`; text-gray-400 → `faint`, after a role or alone (data-text=\"caption muted\", data-text=\"muted\"). Full ink is no modifier.",
      "<body> has the body role: remove text sizes and text colors set on the app's root.",
    ],
    find: "\\btext-(xs|sm|base|lg|[2-9]?xl)\\b|\\btext-\\[[0-9]|\\btext-(gray|neutral|zinc|slate|stone)-[0-9]+|\\bleading-|\\btracking-",
    replaces:
      "text size, line height and letter-spacing classes (text-xs … text-9xl, text-[…px], leading-*, tracking-*), font-semibold or font-bold on display, figure, title and heading, which set their weight, and neutral text colors (text-gray-*, text-neutral-*…), which the muted and faint modifiers replace",
    notes: [
      "Pick a role by what the text is (a card title is heading however short), not by the size you want.",
      "Set it on the element that holds the text, or on a container: everything inside inherits it until another data-text. <body> has the body role, so interface text needs no attribute.",
      "Its ink is a modifier, after the role or alone: data-text=\"caption muted\" for secondary text, data-text=\"faint\" for tertiary text in the role around it; no modifier is full ink. One ink at most: never muted and faint together.",
      "Keep brand and status colors, font-mono, font-medium on labels, uppercase, tabular-nums and truncation: a role owns size, line height, letter spacing, the weight of titles and the ink level.",
      "Sizes follow density: interface text in a tight toolbar is smaller, and a caption next to it shrinks in proportion.",
      "Under a variant, a value's class switches the role and ink: aria-selected:text-body brings data-text=\"muted\" back to full ink (text-display, text-figure, text-title, text-heading, text-body, text-prose, text-caption, each also with -muted and -faint, and text-muted, text-faint). A role class is the whole value, so full ink unless it ends in -muted or -faint; text-muted and text-faint keep the role.",
    ],
  },
  inspect,
  // A value under a variant: a role sets its size and ink whole; an ink alone keeps the role.
  classes: (): Record<string, CssRules> => {
    const classes: Record<string, CssRules> = { "text-muted": { color: INK.muted }, "text-faint": { color: INK.faint } };
    for (const role of ROLES) {
      const rules = { ...roleRules(role), ...SIZE };
      classes[`text-${role.value}`] = { ...rules, color: "var(--_surface-ink)" };
      classes[`text-${role.value}-muted`] = { ...rules, color: INK.muted };
      classes[`text-${role.value}-faint`] = { ...rules, color: INK.faint };
    }
    return classes;
  },
  // A previewed role shows over the size classes the agent hasn't removed yet.
  previewCss: ({ selector: S }): CssRules => ({
    [`[data-design-preview~="text"]${S}`]: {
      "font-size": "var(--_text-font-size) !important",
      "line-height": "var(--_text-leading) !important",
      "letter-spacing": "var(--_text-tracking) !important",
    },
  }),
  css: ({ selector: S, is }): CssRules => ({
    // <body> has the body role: text without one is interface text.
    body: roleRules(ROLES.find((role) => role.value === "body")!),
    // The size where a role is set, and where density changes, so text follows a region.
    [`body, ${S}, [data-density]`]: SIZE,
    // Ink: the one of whatever it sits on, softened. Classes and hover states still win.
    [is("muted")]: { color: INK.muted },
    [is("faint")]: { color: INK.faint },
    ...Object.fromEntries(ROLES.map((role) => [is(role.value), roleRules(role)])),
  }),
});

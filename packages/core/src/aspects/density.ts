import { nestingChain, property } from "../chain.ts";
import { defineAspect } from "../define.ts";
import type { CssRules } from "../types.ts";

// Density is how much room things take. It's a context, not a size: set on a
// region (a toolbar, a sidebar, a card), it rescales everything inside that is
// on Tailwind's spacing scale (padding, gaps, heights, widths, icons) and, by
// its square root, its type scale. A button doesn't choose its size: the same button is
// smaller in a tight toolbar and larger in a loose hero.
//
// Tailwind v4 resolves each spacing utility where it's used, as
// calc(var(--spacing) * n), and each text size as var(--text-*). A region only
// redefines those variables; its classes stay as they are. Padding the corners
// read scales with it, so concentric radii follow. Under a Tailwind prefix the
// variables are Tailwind's prefixed ones (--tw-spacing): it reads them through
// Tailwind's --theme(), and writes them under the name `prefix` in the @plugin
// block gives.
//
// Steps are relative: tight inside tight is tighter. Each step multiplies the
// density of the context by 1 + Step size, or divides it. A region with only
// prefixed values (`lg:tight`) is as dense as its context until one applies.
//
// Heights aren't chosen per component. Every control has one height, the
// Control height setting (h-(--density-control), size-(--density-control)); a part that divides a
// control's surface fills it (h-full), so the control's padding sets its size;
// and a mark drawn inside a control's box (a slider's track and thumb, a
// checkbox) follows the text, like an icon. Density scales all of it.

const STEPS = [
  {
    value: "tighter",
    label: "Tighter",
    when: "Data-heavy regions where scanning matters more than reading: dense tables, inspectors, logs.",
    step: -2,
    description: "Two steps denser than its context: less padding and gaps, smaller controls and text. Dense tables, inspectors.",
  },
  {
    value: "tight",
    label: "Tight",
    when: "Chrome around the content: toolbars, sidebars, menus, secondary panels.",
    step: -1,
    description: "One step denser than its context. Toolbars, sidebars, menus, secondary panels.",
  },
  {
    value: "same",
    label: "Same",
    when: "The default: leave it unset. Behind a prefix, it brings a region back to its context's density (tight lg:same).",
    step: 0,
    description: "As dense as its context.",
  },
  {
    value: "loose",
    label: "Loose",
    when: "Regions people fill in or read slowly: forms, settings, onboarding.",
    step: 1,
    description: "One step roomier than its context. Forms, settings, onboarding.",
  },
  {
    value: "looser",
    label: "Looser",
    when: "Moments that need air: heroes, empty states, landing sections.",
    step: 2,
    description: "Two steps roomier than its context. Heroes, empty states, landing sections.",
  },
];

/** Tailwind's text sizes, which follow density by its square root. */
const TEXT = ["xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "8xl", "9xl"];

/**
 * How much text follows a density: by its square root, so text shrinks less
 * than the space around it. A tight toolbar's spacing is ×0.8, its text ×0.89.
 */
export const textScale = (scale: string) => `sqrt(${scale})`;
/** Density never goes past these, however steps compound. */
const MIN = 0.5;
const MAX = 2;

/**
 * How many regions deep density stays relative, as regions rarely nest: every
 * level is a rule, which the CSS's size pays for. A region deeper still steps
 * from the one two levels up, as the deepest one does. The text aspect stops
 * there too, for the text a region inherits.
 */
export const DEPTH = 4;

/** The density `step` steps away from the context's: the context's itself at 0, which the clamp always keeps. */
const stepped = (step: number) =>
  step === 0 ? "var(--_density-scale-parent)" : `clamp(${MIN}, calc(var(--_density-scale-parent) * pow(calc(1 + var(--config-density-step)), ${step})), ${MAX})`;

/** What a value sets, whole: the density it steps to from its context. */
const density = (value: string | null): Record<string, string> => ({
  "--_density-scale": stepped(STEPS.find((entry) => entry.value === value)?.step ?? 0),
});

/** Elements people use in a row: they take the control height. Marks (checkbox, radio, switch, slider) don't. */
const CONTROL =
  'button:not([role="switch"], [role="checkbox"], [role="radio"]), select, input:not([type="checkbox"], [type="radio"], [type="range"], [type="hidden"]), [role="button"], [role="tab"], [role="combobox"], [role="menuitem"], [role="option"]';

/** The control height where `element` is, in pixels: Control height steps of the spacing there. */
function controlHeight(element: Element): number {
  const probe = element.ownerDocument.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;width:0;height:var(--density-control)";
  // Inside the element, so its own density counts; in its parent when it can't hold children.
  const host = element.matches("input, select, textarea") ? (element.parentElement ?? element) : element;
  host.append(probe);
  const height = probe.getBoundingClientRect().height;
  probe.remove();
  return height;
}

const px = (value: number) => `${Math.round(value * 10) / 10}px`;

// Toolbar check: a control whose height isn't the control height, unless it
// fills a control it divides (a segmented control's item).
function controlNotes(element: Element): string[] {
  const view = element.ownerDocument.defaultView;
  if (!view || !element.matches(CONTROL)) return [];
  const height = element.getBoundingClientRect().height;
  // No taller than its line: text people press (a link-like button in a sentence), not a control.
  const line = Number.parseFloat(view.getComputedStyle(element).lineHeight);
  if (!height || height <= line + 1) return [];
  const control = controlHeight(element);
  if (Math.abs(height - control) <= 1) return [];
  const parent = element.parentElement;
  if (parent) {
    const style = view.getComputedStyle(parent);
    const inside = parent.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
    const fills = Math.abs(height - inside) <= 1 && Math.abs(parent.getBoundingClientRect().height - controlHeight(parent)) <= 1;
    if (fills) return [];
  }
  return [
    `Its height is ${px(height)}, and controls here are ${px(control)} (h-(--density-control)). Give it h-(--density-control), or size-(--density-control) when it's square, so it matches every other control; for a smaller or larger one, set data-density on its region or on it. If it divides another control's surface (an item of a segmented control), give that control h-(--density-control) and this one h-full.`,
  ];
}

// Toolbar check: sizes inside the region that are fixed, so they don't follow.
const FIXED =
  /^(?:[\w-]+:)*-?(?:p[xytrblse]?|pb[se]|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|w|h|size|min-[wh]|max-[wh]|inset(?:-[xy])?|top|right|bottom|left|text|leading)-\[[^\]]*\d(?:px|rem|em)[^\]]*\]$/;

function inspect(element: Element): string[] {
  return [...controlNotes(element), ...fixedNotes(element)];
}

function fixedNotes(element: Element): string[] {
  if (!element.hasAttribute("data-density")) return [];
  const fixed: string[] = [];
  const nodes = [element, ...element.querySelectorAll("*")].slice(0, 2000);
  for (const node of nodes) {
    if (typeof node.className !== "string") continue;
    const classes = node.className.split(/\s+/).filter((name) => FIXED.test(name));
    if (classes.length) fixed.push(`<${node.localName}> (${classes.join(" ")})`);
  }
  if (!fixed.length) return [];
  const shown = fixed.slice(0, 3).join(", ") + (fixed.length > 3 ? `, and ${fixed.length - 3} more` : "");
  return [
    `${fixed.length === 1 ? "One element inside uses" : `${fixed.length} elements inside use`} fixed sizes, which don't follow density: ${shown}. Where they should follow it, use Tailwind's scale instead (p-3, h-9, text-xs…).`,
  ];
}

export default defineAspect({
  key: "density",
  label: "Density",
  // A region keeps its spacing whatever state it's in.
  inStates: "none",
  why: "Size classes on every control (h-8, px-3, text-sm) make a dense toolbar and a roomy form impossible to change together. Density belongs to a region: everything inside scales with it.",
  description:
    "How much room the element and everything inside take, relative to its context: padding, gaps, control sizes and text. Set it on a region, not on each control.",
  values: STEPS.map(({ value, label, when, description }) => ({ value, label, when, description })),
  ordered: true,
  defaultValue: "same",
  // With only prefixed values, a region is as dense as its context until one applies.
  restDefault: "same",
  settings: [
    {
      key: "density-base",
      group: "Density",
      label: "Base density",
      description:
        "The density the whole app starts from: 1 is Tailwind's scale as written, above 1 roomier (1.1 makes everything 10% bigger), below 1 denser. Space and controls change together, and text by the square root, so they stay in proportion. Regions step from here.",
      min: 0.75,
      max: 1.25,
      step: 0.01,
      default: 1,
    },
    {
      key: "density-step",
      group: "Density",
      label: "Density step",
      description: "How much one step changes spacing and sizes: tight is this much denser than its context, loose this much roomier.",
      min: 0,
      max: 0.5,
      step: 0.01,
      default: 0.25,
    },
    {
      key: "density-control",
      group: "Density",
      label: "Control height",
      description:
        "How tall every control is: buttons, fields, selects, segmented controls, tabs, menu and list rows (h-(--density-control), size-(--density-control)). Its padding inside is a third of it (px-(--density-inset)). Density scales it like any size.",
      min: 6,
      max: 14,
      step: 0.5,
      default: 9,
      spacingSteps: true,
    },
  ],
  // The measures a component applies itself, with any size prefix (h-, size-, min-h-, px-…).
  variables: {
    "--density-control": "The height of every control here: Control height steps of the spacing scale, so density scales it.",
    "--density-inset": "A control's padding inside here: a third of its height.",
  },
  agent: {
    global:
      "Redefines --spacing and Tailwind's --text-* sizes on <body> from density-base: at 1 nothing changes. Sets --density-control and --density-inset, the height every control takes and its padding inside (h-(--density-control), px-(--density-inset)), wherever density is.",
    migrate: [
      "Remove size props and size variants from components: each keeps one base size, the medium one.",
      "A small variant becomes data-density=\"tight\": on the region that holds them (a toolbar, a table, a sidebar), or on one control that should recede. A large one becomes `loose`. Sizes that change at a breakpoint are a prefix: data-density=\"tight lg:same\".",
      "Keep spacing, sizes and text on Tailwind's scale (p-3, gap-2, size-4); move arbitrary values (h-[34px], p-[13px]) to the nearest step, or they won't follow.",
      "Control heights become h-(--density-control): h-8, h-9 and h-10 on buttons, fields, selects, tabs, menu items and list rows, size-8 or size-9 on icon buttons (size-(--density-control)). Parts with their own height inside a control (h-7 items in a segmented control) become h-full.",
    ],
    find: "\\b(p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|w|h|size|min-w|min-h|max-w|max-h|top|right|bottom|left|inset)-\\[[0-9]",
    notes: [
      "Density is a context: set it on the region (a toolbar, a sidebar, a card, a form), not on each control. Everything inside follows it.",
      "It owns no property and replaces no classes: it changes the scale (--spacing and Tailwind's text sizes) that padding, gap, size and text classes read, on the element and inside it, so they stay as they are and scale with it. The text the region inherits is the role around it at the region's density, so plain text in a tight region is data-text=\"body\" there (13px), and text a class sized around it keeps its distance from that role, rescaled by the square root of the change (a class on the region still wins). Keep them on the spacing scale (h-(--density-control), size-4) and text roles: arbitrary values (p-[13px], text-[11px]) don't follow.",
      "A breakpoint or a state switches the density with a prefix, relative to the context like the value at rest: data-density=\"tight lg:same\" is tight below lg. With only prefixed values (data-density=\"lg:loose\"), the region is as dense as its context until one applies.",
      "Steps are relative to the context: tight inside a tight region is tighter.",
      "Never choose a height. Every control people use in a row (button, field, select, segmented control, tab, menu item, list or nav row, icon button) has the control height: h-(--density-control), or size-(--density-control) when square. There are no small or large sizes: a smaller or larger control is data-density on its region, or on it.",
      "A part that divides a control's surface (a segmented control's items, a button inside a field) fills it: h-full (h-full aspect-square when square). The control's padding sets its size: h-(--density-control) p-1 leaves the control height minus two p-1.",
      "A mark drawn inside a control's box (a slider's track and thumb, a checkbox, a radio, a switch, an icon) follows the text like an icon: size-4 beside body text, or a fraction of it for a track. The box itself still has h-(--density-control): a slider's control element is h-(--density-control) with the track centered, so it lines up with a field beside it and keeps a full-height target.",
      "What isn't a control has no height: cards, panels, badges and chips in text take their content and padding.",
      "Gaps and paddings stay Tailwind classes, chosen by relation from a few steps: gap-1.5 or gap-2 between the parts of one thing (an icon and its text, a label and its field), gap-3 between the items of a set (gap-x-6 side by side), gap-6 between groups, gap-12 between the sections of a page. A container's padding is larger than the gap inside it.",
    ],
  },
  inspect,
  // A value, whole: the density it steps to from its context.
  rules: (value): CssRules => density(value.base),
  css: ({ selector: S, theme }): CssRules => ({
    ...property("_density-scale", { initial: "1" }),
    ...property("_density-scale-parent", { inherits: false, initial: "1" }),

    // Tailwind's own scale, read before any region redefines it: --theme() is
    // Tailwind's variable, prefixed or not, and nothing where the theme has none.
    ":root": { "--_density-spacing": "--theme(--spacing, initial)" },
    // The page has the Density setting; each region steps from what it sits in.
    body: { "--_density-scale": "var(--config-density-base)" },
    ...nestingChain({ selector: S, depth: DEPTH, values: { "_density-scale": "var(--config-density-base)" } }),
    // A region without a value at rest is as dense as its context. The text it
    // inherits follows it, as the text aspect says (text.ts).
    [S]: density("same"),

    // Wherever density is set, Tailwind's spacing and text sizes follow it, and
    // so do the control height and its padding inside, the public measures.
    [`body, ${S}`]: {
      [theme("--spacing")]: "calc(var(--_density-spacing) * var(--_density-scale))",
      "--density-control": "calc(var(--_density-spacing) * var(--_density-scale) * var(--config-density-control))",
      "--density-inset": "calc(var(--_density-spacing) * var(--_density-scale) * var(--config-density-control) / 3)",
      // How much text follows: by the square root of the density here. Roles read it too.
      "--_density-text-scale": textScale("var(--_density-scale)"),
      // Tailwind's text sizes as its theme has them, written in place (`inline`).
      ...Object.fromEntries(TEXT.map((size) => [theme(`--text-${size}`), `calc(--theme(--text-${size} inline, initial) * var(--_density-text-scale))`])),
    },
  }),
});

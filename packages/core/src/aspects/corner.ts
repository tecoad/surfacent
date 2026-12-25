import { nestingChain, property } from "../chain.ts";
import { defineAspect } from "../define.ts";
import { restToken } from "../syntax.ts";
import { PAINT } from "../theme.ts";
import type { AspectValue, CssRules, UtilityHook } from "../types.ts";

// Only data-corner gives an element a radius: no other attribute does, so a
// surface keeps whatever corners its classes give it.
//
// Every shape (an element with data-corner) reads the radius of the shape it
// sits in and how far its content sits from that shape's edge (the padding).
// A concentric shape follows that curve: the parent radius minus the distance,
// so nested corners stay parallel. Far from the edge the curve means nothing,
// and it keeps a minimum share of the parent radius instead. It takes the
// larger of the two, so it never jumps between them. Any other value is a
// radius of its own, and the shapes inside follow it: the tree starts over.
// A shape with only prefixed values (`md:1`) is concentric until one applies.
//
// Padding classes publish their value (`utilityHooks` below), so shapes read
// it. Ariakit Tailwind's ak-frame does the same with radius and padding
// declared together (`ak-frame-xl/4`).

/** Shapes: the elements with data-corner. */
const SHAPES = "[data-corner]";

const SIDES = ["t", "r", "b", "l"] as const;
type Side = (typeof SIDES)[number];

/** Each side's padding, as the element's classes set it. */
const pad = (side: Side) => `--_corner-pad-${side}`;

// Sides set by each Tailwind padding utility. Logical sides map to physical
// ones: only the largest side counts, so the direction doesn't matter.
const PADDING: Record<string, Side[]> = {
  p: ["t", "r", "b", "l"],
  px: ["l", "r"],
  py: ["t", "b"],
  ps: ["l"],
  pe: ["r"],
  pbs: ["t"],
  pbe: ["b"],
  pt: ["t"],
  pr: ["r"],
  pb: ["b"],
  pl: ["l"],
};

const hooks: Record<string, UtilityHook> = Object.fromEntries(
  Object.entries(PADDING).map(([root, sides]) => [
    root,
    (value: string) => Object.fromEntries(sides.map((side) => [pad(side), value])),
  ]),
);

/** Radii of its own on the slider, as multiples of the base radius. */
const MULTIPLES = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];

const values: AspectValue[] = [
  {
    value: "concentric",
    label: "Concentric",
    when: "A shape inside a rounded one that should follow its curve: a card in a panel, a button in a card, an image in a card. Also a wrapper that adds padding between two shapes.",
    description:
      "Follows the curve of the shape it sits in: that shape's radius minus the padding between them, at least Minimum × its radius.",
  },
  ...MULTIPLES.map((multiple) => ({
    value: String(multiple),
    label: multiple === 0 ? "Square" : `${multiple}×`,
    when:
      multiple === 0
        ? "Shapes that meet an edge: full-bleed sections, a table flush with its card, a toolbar docked to the window."
        : multiple < 1
          ? "A radius of its own, smaller than the base: dense controls, tags, small thumbnails."
          : multiple === 1
            ? "A shape that starts a tree: a card on the page, a dialog, a popover."
            : "A radius of its own, larger than the base: hero cards, large media, marketing sections.",
    description:
      multiple === 0
        ? "No rounding, its own: the shapes inside start over from square."
        : `${multiple === 1 ? "The base radius" : `${multiple}× the base radius`}, its own: the shapes inside follow its curve.`,
  })),
  {
    value: "pill",
    label: "Pill",
    when: "Chips, badges, toggles and buttons meant to be round.",
    description: "Fully round ends, its own: concentric shapes inside stay pills.",
  },
];

// Toolbar checks: what the CSS can't see between a concentric shape and the
// shape it follows.

function largest(...lengths: string[]): number {
  return Math.max(0, ...lengths.map((length) => Number.parseFloat(length) || 0));
}

const radiusOf = (style: CSSStyleDeclaration) =>
  largest(style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius);

const paddingOf = (style: CSSStyleDeclaration) =>
  largest(style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft);

const px = (value: number) => `${Math.round(value * 10) / 10}px`;

/** `<div class="rounded-xl p-1">`, for the agent to find the element in source. */
function describe(element: Element): string {
  const classes = typeof element.className === "string" ? element.className.split(/\s+/).filter(Boolean) : [];
  const shown = classes.slice(0, 8).join(" ") + (classes.length > 8 ? " …" : "");
  return `<${element.localName}${shown ? ` class="${shown}"` : ""}>`;
}

function inspect(element: Element): string[] {
  const view = element.ownerDocument.defaultView;
  const word = restToken(corner, element.getAttribute("data-corner"))?.word ?? corner.restDefault;
  if (!view || !element.hasAttribute("data-corner") || word !== "concentric") return [];
  const notes: string[] = [];
  const shape = element.parentElement?.closest(SHAPES) ?? null;
  const body = element.ownerDocument.body;

  for (let node = element.parentElement; node && node !== shape && node !== body; node = node.parentElement) {
    const style = view.getComputedStyle(node);
    if (radiusOf(style) > 0) {
      notes.push(
        `${describe(node)}, the rounded element it sits in, isn't a shape, so this element follows ${shape ? "a shape further out" : "the base radius"} instead of its curve. Set data-corner on it with its radius, so the shapes inside follow it.`,
      );
      return notes;
    }
    if (shape && paddingOf(style) > 0.5) {
      notes.push(
        `${describe(node)} adds ${px(paddingOf(style))} of padding between this element and its shape, which the corners can't see. Set data-corner="concentric" on it too.`,
      );
    }
  }

  if (shape) {
    const style = view.getComputedStyle(shape);
    const real = paddingOf(style);
    const seen = largest(...SIDES.map((side) => style.getPropertyValue(pad(side))));
    if (Math.abs(real - seen) > 0.5) {
      // A percentage is of the width of the shape's containing block, which what sits in it can't read.
      const relative = typeof shape.className === "string" ? shape.className.split(/\s+/).filter((name) => PERCENTAGE.test(name)) : [];
      notes.push(
        relative.length
          ? `${describe(shape)} has ${px(real)} of padding, but ${relative.join(" ")} is a percentage of the width of its containing block (what it sits in), which the corners inside can't count, so this element follows its curve as if it were ${px(seen)} in. Use a length (p-12, p-[48px]) where the curve should follow it.`
          : `${describe(shape)} has ${px(real)} of padding but its padding classes give ${px(seen)}, so this element follows its curve as if it were ${px(seen)} in. Set that padding with Tailwind classes (p-*, px-*, pt-*…), not inline styles or custom CSS.`,
      );
    }
  }
  return notes;
}

/** A padding class the corners read, with an arbitrary value that's a percentage (p-[5%], md:px-[max(8px,2%)]). */
const PERCENTAGE = new RegExp(`^(?:[\\w-]+:)*(?:${Object.keys(PADDING).join("|")})-\\[[^\\]]*%[^\\]]*\\]$`);

/** Each value's radius. */
const RADIUS: Record<string, string> = {
  concentric: "var(--_corner-curve)",
  ...Object.fromEntries(MULTIPLES.map((multiple) => [String(multiple), `calc(var(--config-corner-radius) * ${multiple})`])),
  pill: "calc(infinity * 1px)",
};

/** What a value sets, whole: its radius, and its content starts at its padding. */
const shape = (radius: string): Record<string, string> => ({ "--_corner-inset": "var(--_corner-pad)", "--_corner-r": radius });

const corner = defineAspect({
  key: "corner",
  label: "Corners",
  // A shape is the element's own: a state that changes it is rare, so the toolbar's states leave it out.
  inStates: "none",
  why: "rounded-* on every element breaks the curves: a rounded button inside a rounded card rarely lines up with it. A shape either follows the curve it sits in (concentric) or takes a radius of its own, which the shapes inside then follow.",
  description: "The element's radius: concentric with the shape it sits in, or its own, which the shapes inside then follow.",
  values,
  ordered: true,
  switchValue: "concentric",
  // Turning concentric off gives a radius of its own: the base radius, until the slider says otherwise.
  switchOffValue: "1",
  // With only prefixed values, a shape follows the curve around it until one applies.
  restDefault: "concentric",
  settings: [
    {
      key: "corner-radius",
      group: "Corners",
      label: "Radius",
      description:
        "Base radius: the radius of top-level shapes, and the unit of each element's slider (1× is this). Nested shapes derive from it.",
      min: 0,
      max: 32,
      step: 1,
      default: 12,
      unit: "px",
    },
    {
      key: "corner-min",
      group: "Corners",
      label: "Minimum",
      description:
        "The share of its parent's radius a concentric shape keeps, at least, when it sits too far from the parent's edge to follow its curve. 1 keeps the parent's radius, 0 lets it go square.",
      min: 0,
      max: 1,
      step: 0.01,
      default: 0.66,
    },
  ],
  agent: {
    migrate: [
      "Every rounded element gets data-corner instead of rounded-*: a shape that starts a tree (a card at the top of a page, a dialog, a popover) data-corner=\"1\", or another multiple of the base radius; one inside a shape that should follow its curve (a card in a panel, a button in a card, an image) `concentric`. Pills: `pill`. Flush or attached shapes: `0`.",
      "A radius that changes at a breakpoint or with a state is a prefix in the attribute: rounded-none md:rounded-xl becomes data-corner=\"0 md:1\".",
      "Keep paddings as Tailwind classes (p-*, px-*…): they're the distance the corners subtract. A wrapper that adds padding between two shapes gets data-corner=\"concentric\".",
    ],
    find: "\\brounded(-|\\b)",
    replaces: "border-radius utilities (rounded, rounded-*, rounded-t-*, rounded-s-* and the like)",
    notes: [
      "It owns border-radius, all four corners: on the element it wins over any rounded-* class, whatever its variant (rounded-lg, rounded-t-none, md:rounded-xl). Remove them. Keep padding, layout, borders and colors.",
      "Only data-corner sets a radius: data-surface never does. An element without data-corner keeps its rounded-* classes, and the shapes inside don't see it.",
      "concentric follows the nearest ancestor with data-corner: its radius minus the padding between them, at least Minimum × its radius. Any other value is a radius of its own, and the shapes inside follow it.",
      "A breakpoint or a state switches the radius with a prefix: data-corner=\"0 md:1\" is square on phones and rounded from md. With only prefixed values (data-corner=\"md:1\"), the shape is concentric until one applies.",
      "The space between a shape and what sits in it comes from Tailwind padding classes (p-*, px-*, pt-*…, with their variants and arbitrary values): keep padding in classes, not inline styles or custom CSS. A percentage (p-[5%]) doesn't count either: it's a share of the width of the shape's containing block (what the shape sits in), which what sits in the shape can't read, so use a length (p-12, p-[48px]) where the curve should follow it.",
      'A wrapper without data-corner hides the padding it adds between two shapes: give it data-corner="concentric"; it has no paint, so its radius never shows.',
      "A child flush with a shape's edge that paints its own background (an image, a header) follows the shape's curve with data-corner=\"concentric\".",
    ],
  },
  // Corners own radii: strict turns off rounded-sm … rounded-4xl (rounded-none and rounded-full stay).
  strictTheme: ["radius"],
  eases: ["border-radius"],
  utilityHooks: hooks,
  inspect,
  // A value, whole: its radius, which the shapes inside follow.
  rules: (value): CssRules => shape(RADIUS[value.base ?? "concentric"] ?? RADIUS.concentric),
  css: (): CssRules => ({
    // Typed values, so each level resolves to pixels instead of a growing expression.
    ...property("_corner-r", { syntax: "<length>", initial: "0px" }),
    ...Object.assign(
      {},
      ...["_corner-r-parent", "_corner-inset", "_corner-inset-parent", "_corner-pad", "_corner-curve"].map((name) =>
        property(name, { syntax: "<length>", inherits: false, initial: "0px" }),
      ),
      // What the classes set. Not inherited: an element without them has none, whatever its ancestors have.
      ...SIDES.map((side) => property(`_corner-pad-${side}`, { syntax: "<length>", inherits: false, initial: "0px" })),
    ),

    // Each shape reads the radius and the padding of the shape it sits in. A
    // top-level one sits on the page: a shape of the base radius with no padding.
    // Seven shapes deep, fewer than surfaces nest: every level is a rule, which
    // the CSS's size pays for. A shape deeper still follows the one two levels up.
    ...nestingChain({ selector: SHAPES, depth: 7, values: { "_corner-r": "var(--config-corner-radius)", "_corner-inset": "0px" } }),

    [SHAPES]: {
      "--_corner-pad": `max(${SIDES.map((side) => `var(${pad(side)})`).join(", ")})`,
      // The parent's curve, or Minimum × its radius when the curve is smaller.
      "--_corner-curve":
        "max(calc(var(--_corner-r-parent) - var(--_corner-inset-parent)), calc(var(--_corner-r-parent) * var(--config-corner-min)))",
      // Concentric until a value says otherwise.
      ...shape(RADIUS.concentric),
      // Important, so the attribute wins over rounded-* classes, whatever their variant.
      // As the page paints (`--config-paint`): square at 0, whatever the shapes around.
      "border-radius": `calc(var(--_corner-r) * var(${PAINT})) !important`,
    },
  }),
});

export default corner;

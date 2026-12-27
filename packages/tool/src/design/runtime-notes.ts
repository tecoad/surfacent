// What the build can't see, checked in the page: the lint reads the code, the
// toolbar reads the DOM. Notes for the picker, for the element's prompt, and
// (the first two) for the marks the toolbar puts on the page:
//
// - A prefixed token the page has no CSS for: the build refused it (an
//   unknown prefix, `visited:`), which the lint's own message says, or it
//   never saw it, since the code puts it together (`${bp}:raised`) or the
//   build doesn't scan the file that has it. Or the dev server runs
//   surfacent/vite from before an update, which writes none, the toolbar's
//   new ones included, until it restarts.
// - A value that isn't one, passed in from somewhere the lint can't follow.
// - The lint's warning on a prefixed token the build compiles (a negated
//   `:visited`, the same as no prefix), which only the dev server knows: the
//   page's CSS has the token either way.
// - An element whose attribute paints its background (a surface) inside an
//   ancestor that paints one of its own without the attribute: it's measured
//   from the nearest ancestor with the attribute, not from that background.
//   <body> and <html> count too, when what shows there isn't what the aspect
//   paints the page with.

import { cssContext, parseAttribute, type Aspect, type CssRules } from "surfacent-core";
import { pageAspects, type AspectChanges } from "./aspects";
import { originalValue } from "./preview";
import { devServerStale, hasTokenCss, tokenRefusal, tokenWarning } from "./token-css";

/** "a", "a and b", "a, b and c". */
function list(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : (items[0] ?? "");
}

/** `<aside class="w-64 bg-gray-900">`, for the agent to find the element in source. */
function describe(element: Element): string {
  const classes = typeof element.className === "string" ? element.className.split(/\s+/).filter(Boolean) : [];
  const shown = classes.slice(0, 8).join(" ") + (classes.length > 8 ? " …" : "");
  return `<${element.localName}${shown ? ` class="${shown}"` : ""}>`;
}

/** What the lint would say about the value, had it read it: it may come from a prop, or from code. */
function problemNotes(aspect: Aspect, value: string | null): string[] {
  return [...new Set(parseAttribute(aspect, value).problems.map((problem) => problem.message))];
}

/**
 * Prefixed tokens the code renders on the element that the page has no CSS
 * for, by why: the build refused them (the lint's own message says why, as
 * the dev server answers), or never saw them, since they compile. Until the
 * dev server answers, or without one, the note says it's one or the other.
 * New tokens from the toolbar aren't in the code yet: the dev server gives
 * the preview their CSS, unless it's from before an update, which gives none.
 */
function missingCssNotes(element: Element, aspect: Aspect, source: string | null, value: string | null): string[] {
  if (value === null) return [];
  const nothing = (tokens: string[]) =>
    `${aspect.attribute}: ${list(tokens)} ${tokens.length === 1 ? "has no CSS on this page, so it does" : "have no CSS on this page, so they do"} nothing.`;
  const lacking = [
    ...new Set(
      parseAttribute(aspect, value)
        .tokens.filter((token) => token.prefix && hasTokenCss(element.ownerDocument, aspect, token.raw) === false)
        .map((token) => token.raw),
    ),
  ];
  if (lacking.length && devServerStale()) {
    const one = lacking.length === 1;
    return [
      `${nothing(lacking.map((raw) => `"${raw}"`))} The dev server started before surfacent was updated, so it doesn't write ${one ? "it" : "them"}: restart it.`,
    ];
  }
  const written = new Set(parseAttribute(aspect, source).tokens.map((token) => token.raw));
  const refused = new Set<string>();
  const unseen: string[] = [];
  const unknown: string[] = [];
  for (const raw of lacking.filter((token) => written.has(token))) {
    const why = tokenRefusal(aspect, raw);
    if (why) refused.add(why);
    else (why === null ? unseen : unknown).push(`"${raw}"`);
  }
  const notes = [...refused];
  if (unseen.length) {
    const one = unseen.length === 1;
    notes.push(
      `${nothing(unseen)} The build (surfacent/vite) writes a prefixed token's CSS only where the code has it as text, and it didn't find ${one ? "this one" : "these"}: ${one ? "it's" : "they're"} put together in code (like \`\${bp}:raised\`) or ${one ? "it's" : "they're"} in a file the build doesn't scan. Write ${one ? "it" : "them"} out in the attribute: ${aspect.attribute}="${value}".`,
    );
  }
  if (unknown.length) {
    const one = unknown.length === 1;
    notes.push(
      `${nothing(unknown)} Either the build (surfacent/vite) didn't find ${one ? "it" : "them"}, since ${one ? "it's" : "they're"} put together in code (like \`\${bp}:raised\`) or in a file it doesn't scan, or it refused ${one ? "it" : "them"}: \`npx surfacent lint\` says which.`,
    );
  }
  return notes;
}

/** The lint's warnings on the value's prefixed tokens, which the build compiles anyway, as the dev server says them: undefined until it answers. */
function warningNotes(aspect: Aspect, value: string | null): string[] {
  const tokens = new Set(parseAttribute(aspect, value).tokens.flatMap((token) => (token.prefix ? [token.raw] : [])));
  return [...new Set([...tokens].flatMap((raw) => tokenWarning(aspect, raw) ?? []))];
}

/** Whether a computed background color shows at all. */
function painted(color: string): boolean {
  if (!color || color === "transparent") return false;
  const alpha = /\/\s*([\d.]+)%?\s*\)$/.exec(color) ?? /^rgba\(.*,\s*([\d.]+)%?\s*\)$/.exec(color);
  return !alpha || Number.parseFloat(alpha[1]!) > 0;
}

/** The element's background color as it settles: one a transition is on the way to counts as there. */
function backgroundOf(view: Window, node: Element): string {
  for (const animation of node.getAnimations?.() ?? []) {
    if (!("transitionProperty" in animation) || animation.transitionProperty !== "background-color") continue;
    const effect = animation.effect as KeyframeEffect | null;
    const frames = typeof effect?.getKeyframes === "function" ? effect.getKeyframes() : [];
    const end = frames[frames.length - 1]?.backgroundColor;
    if (typeof end === "string") return end;
  }
  return view.getComputedStyle(node).backgroundColor;
}

/** The aspect's own CSS, as the plugin writes it. */
const ownCss = new Map<Aspect, CssRules>();
const cssOf = (aspect: Aspect) => {
  let css = ownCss.get(aspect);
  if (!css) {
    css = aspect.css(cssContext(aspect));
    ownCss.set(aspect, css);
  }
  return css;
};

/** The background-color the aspect's own rule for `selector` declares (`[data-surface]`, `body`), if any. */
function declaredBackground(aspect: Aspect, selector: string): string | null {
  for (const [key, rules] of Object.entries(cssOf(aspect))) {
    if (typeof rules !== "object" || !key.split(",").some((part) => part.trim() === selector)) continue;
    const background = rules["background-color"];
    if (typeof background === "string") return background.replace(/\s*!important\s*$/, "");
  }
  return null;
}

/** The aspects whose attribute paints the element's background: their own rule sets background-color. */
const paints = (aspect: Aspect) => declaredBackground(aspect, `[${aspect.attribute}]`) !== null;

/** A property of the toolbar's own that holds a color: a background computed with it changes nothing on the page. */
const PROBE = "--surfacent-toolbar-probe";

/**
 * `background`, as an aspect declares it (`var(--_surface-fill)`), computed
 * on `element` as a color, through a stylesheet of the toolbar's own adopted
 * for the moment: the page's DOM stays as it is. Undefined where the browser
 * can't (no registered properties, or no constructed stylesheets).
 */
function computedOn(element: Element, background: string): string | undefined {
  const doc = element.ownerDocument;
  const view = doc.defaultView;
  if (!view || typeof view.CSS?.registerProperty !== "function" || !Array.isArray(doc.adoptedStyleSheets)) return undefined;
  try {
    view.CSS.registerProperty({ name: PROBE, syntax: "<color>", inherits: false, initialValue: "transparent" });
  } catch {
    // Registered already.
  }
  const sheet = new view.CSSStyleSheet();
  sheet.replaceSync(`${element.localName} { ${PROBE}: ${background}; }`);
  const before = doc.adoptedStyleSheets;
  doc.adoptedStyleSheets = [...before, sheet];
  try {
    return view.getComputedStyle(element).getPropertyValue(PROBE).trim();
  } finally {
    doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((entry) => entry !== sheet);
  }
}

/** A 1×1 canvas per document, to read colors back alike whatever form they're written in (oklch, oklab, rgb). */
const swatches = new WeakMap<Document, CanvasRenderingContext2D | null>();

/** Whether two computed colors show the same on screen, to a step of 8-bit sRGB. */
function sameColor(doc: Document, one: string, other: string): boolean {
  if (one === other) return true;
  let context = swatches.get(doc);
  if (context === undefined) {
    const canvas = doc.createElement("canvas");
    canvas.width = canvas.height = 1;
    context = canvas.getContext("2d", { willReadFrequently: true });
    swatches.set(doc, context);
  }
  if (!context) return false;
  const paint = (color: string) => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    return context.getImageData(0, 0, 1, 1).data;
  };
  const first = paint(one);
  const second = paint(other);
  return first.every((channel, index) => Math.abs(channel - second[index]!) <= 1);
}

/** A background on <body> or <html>, which are the page, when it isn't what the aspect paints there. */
function pageNote(aspect: Aspect, node: Element, hidden: Element | null): string {
  const what = `${describe(node)}, which paints a background of its own${hidden ? `, while ${describe(hidden)} hides` : " over"} the one ${aspect.attribute} gives the page`;
  const remove = hidden ? `Remove the background classes from <${node.localName}> and <${hidden.localName}>.` : `Remove the background class from <${node.localName}>.`;
  return `It sits on ${what}, so this element is measured from that one, not from the background that shows, and may not stand out on it. ${remove}`;
}

/** A background painted between the element and the nearest ancestor with the attribute, which its tone is measured from. */
function backdropNotes(element: Element, aspect: Aspect, value: string | null): string[] {
  const doc = element.ownerDocument;
  const view = doc.defaultView;
  if (value === null || !view || !paints(aspect)) return [];
  // <body>, when a class takes away the background the aspect paints there.
  let hidden: Element | null = null;
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node.hasAttribute(aspect.attribute)) return [];
    const background = backgroundOf(view, node);
    if (node === doc.body || node === doc.documentElement) {
      // The page: what the aspect paints there is what every tone is measured from.
      const declared = declaredBackground(aspect, node.localName) ?? declaredBackground(aspect, ":root");
      const own = declared === null ? null : computedOn(node, declared);
      if (own === undefined || (own !== null && sameColor(doc, own, background))) return [];
      if (painted(background)) return [pageNote(aspect, node, hidden)];
      if (own !== null) hidden = node;
      continue;
    }
    if (!painted(background)) continue;
    const around = node.parentElement?.closest(`[${aspect.attribute}]`);
    return [
      `It sits in ${describe(node)}, which paints a background of its own but has no ${aspect.attribute}, so this element is measured from ${around ? describe(around) : "the page"}, not from that background, and may not stand out on it. Give that element ${aspect.attribute} in place of its background class, so what sits in it follows its tone.`,
    ];
  }
  return [];
}

/**
 * What the build couldn't check on the element, for the aspects in `keys`:
 * its value with `changes` applied (the attribute as the code renders it
 * otherwise), read from the page as it is.
 */
export function runtimeNotes(element: Element, keys: readonly string[], changes: AspectChanges = {}): string[] {
  return pageAspects()
    .filter((aspect) => keys.includes(aspect.key))
    .flatMap((aspect) => {
      const source = originalValue(element, aspect.attribute);
      const value = aspect.key in changes ? (changes[aspect.key] ?? null) : source;
      return [...problemNotes(aspect, value), ...missingCssNotes(element, aspect, source, value), ...warningNotes(aspect, value), ...backdropNotes(element, aspect, value)];
    });
}

/**
 * Every problem the lint has with the element's attributes that the toolbar
 * can know, errors and warnings, whether the build saw them or not (they may
 * come from props, or from code): values that aren't ones, prefixed tokens
 * the page has no CSS for, and the lint's warning on a prefixed token the
 * build compiles, once the dev server says it. What the toolbar marks on the
 * page.
 */
export function lintNotes(element: Element): string[] {
  return pageAspects().flatMap((aspect) => {
    const value = element.getAttribute(aspect.attribute);
    if (value === null) return [];
    return [...problemNotes(aspect, value), ...missingCssNotes(element, aspect, originalValue(element, aspect.attribute), value), ...warningNotes(aspect, value)];
  });
}

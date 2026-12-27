// Live preview: an intent picked in the toolbar is written to the element
// right away, so the page shows the result before the agent edits the source.
// The attribute the source had is remembered, so a preview can be undone.
//
// The attribute wins over the element's classes by itself (what it owns is
// !important), so a preview needs no overrides. A token with a prefix the code
// doesn't have yet has no CSS: the dev server compiles it (./token-css), for
// the previewed elements alone, which are marked with the aspects they
// preview. While the picker hovers a state (its `hover:up`, `hover:accent`),
// the element shows its tokens as if their prefix applied. Undone or settled,
// the page is as the build makes it: the marks and the CSS that came for them
// go.

import { cssContext, parseAttribute, type Aspect, type CssRules } from "surfacent-core";
import { aspects, pageAspects, type AspectChanges } from "./aspects";
import { addCss, ensureTokenCss, pruneCss } from "./token-css";

// The aspects the element previews, `surface color`: the CSS a preview fetches applies to them alone.
const MARK = "data-design-preview";
// The tokens hovered in the picker, `<aspect>:<token>` each, which the element shows as if their prefix applied.
const TRY = "data-design-try";
const originals = new WeakMap<Element, Map<string, string | null>>();

/** `text` as a CSS string: `"…"`, with what would end or break it escaped. */
function cssString(text: string): string {
  const escaped = text.replace(/["\\]/g, "\\$&").replace(/[\n\r\f]/g, (char) => `\\${char.charCodeAt(0).toString(16)} `);
  return `"${escaped}"`;
}

function mark(element: Element, key: string, on: boolean) {
  const keys = new Set((element.getAttribute(MARK) ?? "").split(/\s+/).filter(Boolean));
  if (on) keys.add(key);
  else keys.delete(key);
  if (keys.size) element.setAttribute(MARK, [...keys].join(" "));
  else element.removeAttribute(MARK);
}

function remember(element: Element, attribute: string) {
  let saved = originals.get(element);
  if (!saved) {
    saved = new Map();
    originals.set(element, saved);
  }
  if (!saved.has(attribute)) saved.set(attribute, element.getAttribute(attribute));
}

function write(element: Element, attribute: string, value: string | null) {
  if (value == null) element.removeAttribute(attribute);
  else if (element.getAttribute(attribute) !== value) element.setAttribute(attribute, value);
}

/** The value the element had before any preview. */
export function originalValue(element: Element, attribute: string): string | null {
  const saved = originals.get(element);
  return saved?.has(attribute) ? saved.get(attribute)! : element.getAttribute(attribute);
}

/** Shows exactly `changes` on the element; aspects not in `changes` go back to their original value. */
export function previewChanges(element: Element, changes: AspectChanges = {}) {
  const doc = element.ownerDocument;
  for (const aspect of pageAspects()) {
    if (!(aspect.key in changes)) {
      revertAspect(element, aspect);
      continue;
    }
    const value = changes[aspect.key] ?? null;
    remember(element, aspect.attribute);
    write(element, aspect.attribute, value);
    mark(element, aspect.key, value !== null);
    // The previewed elements that show this value: the CSS it gets keeps to them.
    if (value !== null) ensureTokenCss(doc, aspect, value, `[${MARK}~=${cssString(aspect.key)}][${aspect.attribute}=${cssString(value)}]`);
  }
  pruneCss(doc);
}

/**
 * What the page's code renders for the attribute now. React keeps the props
 * of each element it renders; after the agent edits the source and the page
 * reloads the module, they hold the new value, while the DOM still shows the
 * preview's. Elements React doesn't render fall back to the value before any
 * preview.
 */
function renderedValue(element: Element, attribute: string, before: string | null): string | null {
  const key = Object.keys(element).find((name) => name.startsWith("__reactProps$"));
  if (!key) return before;
  const value = (element as unknown as Record<string, Record<string, unknown> | undefined>)[key]?.[attribute];
  return value == null || value === false ? null : String(value);
}

function revertAspect(element: Element, aspect: Aspect) {
  mark(element, aspect.key, false);
  const saved = originals.get(element);
  if (!saved?.has(aspect.attribute)) return;
  write(element, aspect.attribute, renderedValue(element, aspect.attribute, saved.get(aspect.attribute)!));
  saved.delete(aspect.attribute);
}

/** `rules` as flat CSS on `selector`: rules on the same element (`&[data-surface]`) beside it, at-rules around it. */
function flatten(selector: string, rules: CssRules): string {
  let own = "";
  let more = "";
  for (const [key, value] of Object.entries(rules)) {
    if (typeof value === "string") own += `${key}: ${value}; `;
    else if (key.startsWith("@")) more += `${key} { ${flatten(selector, value)}} `;
    else more += flatten(key.replaceAll("&", selector), value);
  }
  return `${own ? `${selector} { ${own}} ` : ""}${more}`;
}

/** One token the element shows as if its prefix applied, as its mark holds it. */
const tryEntry = (aspect: Aspect, token: string) => `${aspect.key}:${token}`;

/** The elements marked to show `token` as if its prefix applied. */
const trying = (aspect: Aspect, token: string) => `[${TRY}~=${cssString(tryEntry(aspect, token))}]`;

/**
 * The CSS that shows `token` on an element marked with it, as if its prefix
 * applied: its word's rules, from the registry, one attribute more specific
 * than any token's rule, so it wins over them. Null when it isn't one token of
 * the aspect.
 */
export function situationCss(aspect: Aspect, token: string): string | null {
  const [read, ...more] = parseAttribute(aspect, token).tokens;
  if (!read || more.length) return null;
  // A movement still skips what it skips in the page (a disabled element).
  const when = read.value.part === "move" && aspect.moves?.when ? `:where(${aspect.moves.when})` : "";
  const selector = `[${aspect.attribute}]${trying(aspect, token)}${when}`;
  return `@layer base { ${flatten(selector, aspect.rules(read.value, cssContext(aspect)))}}\n`;
}

/**
 * Shows the tokens hovered in the picker on the element as if their prefix
 * applied: `tokens` for the aspect `key`, in place of what it showed for it,
 * what it shows for the others kept. Without a key, it stops for every aspect.
 */
export function previewTry(element: Element, key?: string, tokens: readonly string[] = []) {
  const doc = element.ownerDocument;
  const aspect = pageAspects().find((entry) => entry.key === key);
  const others = aspect ? (element.getAttribute(TRY) ?? "").split(/\s+/).filter((entry) => entry && !entry.startsWith(`${aspect.key}:`)) : [];
  const own = aspect
    ? tokens.flatMap((token) => {
        const css = situationCss(aspect, token);
        if (!css) return [];
        addCss(doc, `${TRY} ${tryEntry(aspect, token)}`, css, trying(aspect, token));
        return [tryEntry(aspect, token)];
      })
    : [];
  const entries = [...others, ...own];
  if (entries.length) element.setAttribute(TRY, entries.join(" "));
  else element.removeAttribute(TRY);
  pruneCss(doc);
}

/** Undoes every preview on the element. */
export function revertPreview(element: Element) {
  for (const aspect of aspects) revertAspect(element, aspect);
  element.removeAttribute(TRY);
  pruneCss(element.ownerDocument);
}

/** Keeps the previewed values, e.g. once the agent applied them in source: they're the source's now, with the CSS the build gives them. */
export function settlePreview(element: Element) {
  originals.delete(element);
  element.removeAttribute(MARK);
  element.removeAttribute(TRY);
  pruneCss(element.ownerDocument);
}

/** Finds the element an annotation points to, for previews restored after a reload. */
export function findElement(selector: string | undefined): Element | null {
  if (!selector) return null;
  try {
    return document.querySelector(selector);
  } catch {
    return null;
  }
}

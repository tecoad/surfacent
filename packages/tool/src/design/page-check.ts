// The lint's runtime half: while the toolbar is open, every element with an
// aspect's attribute is checked as the page has it, and every one the lint
// would have a problem with is marked, errors and warnings, whether the build
// saw its value or not: a value passed in that isn't one, a prefixed token
// without CSS (put together in code, or refused by the build), and the
// lint's warning on a token the build compiles (a negated :visited). The page
// is checked again when it changes, all in one go, at most once every WAIT,
// and when the dev server says what it knows of a token.

import { aspects } from "./aspects";
import { lintNotes } from "./runtime-notes";
import { onVerdict } from "./token-css";

/** Every element an aspect's attribute is on. */
const SELECTOR = aspects.map((aspect) => `[${aspect.attribute}]`).join(", ");
/** The least time between two checks while the page keeps changing, in milliseconds. */
const WAIT = 300;
/** The toolbar's own elements, whose changes are never the page's. */
const TOOLBAR = "surfacent-toolbar, [data-surfacent-portal], [data-feedback-toolbar]";

/** The elements the lint would have a problem with, in document order, each with what it would say. */
export function checkPage(doc: Document): Map<Element, string[]> {
  const flagged = new Map<Element, string[]>();
  for (const element of doc.querySelectorAll(SELECTOR)) {
    const notes = lintNotes(element);
    if (notes.length && !element.closest(TOOLBAR)) flagged.set(element, notes);
  }
  return flagged;
}

const asElement = (node: Node) => (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : null);

/** A change that can change what the check finds: an aspect's attribute, an element that comes or goes, a stylesheet's text. */
function matters(record: MutationRecord): boolean {
  if (asElement(record.target)?.closest(TOOLBAR)) return false;
  if (record.type === "attributes" || record.target.nodeName === "STYLE") return true;
  return [...record.addedNodes, ...record.removedNodes].some((node) => {
    const element = asElement(node);
    return !!element && !element.closest(TOOLBAR);
  });
}

/**
 * Checks the page now, then again each time it changes, at most once every
 * WAIT, and gives each result to `onCheck`. Returns what stops it.
 */
export function watchPage(doc: Document, onCheck: (flagged: Map<Element, string[]>) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    timer = undefined;
    onCheck(checkPage(doc));
  };
  const soon = () => {
    timer ??= setTimeout(check, WAIT);
  };
  const observer = new MutationObserver((records) => {
    if (records.some(matters)) soon();
  });
  observer.observe(doc.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: aspects.map((aspect) => aspect.attribute),
  });
  // A stylesheet that finishes loading brings tokens without changing the DOM.
  const loaded = (event: Event) => {
    if (asElement(event.target as Node)?.localName === "link") soon();
  };
  doc.addEventListener("load", loaded, true);
  // The dev server says what it knows of a token: why it has no CSS, or the lint's warning on it.
  const stopVerdicts = onVerdict(soon);
  check();
  return () => {
    observer.disconnect();
    doc.removeEventListener("load", loaded, true);
    stopVerdicts();
    clearTimeout(timer);
  };
}

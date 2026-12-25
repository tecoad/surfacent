// The picker's tiles for an aspect whose values paint the element's material
// (`tiles`, the surface's positions): how each candidate value paints this
// element at rest where it sits, read from the page. A stand-in for the
// element, with its attributes and the candidate value, goes beside it for the
// time of one read, so it sits in the same context: what it's nested in, its
// own color, the dimmer. Every surfacent attribute on it keeps only its value
// at rest, so a state the element is in (data-checked, aria-selected) or a
// breakpoint doesn't paint over the value the tile shows. It's hidden, never
// transitions, and is gone before the page paints again. The plane under the
// tiles is what the element sits on. A candidate can also show one prefixed
// token as if its prefix applied (a state's move, `hover:up/40`), the way the
// picker's preview shows it on the element.

import { useEffect, useMemo, useState } from "react";
import type { MaterialPaint } from "surfacent-ui";
import { aspects } from "./aspects";
import { isLive, LIVE_ATTRIBUTE } from "./live";
import { previewTry } from "./preview";
import { pruneCss } from "./token-css";

/**
 * The attribute values to read, each under the key the picker knows it by; null
 * is no attribute. `tried` is a prefixed token it shows as if its prefix applied.
 */
export type Candidate = { key: string; value: string | null; tried?: string };

export type Material = { plane: string; paints: Record<string, MaterialPaint> };

/** Elements a stand-in would make load or run something: read as a div. */
const INERT = new Set(["audio", "canvas", "embed", "iframe", "img", "link", "object", "picture", "script", "slot", "source", "style", "template", "track", "video"]);

/** Attributes the stand-in leaves behind: identity, what loads or runs, and the toolbar's preview marks. */
const DROPPED = new Set(["id", "name", "for", "form", "src", "srcset", "autofocus", "data-design-preview", "data-design-try"]);

/** Hidden, out of the flow, still. */
const STAND_IN: [string, string][] = [
  ["position", "absolute"],
  ["visibility", "hidden"],
  ["pointer-events", "none"],
  ["width", "0"],
  ["height", "0"],
  ["overflow", "hidden"],
  ["transition", "none"],
  ["animation", "none"],
];

/**
 * The tiles' paints (null without candidates), read again when the candidates
 * change and when the page's root does (the dimmer, a theme class) or the
 * system's scheme, which change every tone.
 */
export function useMaterial(element: Element | null | undefined, attribute: string, candidates: Candidate[] | null): Material | null {
  const [page, setPage] = useState(0);
  const reading = candidates !== null && !!element;
  useEffect(() => {
    if (!reading) return;
    const doc = element.ownerDocument;
    // Not while a setting moves: reading the tiles restyles the page between its steps. Once it settles.
    const again = () => {
      if (!isLive()) setPage((count) => count + 1);
    };
    const observer = new MutationObserver(again);
    observer.observe(doc.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme", LIVE_ATTRIBUTE] });
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", again);
    return () => {
      observer.disconnect();
      scheme.removeEventListener("change", again);
    };
  }, [element, reading]);
  const key = candidates ? JSON.stringify(candidates) : null;
  return useMemo(() => (candidates ? readMaterial(element, attribute, candidates) : null), [element, attribute, key, page]);
}

/**
 * How each candidate paints `element` where it sits, and what it sits on. Null
 * where a stand-in can't sit beside it: no element, the page's root or body,
 * or an element outside HTML.
 */
export function readMaterial(element: Element | null | undefined, attribute: string, candidates: Candidate[]): Material | null {
  const doc = element?.ownerDocument;
  const view = doc?.defaultView;
  if (!element || !doc || !view || !(element instanceof view.HTMLElement)) return null;
  if (!element.parentElement || element === doc.body || element === doc.documentElement) return null;
  const tag = INERT.has(element.localName) ? "div" : element.localName;
  const standIns = candidates.map(({ value }) => {
    const standIn = doc.createElement(tag);
    for (const { name, value: written } of Array.from(element.attributes)) {
      if (!DROPPED.has(name) && !name.startsWith("on")) standIn.setAttribute(name, written);
    }
    if (value === null) standIn.removeAttribute(attribute);
    else standIn.setAttribute(attribute, value);
    for (const { attribute: name } of aspects) {
      const rest = atRest(standIn.getAttribute(name));
      if (rest) standIn.setAttribute(name, rest);
      else standIn.removeAttribute(name);
    }
    for (const [property, setting] of STAND_IN) standIn.style.setProperty(property, setting, "important");
    return standIn;
  });
  element.after(...standIns);
  // A token tried applies to the aspect's attribute, present even with nothing at rest (a ghost's move).
  const aspect = aspects.find((entry) => entry.attribute === attribute);
  candidates.forEach(({ tried }, index) => {
    if (!tried || !aspect) return;
    if (!standIns[index]!.hasAttribute(attribute)) standIns[index]!.setAttribute(attribute, "");
    previewTry(standIns[index]!, aspect.key, [tried]);
  });
  try {
    const paints: Record<string, MaterialPaint> = {};
    candidates.forEach(({ key }, index) => {
      const style = view.getComputedStyle(standIns[index]!);
      paints[key] = paintOf(style.backgroundColor, style.boxShadow);
    });
    return { plane: planeOf(element, view), paints };
  } finally {
    for (const standIn of standIns) standIn.remove();
    if (candidates.some(({ tried }) => tried)) pruneCss(doc);
  }
}

/** An attribute's tokens at rest, without the prefixed ones (a prefix ends in `:`); "" for none. */
export function atRest(raw: string | null): string {
  return (raw ?? "")
    .split(/\s+/)
    .filter((token) => token && !token.includes(":"))
    .join(" ");
}

/** The fill of the nearest ancestor that paints one: what the element sits on. */
function planeOf(element: Element, view: Window): string {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const fill = fillOf(node, view);
    if (alphaOf(fill) > 0.5) return fill;
  }
  return "white";
}

/**
 * An element's fill, where it's going: the stand-ins are new, so they never
 * ease, but what holds the element eases to a new tone (the dimmer), and its
 * computed fill is where that easing starts.
 */
function fillOf(node: Element, view: Window): string {
  const easing = node
    .getAnimations?.()
    .find((animation) => "transitionProperty" in animation && animation.transitionProperty === "background-color");
  const effect = easing?.effect;
  const to = effect && "getKeyframes" in effect ? (effect as KeyframeEffect).getKeyframes().at(-1)?.backgroundColor : undefined;
  return typeof to === "string" ? to : view.getComputedStyle(node).backgroundColor;
}

/** A paint from computed values: the fill, the layers drawn inside the box, and whether any falls outside it. */
export function paintOf(background: string, boxShadow: string): MaterialPaint {
  const layers = boxShadow === "none" ? [] : splitTop(boxShadow);
  const inside = layers.filter((layer) => /\binset\b/.test(layer));
  const lifted = layers.some((layer) => !/\binset\b/.test(layer) && casts(layer));
  return { fill: alphaOf(background) > 0.01 ? background : null, shadow: inside.join(", ") || "none", lifted };
}

/** An outer layer that shows: a color you can see, moved or blurred past the box. */
function casts(layer: string): boolean {
  if (alphaOf(colorIn(layer)) <= 0.01) return false;
  const lengths = layer.replace(COLOR, " ").match(/-?\d*\.?\d+(?=px)/g)?.map(Number) ?? [];
  const [x = 0, y = 0, blur = 0] = lengths;
  return x !== 0 || y !== 0 || blur > 0;
}

/** A computed color, as Chrome, Safari and Firefox write it. */
const COLOR = /(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)|#[0-9a-f]{3,8}\b|\btransparent\b/i;

function colorIn(layer: string): string {
  return layer.match(COLOR)?.[0] ?? "currentcolor";
}

/** A color's alpha, 0 to 1. */
export function alphaOf(color: string): number {
  const css = color.trim().toLowerCase();
  if (css === "transparent" || css === "") return 0;
  const slash = css.match(/\/\s*(-?\d*\.?\d+)(%?)\s*\)$/);
  if (slash) return Number(slash[1]) / (slash[2] ? 100 : 1);
  const legacy = css.match(/^(?:rgba|hsla)\(([^)]*)\)$/);
  if (legacy) {
    const parts = legacy[1]!.split(",");
    if (parts.length === 4) return parseFloat(parts[3]!) / (parts[3]!.trim().endsWith("%") ? 100 : 1);
  }
  if (/^#[0-9a-f]{8}$/.test(css)) return parseInt(css.slice(7), 16) / 255;
  if (/^#[0-9a-f]{4}$/.test(css)) return parseInt(css.slice(4).repeat(2), 16) / 255;
  return 1;
}

/** A comma list split at its top level, outside parentheses. */
function splitTop(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < list.length; index++) {
    const char = list[index];
    if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (char === "," && depth === 0) {
      parts.push(list.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts.filter(Boolean);
}

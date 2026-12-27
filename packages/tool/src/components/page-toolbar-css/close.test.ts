// Closing the toolbar (the drawer's ×, the shortcut) takes away every
// preview no note owns, as Cancel and Esc do: the value picked in the drawer,
// the option the pointer is over, the element's mark and the CSS fetched for
// it. A note's preview stays: it's the note's until the agent applies it.
//
// The toolbar renders in jsdom, with what jsdom lacks stood in for: picking
// hits the element under test, and the dev server compiles every token.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadAnnotations } from "../../utils/storage";
import { PageFeedbackToolbarCSS } from ".";

/** The page's CSS: the words at rest, and no prefixed token. */
const PAGE = `@layer base { [data-surface~="flat"] { --_surface-position: 1; } [data-surface~="raised"] { --_surface-position: 1; } }`;
/** The value in source: its prefixed token has no CSS on the page, so a preview fetches it. */
const SOURCE = "flat xl:sunken";
/** The same with a state, which the picker lists: hovering it shows the element in it. */
const HOVERED = "flat xl:sunken hover:up";

let root: Root;
let target: HTMLElement;

/** Lets the toolbar render, its effects run and the dev server answer. */
const settle = (ms = 50) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

const shadow = () => document.querySelector("surfacent-toolbar")!.shadowRoot!;

/** A button of the toolbar, by its label or its text. */
function button(name: string, within: ParentNode = shadow()): HTMLButtonElement {
  const found = [...within.querySelectorAll("button")].find((entry) => (entry.getAttribute("aria-label") ?? entry.textContent?.trim()) === name);
  if (!found) throw new Error(`No "${name}" button in the toolbar`);
  return found;
}

async function press(name: string, within?: ParentNode) {
  const found = button(name, within);
  await act(async () => found.click());
  await settle();
}

/** The pointer over a control of the picker, which previews it. */
async function hover(name: string, within?: ParentNode) {
  const found = button(name, within);
  await act(async () => {
    found.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  });
  await settle();
}

/** The toolbar's shortcut, which opens and closes it. */
async function shortcut() {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "F", ctrlKey: true, shiftKey: true, bubbles: true }));
  });
  await settle();
}

/** Picks the element under test, as a click on the page does. */
async function pick() {
  await act(async () => {
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
  });
  await settle();
}

/** Each style rule as text, those in blocks too. */
const cssOf = (rules: Iterable<CSSRule> = []): string =>
  Array.from(rules, (rule) => ("selectorText" in rule ? rule.cssText : cssOf((rule as CSSGroupingRule).cssRules))).join("\n").trim();

/** What the page shows of the element: its value, the preview's mark and the token it shows as if its prefix applied, and the CSS the toolbar added. */
const shown = () => ({
  value: target.getAttribute("data-surface"),
  mark: target.getAttribute("data-design-preview"),
  tried: target.getAttribute("data-design-try"),
  css: cssOf(document.head.querySelector<HTMLStyleElement>("style[data-surfacent-css]")?.sheet?.cssRules) !== "",
});

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // What jsdom doesn't have.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }));
  Element.prototype.getAnimations = () => [];
  // The dev server compiles every token it's asked for.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const tokens = new URL(url, "http://localhost").searchParams.getAll("token");
      const css = `@layer base { ${tokens.map((token) => `[data-surface~="${token}"] { --_surface-dz-rest: -1; }`).join(" ")} }`;
      return new Response(JSON.stringify({ css, problems: [] }), { headers: { "Content-Type": "application/json" } });
    }),
  );
  localStorage.clear();
  const style = document.createElement("style");
  style.textContent = PAGE;
  document.head.append(style);
  document.body.innerHTML = `<main><div id="target" data-surface="${SOURCE}" class="p-4">Panel</div></main><div id="app"></div>`;
  target = document.getElementById("target")!;
  document.elementFromPoint = () => target;
  root = createRoot(document.getElementById("app")!);
  await act(async () => root.render(createElement(PageFeedbackToolbarCSS)));
  await settle();
  await shortcut();
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("closing the toolbar while a value picked in the drawer previews", () => {
  it("with the drawer's ×: the element is as the source has it, without the mark or the CSS fetched for the preview", async () => {
    await pick();
    await press("Raised");
    expect(shown()).toEqual({ value: "raised xl:sunken", mark: "surface", tried: null, css: true });
    await press("Close surfacent");
    expect(shown()).toEqual({ value: SOURCE, mark: null, tried: null, css: false });
    // No note was saved, and none comes back when the toolbar opens again.
    expect(loadAnnotations("/")).toEqual([]);
    await shortcut();
    expect(shown()).toEqual({ value: SOURCE, mark: null, tried: null, css: false });
  });

  it("with the shortcut, the pointer over a state: that state's preview goes too", async () => {
    target.setAttribute("data-surface", HOVERED);
    await pick();
    await press("Raised");
    await press("States");
    await hover("Hover: Up");
    expect(shown()).toEqual({ value: "raised xl:sunken hover:up", mark: "surface", tried: "surface:hover:up", css: true });
    await shortcut();
    expect(shown()).toEqual({ value: HOVERED, mark: null, tried: null, css: false });
  });
});

describe("closing the toolbar with a note's preview", () => {
  it("keeps the note's value, and takes away the state the pointer is over in the drawer", async () => {
    target.setAttribute("data-surface", HOVERED);
    await pick();
    await press("Raised");
    await press("Apply");
    await settle(400);
    expect(loadAnnotations("/")).toEqual([expect.objectContaining({ aspects: { surface: "raised xl:sunken hover:up" } })]);
    await press("Close surfacent");
    expect(shown(), "the note's preview, closed").toEqual({ value: "raised xl:sunken hover:up", mark: "surface", tried: null, css: true });
    // The note, open again: a state the pointer is over isn't the note's.
    await shortcut();
    await pick();
    await press("States");
    await hover("Hover: Up");
    expect(shown()).toEqual({ value: "raised xl:sunken hover:up", mark: "surface", tried: "surface:hover:up", css: true });
    await shortcut();
    expect(shown(), "the note's preview, closed again").toEqual({ value: "raised xl:sunken hover:up", mark: "surface", tried: null, css: true });
  });

  it("Esc on the open note does the same: the state the pointer is over goes, the note's value stays", async () => {
    target.setAttribute("data-surface", HOVERED);
    await pick();
    await press("Raised");
    await press("Apply");
    await settle(400);
    await pick();
    await press("States");
    await hover("Hover: Up");
    expect(shown().tried).toBe("surface:hover:up");
    await act(async () => {
      button("Hover: Up").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, composed: true }));
    });
    await settle(400);
    expect(button("Pick an element"), "the note closed: the element tab waits for a pick").toBeTruthy();
    expect(shown()).toEqual({ value: "raised xl:sunken hover:up", mark: "surface", tried: null, css: true });
  });
});

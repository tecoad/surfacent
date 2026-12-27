import { cssContext, getAspect, parseAttribute } from "surfacent-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { previewChanges, previewTry, revertPreview, settlePreview, situationCss } from "./preview";

/** An element as React renders it: React keeps its props on the node. */
function reactElement(props: Record<string, unknown>) {
  const element = document.createElement("div");
  for (const [name, value] of Object.entries(props)) if (typeof value === "string") element.setAttribute(name, value);
  Object.assign(element, { "__reactProps$test": props });
  document.body.append(element);
  return element;
}

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

/** The page's CSS: the words at rest, and the one prefixed token the code has. */
function pageCss() {
  const style = document.createElement("style");
  style.textContent = `@layer base {
  [data-surface~="flat"] { --_surface-position: 1; }
  [data-surface~="raised"] { --_surface-position: 1; }
  @media (width >= 48rem) { [data-surface~="md:sunken"] { --_surface-position: 1; } }
}`;
  document.head.append(style);
}

/** Each style rule as text, those in blocks too. */
const cssOf = (rules: Iterable<CSSRule> = []): string =>
  Array.from(rules, (rule) => ("selectorText" in rule ? rule.cssText : cssOf((rule as CSSGroupingRule).cssRules))).join("\n").trim();

/** The rules the toolbar added to the page, as text, without the blocks it leaves empty: null for none. */
const own = () => cssOf(document.head.querySelector<HTMLStyleElement>("style[data-surfacent-css]")?.sheet?.cssRules) || null;

describe("undoing a preview", () => {
  it("goes back to the value before the preview on elements React doesn't render", () => {
    const element = document.createElement("div");
    element.setAttribute("data-surface", "flat md:sunken");
    previewChanges(element, { surface: "raised md:sunken" });
    expect(element.getAttribute("data-surface")).toBe("raised md:sunken");
    revertPreview(element);
    expect(element.getAttribute("data-surface")).toBe("flat md:sunken");
  });

  it("keeps what the code renders now, when the agent already applied the change", () => {
    const element = reactElement({});
    previewChanges(element, { surface: "raised" });
    // The agent edits the source; React's props for the element now carry the attribute.
    Object.assign(element, { "__reactProps$test": { "data-surface": "raised" } });
    revertPreview(element);
    expect(element.getAttribute("data-surface")).toBe("raised");
  });

  it("removes the attribute when the code doesn't render it", () => {
    const element = reactElement({ className: "card" });
    previewChanges(element, { surface: "raised" });
    revertPreview(element);
    expect(element.hasAttribute("data-surface")).toBe(false);
  });

  it("marks the element with each aspect it previews, until it's undone", () => {
    const element = reactElement({ "data-surface": "flat", "data-color": "red" });
    previewChanges(element, { surface: "raised", color: "blue" });
    expect(element.getAttribute("data-design-preview")).toBe("surface color");
    previewChanges(element, { color: "blue" });
    expect(element.getAttribute("data-design-preview")).toBe("color");
    revertPreview(element);
    expect(element.hasAttribute("data-design-preview")).toBe(false);
  });

  it("takes away the CSS fetched for the preview, so the page shows what the build gives", async () => {
    pageCss();
    const css = '@layer base { [data-surface~="lg:raised"] { --_surface-dz-rest: 1; } }';
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ css, problems: [] }), { headers: { "Content-Type": "application/json" } })));
    const element = reactElement({ "data-surface": "flat" });
    previewChanges(element, { surface: "flat lg:raised" });
    await vi.waitFor(() => expect(own() ?? "").toContain('[data-surface~="lg:raised"]:where([data-design-preview~="surface"][data-surface="flat lg:raised"])'));
    revertPreview(element);
    expect(element.getAttribute("data-surface")).toBe("flat");
    expect(own()).toBeNull();
  });

  it("settling keeps the previewed value and stops showing a hovered token", () => {
    const element = reactElement({});
    previewChanges(element, { surface: "raised hover:up" });
    previewTry(element, "surface", ["hover:up"]);
    settlePreview(element);
    expect(element.getAttribute("data-surface")).toBe("raised hover:up");
    expect(element.hasAttribute("data-design-try")).toBe(false);
    expect(element.hasAttribute("data-design-preview")).toBe(false);
    expect(own()).toBeNull();
  });
});

describe("showing a token as if its prefix applied", () => {
  const surface = getAspect("surface")!;
  const color = getAspect("color")!;

  it("gives the element marked with it its word's rules, as a movement still skips what's disabled", () => {
    const css = situationCss(surface, "hover:up")!;
    expect(css).toMatch(/^@layer base \{ /);
    expect(css).toContain(
      `[data-surface][data-design-try~="surface:hover:up"]:where(${surface.moves!.when}) { --_surface-dz-move: calc(0.6 * var(--config-paint));`,
    );
  });

  it("gives a word its rules from the registry", () => {
    const tinted = parseAttribute(color, "red-tint").tokens[0]!.value;
    const declarations = Object.entries(color.rules(tinted, cssContext(color))).filter(([, value]) => typeof value === "string");
    const css = situationCss(color, "aria-checked:red-tint")!;
    for (const [property, value] of declarations) expect(css).toContain(`${property}: ${value};`);
    expect(css).toContain('[data-color][data-design-try~="color:aria-checked:red-tint"] {');
  });

  it("puts rules on the same element beside it, and at-rules around it, as an aspect's words may nest them", () => {
    const nesting = { ...color, rules: () => ({ "--tone": "1", "&[data-surface]": { "--paint": "2" }, "@media (hover: hover)": { "--hover": "3" } }) };
    const css = situationCss(nesting, "aria-checked:red-tint")!;
    const element = '[data-color][data-design-try~="color:aria-checked:red-tint"]';
    expect(css).toContain(`${element} { --tone: 1; }`);
    expect(css).toContain(`${element}[data-surface] { --paint: 2; }`);
    expect(css).toContain(`@media (hover: hover) { ${element} { --hover: 3; } }`);
  });

  it("is nothing for what isn't one token of the aspect", () => {
    expect(situationCss(surface, "hover:rasied")).toBeNull();
    expect(situationCss(surface, "hover:up active:down")).toBeNull();
  });

  it("marks the element, adds the CSS once, and stops", () => {
    const element = reactElement({ "data-surface": "raised active:down" });
    previewTry(element, "surface", ["active:down"]);
    previewTry(element, "surface", ["active:down"]);
    expect(element.getAttribute("data-design-try")).toBe("surface:active:down");
    expect(document.head.querySelectorAll("style[data-surfacent-css]")).toHaveLength(1);
    expect(own()!.match(/data-design-try~="surface:active:down"/g)).toHaveLength(1);
    previewTry(element);
    expect(element.hasAttribute("data-design-try")).toBe(false);
    expect(own()).toBeNull();
  });

  it("shows a state across aspects: each aspect's tokens replace only its own", () => {
    const element = reactElement({ "data-surface": "sunken focus:up", "data-color": "aria-invalid:red focus:accent" });
    previewTry(element, "color", ["focus:accent"]);
    previewTry(element, "surface", ["focus:up"]);
    expect(element.getAttribute("data-design-try")).toBe("color:focus:accent surface:focus:up");
    previewTry(element, "color", ["aria-invalid:red"]);
    expect(element.getAttribute("data-design-try")).toBe("surface:focus:up color:aria-invalid:red");
    previewTry(element, "surface", []);
    expect(element.getAttribute("data-design-try")).toBe("color:aria-invalid:red");
    previewTry(element);
    expect(element.hasAttribute("data-design-try")).toBe(false);
  });
});

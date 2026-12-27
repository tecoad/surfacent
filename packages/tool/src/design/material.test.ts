import { afterEach, describe, expect, it, vi } from "vitest";
import { alphaOf, paintOf, readMaterial } from "./material";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("alphaOf", () => {
  it("reads every way a computed color writes its alpha", () => {
    expect(alphaOf("transparent")).toBe(0);
    expect(alphaOf("rgb(20, 20, 20)")).toBe(1);
    expect(alphaOf("rgba(0, 0, 0, 0.25)")).toBe(0.25);
    expect(alphaOf("oklch(0 0 0 / 0.2)")).toBe(0.2);
    expect(alphaOf("oklch(0.3 0 0 / 40%)")).toBe(0.4);
    expect(alphaOf("color(srgb 0 0 0 / 0)")).toBe(0);
    expect(alphaOf("oklch(0.42 0.1 250)")).toBe(1);
    expect(alphaOf("#00000080")).toBeCloseTo(0.5, 2);
  });
});

describe("paintOf", () => {
  // A surface's layers, as the browser computes them: light, line, contact, one cast layer for its five, shade, lip.
  const layers = (lit: number, line: number, dent: number) =>
    [
      `oklch(1 0 0 / ${line / 2}) 0px 1px 0px 0px inset`,
      `oklch(1 0 0 / ${line}) 0px 0px 0px 1px inset`,
      `oklch(0 0 0 / ${lit}) 0px 1px 2px -1px`,
      `oklch(0 0 0 / ${lit}) 0px 4px 8px -2px`,
      `oklch(0 0 0 / ${dent}) 0px 1px 2px 0px inset`,
      "oklch(1 0 0 / 0) 0px -1px 0px 0px inset",
    ].join(", ");

  it("lifts what casts a shadow outside its box, and keeps what it draws inside", () => {
    const raised = paintOf("oklch(0.3 0 0)", layers(0.3, 0.1, 0));
    expect(raised.lifted).toBe(true);
    expect(raised.fill).toBe("oklch(0.3 0 0)");
    expect(raised.shadow.match(/\binset\b/g)).toHaveLength(4);
    expect(raised.shadow).not.toContain("4px 8px");
  });

  it("leaves flat and sunken on the plane", () => {
    expect(paintOf("oklch(0.25 0 0)", layers(0, 0.1, 0)).lifted).toBe(false);
    expect(paintOf("oklch(0.2 0 0)", layers(0, 0, 0.5)).lifted).toBe(false);
  });

  it("paints nothing without a fill or a shadow", () => {
    expect(paintOf("rgba(0, 0, 0, 0)", "none")).toEqual({ fill: null, shadow: "none", lifted: false });
  });
});

describe("readMaterial", () => {
  function page() {
    document.body.innerHTML = `<section style="background: rgb(30, 30, 30)"><div id="card" data-checked="" data-color="accent data-checked:red" data-design-try="surface raised" onclick="x()" data-surface="raised hover:up"></div><p>After</p></section>`;
    return document.getElementById("card")!;
  }

  it("reads a stand-in for each candidate beside the element, with its attributes at rest and the candidate, then removes it", () => {
    const element = page();
    const seen: { parent: Element | null; attributes: Record<string, string> }[] = [];
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((node: Element) => {
      if (node !== element && node.parentElement === element.parentElement && node.localName === "div") {
        seen.push({ parent: node.parentElement, attributes: Object.fromEntries(Array.from(node.attributes, (a) => [a.name, a.value])) });
      }
      return computed(node);
    });
    const material = readMaterial(element, "data-surface", [
      { key: "not set", value: "hover:up" },
      { key: "flat", value: "flat hover:up" },
      { key: "gone", value: null },
    ]);
    expect(material).not.toBeNull();
    expect(Object.keys(material!.paints)).toEqual(["not set", "flat", "gone"]);
    expect(material!.plane).toBe("rgb(30, 30, 30)");
    // Prefixed tokens go, so the element's state (checked here) doesn't paint over the candidate.
    expect(seen.map((entry) => entry.attributes["data-surface"])).toEqual([undefined, "flat", undefined]);
    for (const { attributes } of seen) {
      expect(attributes["data-color"]).toBe("accent");
      expect(attributes["data-checked"]).toBe("");
      expect(attributes.id).toBeUndefined();
      expect(attributes.onclick).toBeUndefined();
      expect(attributes["data-design-try"]).toBeUndefined();
      expect(attributes.style).toContain("visibility: hidden");
    }
    expect(Array.from(element.parentElement!.children, (child) => child.localName)).toEqual(["div", "p"]);
  });

  it("shows a tried token on its stand-in as if its prefix applied, a ghost's too, and takes its CSS away after", () => {
    const element = page();
    const seen: Record<string, string | null>[] = [];
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((node: Element) => {
      if (node !== element && node.parentElement === element.parentElement && node.localName === "div") {
        seen.push({ surface: node.getAttribute("data-surface"), tried: node.getAttribute("data-design-try") });
      }
      return computed(node);
    });
    readMaterial(element, "data-surface", [
      { key: "rest", value: "raised" },
      { key: "+40", value: "raised", tried: "hover:up/40" },
      { key: "ghost", value: null, tried: "hover:down" },
    ]);
    expect(seen).toEqual([
      { surface: "raised", tried: null },
      { surface: "raised", tried: "surface:hover:up/40" },
      { surface: "", tried: "surface:hover:down" },
    ]);
    // Its rules are gone; the layer they were in stays, empty.
    const { sheet } = document.head.querySelector<HTMLStyleElement>("style[data-surfacent-css]")!;
    expect(Array.from(sheet!.cssRules, (rule) => (rule as CSSLayerBlockRule).cssRules.length)).toEqual([0]);
  });

  it("reads a sheet of glass on the layer it paints itself on, over what it lets through", () => {
    document.body.innerHTML = `<section style="background: rgb(30, 30, 30)"><div data-surface="flat" data-material="glass" data-surfacent-drawn=""><p id="card" data-surface="raised" data-material="glass"></p></div></section>`;
    const sheet = { content: '""', backgroundColor: "rgba(250, 250, 250, 0.6)", boxShadow: "oklch(1 0 0 / 0.5) 0px 1px 0px 0px inset" };
    const computed = window.getComputedStyle.bind(window);
    const drawn: boolean[] = [];
    vi.spyOn(window, "getComputedStyle").mockImplementation((node, pseudo) => {
      if (!pseudo) return computed(node);
      drawn.push(node.hasAttribute("data-surfacent-drawn"));
      return sheet as CSSStyleDeclaration;
    });
    const material = readMaterial(document.getElementById("card"), "data-surface", [
      { key: "raised", value: "raised" },
      { key: "none", value: null },
    ])!;
    const over = (under: string) => `color-mix(in srgb, oklch(from rgba(250, 250, 250, 0.6) l c h) 60.0%, ${under})`;
    expect(material.plane).toBe(over("rgb(30, 30, 30)"));
    expect(material.paints.raised).toEqual({ fill: over(material.plane), shadow: sheet.boxShadow, lifted: false });
    // The sheet around it as it is; the stand-ins without the mark of a sheet something else draws.
    expect(drawn).toEqual([true, false, false]);
  });

  it("reads nothing where no stand-in can sit beside the element", () => {
    expect(readMaterial(null, "data-surface", [{ key: "flat", value: "flat" }])).toBeNull();
    expect(readMaterial(document.body, "data-surface", [{ key: "flat", value: "flat" }])).toBeNull();
    expect(readMaterial(document.createElement("div"), "data-surface", [{ key: "flat", value: "flat" }])).toBeNull();
  });
});

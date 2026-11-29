// API-DRAFT.md, "Casos que precisam funcionar" › "Relativo ao contexto": a
// value is measured from the nearest ancestor with the same attribute.

import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { inspectElement } from "../../src/index.ts";
import {
  castOffset,
  chroma,
  color,
  configure,
  contrast,
  css,
  dim,
  expectColoredInk,
  ground,
  hover,
  hue,
  hueDistance,
  levels,
  mount,
  NARROW,
  number,
  sameColor,
  tone,
  visibleShadows,
  WIDE,
} from "./helpers.ts";
import "./fixtures/main.css";

/** `depth` raised surfaces, each inside the one before, each with muted and faint text of its own. */
function nested(depth: number): string {
  let html = "";
  for (let level = depth; level >= 1; level--) {
    const texts = `<span id="muted-${level}" data-text="muted">muted</span> <span id="faint-${level}" data-text="faint">faint</span>`;
    html = `<div id="level-${level}" data-surface="raised" class="p-1">Level ${level} ${texts}${html}</div>`;
  }
  return html;
}

/** How legible text is on a fill: the full ink, muted and faint, as contrast ratios. */
function legibility(full: Element, muted: Element, faint: Element, surface: Element) {
  const fill = color(surface, "background-color");
  return { full: contrast(color(full), fill), muted: contrast(color(muted), fill), faint: contrast(color(faint), fill) };
}

/**
 * D7: body text at least 4.5:1 on the fill it's on, muted 3:1 and faint 2:1,
 * and each still softer than the one before it.
 */
function expectLegible(ratios: { full: number; muted: number; faint: number }, at: string): void {
  expect.soft(ratios.full, `${at}: text`).toBeGreaterThanOrEqual(4.5);
  expect.soft(ratios.muted, `${at}: muted text`).toBeGreaterThanOrEqual(3);
  expect.soft(ratios.faint, `${at}: faint text`).toBeGreaterThanOrEqual(2);
  expect.soft(ratios.muted, `${at}: muted, softer than the text (${ratios.full.toFixed(2)})`).toBeLessThan(ratios.full * 0.9);
  expect.soft(ratios.faint, `${at}: faint, softer than muted (${ratios.muted.toFixed(2)})`).toBeLessThan(ratios.muted);
}

describe("Relativo ao contexto", () => {
  test("raised inside raised: one step above its parent", () => {
    dim(50);
    const $ = mount(`<div id="outer" data-surface="raised" class="p-4"><div id="inner" data-surface="raised" class="p-4">Inner</div></div>`);
    expect.soft(levels(ground(), tone($("outer"))), "the outer, from the page").toBeCloseTo(1, 3);
    expect(levels(tone($("outer")), tone($("inner"))), "the inner, from the outer").toBeCloseTo(1, 3);
  });

  test("raised inside raised at the light default: both white, the inner one a level higher, with a longer shadow", () => {
    dim(100);
    const $ = mount(`<div id="outer" data-surface="raised" class="p-4"><div id="inner" data-surface="raised" class="p-4">Inner</div></div>`);
    expect.soft(tone($("outer")), "the outer: white").toBe(1);
    expect.soft(tone($("inner")), "the inner: white").toBe(1);
    expect.soft(number($("inner"), "--_surface-z") - number($("outer"), "--_surface-z"), "a level higher").toBeCloseTo(1, 3);
    expect(castOffset($("inner")), "its shadow reaches further").toBeGreaterThan(castOffset($("outer")));
  });

  // The toolbar's check reads the tone at rest, whatever a move does to it now.
  test("raised flush in a sunken track: back on the tone around the track, which the toolbar's check says, moving or not", async () => {
    dim(50);
    const $ = mount(`<div data-surface="sunken" class="p-0"><div id="thumb" data-surface="raised hover:up" class="h-4">Thumb</div></div>`);
    const note = () => inspectElement($("thumb"), ["surface"]).join("\n");
    expect.soft(note(), "at rest").toMatch(/raised-2/);
    await hover($("thumb"));
    expect(note(), "hovered").toMatch(/raised-2/);
  });

  test("sunken inside raised: one step below its parent", () => {
    dim(50);
    const $ = mount(`<div id="outer" data-surface="raised" class="p-4"><div id="inner" data-surface="sunken" class="p-4">Inner</div></div>`);
    expect(levels(tone($("outer")), tone($("inner")))).toBeCloseTo(-1, 3);
  });

  test("flat inside raised: its parent's tone, with the line", () => {
    dim(50);
    const $ = mount(`<div id="outer" data-surface="raised" class="p-4"><div id="inner" data-surface="flat" class="p-4">Inner</div></div>`);
    expect.soft(levels(tone($("outer")), tone($("inner"))), "the parent's tone").toBeCloseTo(0, 3);
    expect.soft(sameColor(color($("inner"), "background-color"), color($("outer"), "background-color")), "the parent's fill").toBe(true);
    expect(visibleShadows($("inner")), "its line").toHaveLength(1);
  });

  test("ground at any depth: the page's tone", () => {
    dim(50);
    const $ = mount(`
      <div data-surface="raised" class="p-2"><div data-surface="sunken" class="p-2"><div data-surface="raised-2" class="p-2">
        <section id="ground" data-surface="ground" class="p-4">Back on the page</section>
      </div></div></div>`);
    expect.soft(levels(ground(), tone($("ground"))), "its tone").toBeCloseTo(0, 3);
    expect(sameColor(color($("ground"), "background-color"), color(document.body, "background-color")), "the page's fill").toBe(true);
  });

  test("ground inside a colored surface: the page's tone too, unless it has data-color itself", () => {
    for (const dimmer of [0, 50, 100]) {
      dim(dimmer);
      const $ = mount(`
        <div data-surface="raised" data-color="accent" class="p-2"><section id="in-accent" data-surface="ground" class="p-4">Page</section></div>
        <div data-surface="raised" data-color="red-tint" class="p-2"><div data-surface="sunken" class="p-2"><section id="in-tint" data-surface="ground" class="p-4">Page</section></div></div>
        <div data-surface="raised" class="p-2"><section id="colored" data-surface="ground" data-color="accent" class="p-4">Accent on the page plane</section></div>`);
      const page = color(document.body, "background-color");
      for (const id of ["in-accent", "in-tint"]) {
        expect.soft(sameColor(color($(id), "background-color"), page), `dimmer ${dimmer}, ${id}: ${css($(id), "background-color")} vs the page's ${css(document.body, "background-color")}`).toBe(true);
      }
      expect.soft(chroma(color($("colored"), "background-color")), `dimmer ${dimmer}: ground with data-color keeps its color`).toBeGreaterThan(0.08);
    }
  });

  test('parent sunken md:raised, child raised: one step above its parent at each breakpoint', async () => {
    dim(50);
    const $ = mount(`<div id="parent" data-surface="sunken md:raised" class="p-4"><div id="child" data-surface="raised" class="p-4">Child</div></div>`);
    for (const [width, parent] of [
      [NARROW, -1],
      [WIDE, 1],
    ]) {
      await page.viewport(width, 600);
      expect.soft(levels(ground(), tone($("parent"))), `${width}px: the parent`).toBeCloseTo(parent, 3);
      expect.soft(levels(tone($("parent")), tone($("child"))), `${width}px: the child, from the parent`).toBeCloseTo(1, 3);
    }
    // At the light default, raised on raised is white on white: the level shows in the shadow.
    dim(100);
    expect.soft(number($("child"), "--_surface-z") - number($("parent"), "--_surface-z"), "dimmer 100: the child, a level higher").toBeCloseTo(1, 3);
    expect.soft(castOffset($("child")), "dimmer 100: its shadow reaches further").toBeGreaterThan(castOffset($("parent")));
    await page.viewport(NARROW, 600);
    expect(levels(tone($("parent")), tone($("child"))), `dimmer 100, ${NARROW}px: the child, from the sunken parent`).toBeCloseTo(1, 3);
  });

  test("ten levels of raised: the tone stops at the limit, and the text stays legible", () => {
    // Dimmers where the levels cross from light ink to dark ink, and both ends.
    for (const dimmer of [0, 25, 50, 55, 100]) {
      dim(dimmer);
      const $ = mount(nested(10));
      const page = contrast(color(document.body), color(document.body, "background-color"));
      expect.soft(page, `dimmer ${dimmer}: the page's text (${css(document.body, "color")} on ${css(document.body, "background-color")})`).toBeGreaterThanOrEqual(4.5);
      let previous = ground();
      for (let level = 1; level <= 10; level++) {
        const element = $(`level-${level}`);
        const now = tone(element);
        expect.soft(now, `dimmer ${dimmer}, level ${level}: never below the one under it`).toBeGreaterThanOrEqual(previous - 1e-6);
        expect.soft(now, `dimmer ${dimmer}, level ${level}: never past white`).toBeLessThanOrEqual(1);
        const at = `dimmer ${dimmer}, level ${level} (${css(element, "color")} on ${css(element, "background-color")})`;
        expectLegible(legibility(element, $(`muted-${level}`), $(`faint-${level}`), element), at);
        previous = now;
      }
      if (dimmer === 100) expect.soft(previous, "at the lightest ground, the tone stops at white").toBe(1);
    }
  });

  // D7, on a color's fill: the brand tone is the app's, and the ink follows it.
  test("text on a raised accent surface, whatever the brand tone: legible, muted and faint softer", () => {
    dim(50);
    for (const brand of [0.45, 0.5, 0.55, 0.58, 0.6, 0.62]) {
      configure("--config-color-tone", String(brand));
      const $ = mount(`
        <button id="button" data-surface="raised" data-color="accent" class="p-4">
          Publish <span id="muted" data-text="muted">Draft</span> <span id="faint" data-text="faint">Saved</span>
        </button>`);
      const at = `tone ${brand} (${css($("button"), "color")} on ${css($("button"), "background-color")})`;
      expectLegible(legibility($("button"), $("muted"), $("faint"), $("button")), at);
    }
  });

  test("tight inside tight: the same as tighter on the page", () => {
    const $ = mount(`
      <div data-density="tight"><div data-density="tight"><div id="nested" class="p-4">Nested</div></div></div>
      <div data-density="tighter"><div id="direct" class="p-4">Direct</div></div>`);
    expect.soft(css($("nested"), "padding-top")).toBe(css($("direct"), "padding-top"));
    // 16px × 0.8 × 0.8.
    expect(number($("nested"), "padding-top")).toBeCloseTo(10.24, 2);
  });

  // N3: <body> has the body role, so plain text is data-text="body" wherever it
  // is, in a density region too: the same size, rounded to whole pixels like a
  // role, and the same line height.
  test("plain text in a density region: the body role there", () => {
    const regions = ["tighter", "tight", "loose", "looser"];
    const $ = mount(
      regions
        .map(
          (value) => `
            <div data-density="${value}">
              <p id="plain-${value}">Plain</p><p id="body-${value}" data-text="body">Body</p>
              <div data-density="tight"><p id="plain-${value}-tight">Plain</p><p id="body-${value}-tight" data-text="body">Body</p></div>
            </div>`,
        )
        .join("") +
        `<p data-text="caption"><span data-density="tight"><span id="plain-caption">Plain</span> <span id="caption" data-text="caption">Caption</span></span></p>`,
    );
    const text = (element: Element) => ["font-size", "line-height", "letter-spacing"].map((property) => css(element, property));
    for (const value of regions) {
      expect.soft(text($(`plain-${value}`)), value).toEqual(text($(`body-${value}`)));
      expect.soft(text($(`plain-${value}-tight`)), `tight in ${value}`).toEqual(text($(`body-${value}-tight`)));
    }
    // 14px × √0.8 is 12.52px, a role there 13px.
    expect.soft(text($("plain-tight")), "tight").toEqual(["13px", "18.5718px", "normal"]);
    expect(text($("plain-caption")), "a region inside a caption: the caption there").toEqual(text($("caption")));
  });

  test("<body> as a density region: its text is the body role at its own density", () => {
    document.body.setAttribute("data-density", "tight");
    try {
      const $ = mount(`<p id="plain">Plain</p><p id="body" data-text="body">Body</p>`);
      expect.soft(css($("plain"), "font-size"), "plain text").toBe(css($("body"), "font-size"));
      expect(css(document.body, "font-size"), "<body>").toBe("13px");
    } finally {
      document.body.removeAttribute("data-density");
    }
  });

  // N10: nesting stays relative 4 deep, and the text a region inherits stops
  // where its spacing and its roles stop: a region inside four others steps
  // from the third, as the fourth does.
  test("plain text in regions nested past four: the body role at each depth, then it stops with the spacing", () => {
    for (const step of ["0.1", "0.25"]) {
      configure("--config-density-step", step);
      let html = "";
      for (let depth = 7; depth >= 1; depth--) {
        html = `<div id="region-${depth}" data-density="tight" class="p-10"><span id="plain-${depth}">Plain</span> <span id="body-${depth}" data-text="body">Body</span>${html}</div>`;
      }
      const $ = mount(`${html}<div class="text-3xl">${html.replaceAll('id="', 'id="classed-')}</div>`);
      for (let depth = 1; depth <= 7; depth++) {
        expect.soft(css($(`plain-${depth}`), "font-size"), `step ${step}, depth ${depth}: the body role there`).toBe(css($(`body-${depth}`), "font-size"));
      }
      for (let depth = 5; depth <= 7; depth++) {
        const at = `step ${step}, depth ${depth}`;
        expect.soft(css($(`region-${depth}`), "padding-top"), `${at}: the spacing stopped`).toBe(css($("region-4"), "padding-top"));
        expect.soft(css($(`plain-${depth}`), "font-size"), `${at}: the plain text stopped`).toBe(css($("plain-4"), "font-size"));
        expect.soft(css($(`classed-plain-${depth}`), "font-size"), `${at}: text-3xl around them stopped too`).toBe(css($("classed-plain-4"), "font-size"));
      }
    }
  });

  test('data-density="tight" with p-4 on the same element: the padding is already the dense one', () => {
    const $ = mount(`<div id="region" data-density="tight" class="p-4">Toolbar</div>`);
    expect(number($("region"), "padding-top")).toBeCloseTo(12.8, 2);
  });

  test("p-[13px] inside tight: 13px, an arbitrary value doesn't scale", () => {
    const $ = mount(`<div data-density="tight"><div id="fixed" class="p-[13px]">Fixed</div></div>`);
    expect(css($("fixed"), "padding-top")).toBe("13px");
  });

  test("muted inside muted: the same muted ink, never fainter", () => {
    const $ = mount(`<div id="outer" data-text="muted">Outer <span id="inner" data-text="muted">inner</span></div>`);
    expect.soft(color($("outer")).alpha, "muted").toBeCloseTo(0.7, 2);
    expect(css($("inner"), "color")).toBe(css($("outer"), "color"));
  });

  // On a raised accent surface (fill oklab(0.595 -0.025 -0.181)) the full ink
  // takes the side that stays legible on it, and muted's 70% alone could fall
  // under its floor: the ink takes more of the full ink to keep it.
  test("muted text on an accent surface: legible, its ink starts from the surface it's on", () => {
    const $ = mount(`<button id="button" data-surface="raised" data-color="accent" class="p-4"><span id="hint" data-text="muted">Publish</span></button>`);
    const hint = color($("hint"));
    const fill = color($("button"), "background-color");
    expect.soft(hint.l, `the button's ink (${css($("button"), "color")}), muted`).toBeCloseTo(color($("button")).l, 2);
    const full = contrast(color($("button")), fill).toFixed(2);
    // 3:1, WCAG's floor for large text, as the least "legible" can mean.
    expect(contrast(hint, fill), `${css($("hint"), "color")} on ${css($("button"), "background-color")} (the full ink: ${full}:1)`).toBeGreaterThanOrEqual(3);
  });

  // Beyond the row: both inks keep their floor (3:1 and 2:1), measured against
  // what's behind the text, which for a ghost at rest is its parent's fill.
  test("muted and faint on an accent fill, and in a ghost at rest on one: legible, and still muted and faint", () => {
    const $ = mount(`
      <div id="accent" data-surface="raised" data-color="accent" class="p-4">
        <span id="full">Publish</span><span id="muted" data-text="muted">Draft</span><span id="faint" data-text="faint">Saved</span>
        <div data-surface="hover:up" data-color="neutral">
          <span id="ghost-muted" data-text="muted">Cancel</span><span id="ghost-faint" data-text="faint">Esc</span>
        </div>
      </div>`);
    const fill = color($("accent"), "background-color");
    const ratio = (id: string) => contrast(color($(id)), fill);
    for (const id of ["muted", "ghost-muted"]) expect.soft(ratio(id), `${id}: ${css($(id), "color")}`).toBeGreaterThanOrEqual(3);
    for (const id of ["faint", "ghost-faint"]) expect.soft(ratio(id), `${id}: ${css($(id), "color")}`).toBeGreaterThanOrEqual(2);
    for (const prefix of ["", "ghost-"]) {
      expect.soft(ratio(`${prefix}faint`), `${prefix}faint stays below ${prefix}muted`).toBeLessThan(ratio(`${prefix}muted`));
      expect(ratio(`${prefix}muted`), `${prefix}muted stays below the full ink`).toBeLessThan(ratio("full"));
    }
  });

  // The floors hold on every hue's fill, as the screen shows it: a fill outside
  // sRGB is clipped, and the contrast is the clipped fill's.
  test("muted and faint on every hue's solid fill, raised and flat, at any dimmer: muted 3:1, faint 2:1", () => {
    const hues = ["accent", "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "blue", "violet", "pink"];
    for (const dimmer of [0, 50, 100]) {
      dim(dimmer);
      const $ = mount(
        hues
          .flatMap((name) =>
            ["raised", "flat"].map(
              (position) => `
                <div id="${name}-${position}" data-surface="${position}" data-color="${name}" class="p-2">
                  Text <span id="${name}-${position}-muted" data-text="muted">muted</span> <span id="${name}-${position}-faint" data-text="faint">faint</span>
                </div>`,
            ),
          )
          .join(""),
      );
      for (const name of hues) {
        for (const position of ["raised", "flat"]) {
          const id = `${name}-${position}`;
          const ratios = legibility($(id), $(`${id}-muted`), $(`${id}-faint`), $(id));
          const at = `dimmer ${dimmer}, ${id} (${css($(id), "color")} on ${css($(id), "background-color")})`;
          expect.soft(ratios.full, `${at}: text`).toBeGreaterThanOrEqual(4.5);
          expect.soft(ratios.muted, `${at}: muted`).toBeGreaterThanOrEqual(3);
          expect.soft(ratios.faint, `${at}: faint`).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });

  test('data-color="neutral" inside an accent surface: back to the neutral, like the Switch\'s thumb', () => {
    const $ = mount(`
      <button id="track" role="switch" data-surface="sunken" data-color="accent" data-corner="pill" class="h-6 w-10 p-0.5">
        <span id="thumb" data-surface="raised-2" data-color="neutral" data-corner="pill" class="block aspect-square h-full"></span>
      </button>`);
    expect.soft(chroma(color($("track"), "background-color")), `the track: ${css($("track"), "background-color")}`).toBeGreaterThan(0.08);
    expect.soft(number($("thumb"), "--_surface-material"), "the thumb's material: the page's").toBe(number(document.documentElement, "--_surface-material"));
    expect(chroma(color($("thumb"), "background-color")), `the thumb: ${css($("thumb"), "background-color")}`).toBeLessThan(0.02);
  });

  test('a native checkbox with data-color="red": a red mark', () => {
    const $ = mount(`<input id="box" type="checkbox" checked data-color="red">`);
    const mark = color($("box"), "accent-color");
    expect.soft(chroma(mark), css($("box"), "accent-color")).toBeGreaterThan(0.08);
    expect(hueDistance(hue(mark), 25)).toBeLessThan(2);
  });

  // D12: a native control's mark is a mark, 3:1 on its fill (WCAG 1.4.11),
  // so it keeps more of its color than text would. At dimmer 50 it was a red
  // at chroma 0.063 and 4.17:1, where 3:1 leaves room for 0.12.
  test('a native checkbox with data-color="red", at every dimmer: a red mark at 3:1 on the fill it sits on, more vivid than text there', () => {
    for (let dimmer = 0; dimmer <= 100; dimmer += 5) {
      dim(dimmer);
      const $ = mount(`
        <input id="page" type="checkbox" checked data-color="red"><span id="page-text" data-color="red">Failed</span>
        <div id="card" data-surface="raised" class="p-4"><input id="in-card" type="checkbox" checked data-color="red"><span id="in-card-text" data-color="red">Failed</span></div>`);
      for (const [id, fill] of [
        ["page", document.body],
        ["in-card", $("card")],
      ] as const) {
        const mark = color($(id), "accent-color");
        const at = `dimmer ${dimmer}, ${id}: ${css($(id), "accent-color")} on ${css(fill, "background-color")}`;
        expectColoredInk(mark, color(fill, "background-color"), 25, at, 3);
        expect.soft(chroma(mark), `${at}: at least as vivid as text there (${css($(`${id}-text`), "color")})`).toBeGreaterThanOrEqual(chroma(color($(`${id}-text`))) - 0.002);
      }
      if (dimmer === 50) expect.soft(chroma(color($("page"), "accent-color")), "dimmer 50, on the page: a red mark, not a near-black one").toBeGreaterThan(0.1);
    }
  });

  test("the dimmer at 0 and at 100: the hierarchy of surfaces shows in both", () => {
    for (const dimmer of [0, 100]) {
      dim(dimmer);
      const $ = mount(`
        <div id="sunken" data-surface="sunken" class="p-4">Sunken</div>
        <div id="flat" data-surface="flat" class="p-4">Flat</div>
        <div id="raised" data-surface="raised" class="p-4">Raised</div>
        <div id="raised-2" data-surface="raised-2" class="p-4">Raised 2</div>`);
      expect.soft(tone($("sunken")), `dimmer ${dimmer}: sunken below the page`).toBeLessThan(tone($("flat")));
      expect.soft(tone($("raised")), `dimmer ${dimmer}: raised above the page`).toBeGreaterThan(tone($("flat")));
      const fills = ["sunken", "flat", "raised"].map((id) => css($(id), "background-color"));
      expect.soft(new Set(fills).size, `dimmer ${dimmer}: sunken, flat and raised fills differ (${fills.join(" | ")})`).toBe(3);
      // Where the tone stops at white, a level higher still casts a longer shadow.
      expect.soft(tone($("raised-2")), `dimmer ${dimmer}: raised-2 never below raised`).toBeGreaterThanOrEqual(tone($("raised")));
      expect.soft(castOffset($("raised-2")), `dimmer ${dimmer}: raised-2 casts a longer shadow than raised`).toBeGreaterThan(castOffset($("raised")));
    }
  });

  test("a raised card in a sidebar with bg-gray-900 and no attribute: relative to the nearest surface, not to the class", () => {
    dim(50);
    const $ = mount(`<aside id="sidebar" class="bg-gray-900 p-4"><div id="card" data-surface="raised" class="p-4">Card</div></aside>`);
    expect.soft(css($("sidebar"), "background-color"), "the class paints the sidebar").not.toBe("rgba(0, 0, 0, 0)");
    expect(levels(ground(), tone($("card"))), "one step above the page").toBeCloseTo(1, 3);
  });

  test("a raised card in a sidebar with bg-gray-900 and no attribute: the toolbar warns", async () => {
    // The toolbar's own check, which its picker and the element's prompt show.
    const { runtimeNotes } = await import("../../../tool/src/design/runtime-notes.ts");
    const $ = mount(`<aside id="sidebar" class="bg-gray-900 p-4"><div id="card" data-surface="raised" class="p-4">Card</div></aside>`);
    expect(runtimeNotes($("card"), ["surface"])).toEqual([
      expect.stringMatching(
        /^It sits in <aside class="bg-gray-900 p-4">, which paints a background of its own but has no data-surface, so this element is measured from the page, not from that background, and may not stand out on it\. Give that element data-surface in place of its background class/,
      ),
    ]);
  });
});

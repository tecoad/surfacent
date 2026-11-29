// API-DRAFT.md, "Casos que precisam funcionar" › "Valores no código": every
// value at rest always has CSS; a prefixed token gets CSS when the build finds
// it written whole in a file it scans, like a Tailwind class. Here the build
// scans this folder (the Vite root), so a token this file only puts together at
// runtime is one the build never saw.

import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { aspects, restWords } from "../../src/index.ts";
import { dim, ground, levels, mount, number, styleRules, tone } from "./helpers.ts";
import "./fixtures/main.css";

/** The selector of a token's own rule. */
const selectorOf = (key: string, token: string) => `[data-${key}~="${token}"]`;

/** Whether the page has CSS for a token. */
const hasRule = (key: string, token: string) => styleRules().some((rule) => rule.selectorText.startsWith(selectorOf(key, token)));

describe("Valores no código", () => {
  test('a value passed through a prop (<Card surface="raised"> and data-surface={surface} inside): works, every value at rest always has CSS', () => {
    for (const aspect of aspects) {
      const missing = restWords(aspect).filter((word) => !hasRule(aspect.key, word));
      expect.soft(missing, `${aspect.attribute}: words at rest without CSS`).toEqual([]);
    }
    dim(50);
    const $ = mount(`<article id="card" class="p-4">Card</article>`);
    const card = (surface: string) => $("card").setAttribute("data-surface", surface);
    card(["raised", "2"].join("-"));
    expect(levels(ground(), tone($("card")))).toBeCloseTo(2, 3);
  });

  test('a prefix passed through a prop (<Tab surface="aria-pressed:raised">): works, the text is in the code', () => {
    const props = { surface: "aria-pressed:raised" };
    const $ = mount(`<button id="tab" aria-pressed="true" class="p-4">Bold</button>`);
    $("tab").setAttribute("data-surface", props.surface);
    expect(number($("tab"), "--_surface-position")).toBe(1);
  });

  test("a value put together in code (`${state}:raised`): no CSS, like a Tailwind class put together", () => {
    const state = "aria-busy";
    const $ = mount(`<div id="panel" aria-busy="true" class="p-4">Loading</div>`);
    $("panel").setAttribute("data-surface", `${state}:raised`);
    expect.soft(hasRule("surface", `${state}:raised`), "a rule for it").toBe(false);
    expect(number($("panel"), "--_surface-position")).toBe(0);
  });

  test("a value put together in code: the toolbar warns, and says to write it out", async () => {
    // The toolbar's own check of the page, which its marks and hover label show.
    const { lintNotes } = await import("../../../tool/src/design/runtime-notes.ts");
    const token = ["aria-busy", "raised"].join(":");
    const $ = mount(`<div id="panel" aria-busy="true" class="p-4">Loading</div>`);
    $("panel").setAttribute("data-surface", `flat ${token}`);
    // The dev server compiles the token: the build never saw it.
    await expect
      .poll(() => lintNotes($("panel")))
      .toEqual([
        expect.stringMatching(
          new RegExp(
            `^data-surface: "${token}" has no CSS on this page, so it does nothing\\. .*it didn't find this one: it's put together in code .*Write it out in the attribute: data-surface="flat ${token}"\\.$`,
          ),
        ),
      ]);
  });

  test('a conditional (data-surface={on ? "raised" : "flat"}): works (the lint asks for a prefix: node tests)', () => {
    dim(50);
    for (const on of [true, false]) {
      const $ = mount(`<div id="panel" class="p-4">Panel</div>`);
      $("panel").setAttribute("data-surface", on ? "raised" : "flat");
      expect.soft(levels(ground(), tone($("panel"))), `on: ${on}`).toBeCloseTo(on ? 1 : 0, 3);
      expect.soft(number($("panel"), "--_surface-position"), `on: ${on}`).toBe(1);
    }
  });

  test('a props object ({ "data-surface": "md:raised" }): found', async () => {
    // Its token is written only in this object.
    const props = { "data-surface": "max-sm:raised" };
    const $ = mount(`<div id="panel" class="p-4">Panel</div>`);
    for (const [name, value] of Object.entries(props)) $("panel").setAttribute(name, value);
    await page.viewport(600, 600);
    expect.soft(number($("panel"), "--_surface-position"), "600px").toBe(1);
    await page.viewport(700, 600);
    expect(number($("panel"), "--_surface-position"), "700px").toBe(0);
  });

  test("HTML, JSX, Vue, Svelte, Astro and MDX: found in all", async () => {
    // Each of sources/ writes a token only there, the way its format writes a
    // value. The JSX page renders its own card, through a prop; for the
    // others the token is put together here, so this file doesn't hold it.
    const { h, Page } = await import(/* @vite-ignore */ new URL("./sources/Card.tsx", import.meta.url).href);
    const formats = ["html", "vue", "svelte", "astro", "mdx"];
    const $ = mount(`${formats.map((format) => `<article id="${format}" data-from="${format}" class="p-4">${format}</article>`).join("")}<div id="app"></div>`);
    $("app").append(h(Page, null));
    expect.soft(number($("jsx"), "--_surface-dz-rest"), "the token written in sources/ (jsx)").toBe(1);
    for (const format of formats) {
      $(format).setAttribute("data-surface", `flat data-[from=${format}]:raised`);
      expect.soft(number($(format), "--_surface-dz-rest"), `the token written in sources/ (${format})`).toBe(1);
    }
    expect(["jsx", ...formats].filter((format) => !hasRule("surface", `data-[from=${format}]:raised`))).toEqual([]);
  });

  test("a token in a JS string, apart from the value at rest by an escape (a form feed, \\x20, \\u0009, \\u{a}): found, as the runtime and the lint read it", async () => {
    // The space between the words is written only as an escape, and each token only here.
    const values = [`flat\fmin-[713px]:sunken-3`, `flat\x20min-[714px]:sunken-3`, `flat\u0009min-[715px]:sunken-3`, `flat\u{a}min-[716px]:sunken-3`];
    const $ = mount(values.map((_, index) => `<div id="escaped-${index}" class="p-4">Escaped</div>`).join(""));
    await page.viewport(800, 600);
    for (const [index, value] of values.entries()) {
      $(`escaped-${index}`).setAttribute("data-surface", value);
      expect.soft(number($(`escaped-${index}`), "--_surface-dz-rest"), JSON.stringify(value)).toBe(-3);
    }
    await page.viewport(700, 600);
    expect(values.map((_, index) => number($(`escaped-${index}`), "--_surface-dz-rest")), "below each width: flat").toEqual([0, 0, 0, 0]);
  });
});

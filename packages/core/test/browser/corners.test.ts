// API-DRAFT.md, "Casos que precisam funcionar" › "Cantos concêntricos":
// radius = max(shape's radius − shape's padding, shape's radius × corner-min),
// the padding read from the shape's Tailwind padding classes.
//
// With the default corner-min (0.66) the minimum wins whenever the padding is
// over a third of the radius, which would hide whether the padding was read at
// all. Those cases set corner-min to 0 on <html>, as a visitor or the toolbar
// can, so the radius shows the padding the corners read.

import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { inspectElement } from "../../src/index.ts";
import { configure, css, mount, NARROW, number, SETTINGS, WIDE } from "./helpers.ts";
import "./fixtures/main.css";

/** The radius of an element, in pixels. */
const radius = (element: Element) => number(element, "border-top-left-radius");

describe("Cantos concêntricos", () => {
  test('parent data-corner="1" p-1, concentric child: 8px (12 − 4)', () => {
    const $ = mount(`<article data-corner="1" class="p-1"><img id="image" data-corner="concentric" alt="" class="block size-20"></article>`);
    expect(css($("image"), "border-top-left-radius")).toBe("8px");
  });

  test("parent with p-6: the minimum, corner-min × 12px", () => {
    const $ = mount(`<article data-corner="1" class="p-6"><div id="child" data-corner="concentric" class="p-2">Child</div></article>`);
    expect(radius($("child"))).toBeCloseTo(SETTINGS.cornerMin * SETTINGS.radius, 2);
  });

  test("parent with p-1 md:p-3: the child's radius changes at md", async () => {
    configure("--config-corner-min", "0");
    const $ = mount(`<article data-corner="1" class="p-1 md:p-3"><div id="child" data-corner="concentric" class="p-2">Child</div></article>`);
    await page.viewport(NARROW, 600);
    expect.soft(radius($("child")), "below md: 12 − 4").toBeCloseTo(8, 2);
    await page.viewport(WIDE, 600);
    expect(radius($("child")), "from md: 12 − 12").toBeCloseTo(0, 2);
  });

  test('parent with px-3 py-1, or ps-4 in dir="rtl": the largest side counts, in any direction', () => {
    configure("--config-corner-min", "0");
    const $ = mount(`
      <article data-corner="2" class="px-3 py-1"><div id="sides" data-corner="concentric" class="p-2">Sides</div></article>
      <article dir="rtl" data-corner="2" class="ps-4"><div id="start" data-corner="concentric" class="p-2">Start</div></article>`);
    expect.soft(radius($("sides")), "px-3 py-1 in a 24px shape: 24 − 12").toBeCloseTo(12, 2);
    expect(radius($("start")), "ps-4 in rtl in a 24px shape: 24 − 16").toBeCloseTo(8, 2);
  });

  test("parent with p-[10px]: 10px counts", () => {
    configure("--config-corner-min", "0");
    const $ = mount(`<article data-corner="1" class="p-[10px]"><div id="child" data-corner="concentric" class="p-2">Child</div></article>`);
    expect(radius($("child")), "12 − 10").toBeCloseTo(2, 2);
  });

  test("parent with padding in style: it doesn't count, and the toolbar's check says so", () => {
    const $ = mount(`<article data-corner="1" style="padding: 4px"><div id="child" data-corner="concentric" class="p-2">Child</div></article>`);
    expect.soft(css($("child"), "border-top-left-radius"), "the radius doesn't see the padding").toBe("12px");
    const notes = inspectElement($("child"), ["corner"]);
    expect(notes.join("\n"), "the toolbar's check").toMatch(/4px of padding/);
  });

  test("parent with a percentage padding (p-[5%]): it can't count, and the toolbar's check says why instead of asking for a class it already has", () => {
    configure("--config-corner-min", "0");
    const $ = mount(`
      <article data-corner="2" class="p-[5%]" style="width: 400px"><div id="all" data-corner="concentric" class="p-2">All</div></article>
      <article data-corner="2" class="px-[3%] py-1" style="width: 400px"><div id="sides" data-corner="concentric" class="p-2">Sides</div></article>`);
    for (const id of ["all", "sides"]) {
      const note = inspectElement($(id), ["corner"]).join("\n");
      expect.soft(note, `${id}: names the percentage`).toMatch(/percentage/);
      expect.soft(note, `${id}: doesn't ask for padding classes`).not.toMatch(/Set that padding with Tailwind classes/);
    }
  });

  test("a concentric p-1 wrapper between the card and the button: the button follows the wrapper, which follows the card", () => {
    const $ = mount(`
      <article id="card" data-surface="raised" data-corner="2" class="p-2">
        <div id="wrapper" data-corner="concentric" class="p-1"><button id="button" data-corner="concentric" class="p-2">Save</button></div>
      </article>`);
    expect.soft(radius($("wrapper")), "the wrapper: 24 − 8").toBeCloseTo(16, 2);
    expect(radius($("button")), "the button: 16 − 4").toBeCloseTo(12, 2);
  });

  test("parent pill: the child is a pill too", () => {
    const $ = mount(`<div data-corner="pill" class="p-1"><span id="child" data-corner="concentric" class="block h-6 w-16">Child</span></div>`);
    expect(radius($("child"))).toBeGreaterThanOrEqual($("child").getBoundingClientRect().height / 2);
  });

  test("parent 0: the child is square", () => {
    const $ = mount(`<div data-corner="0" class="p-1"><div id="child" data-corner="concentric" class="p-2">Child</div></div>`);
    expect(css($("child"), "border-top-left-radius")).toBe("0px");
  });

  test('parent data-density="tight" with p-4: the child\'s radius follows the smaller padding', () => {
    configure("--config-corner-min", "0");
    const $ = mount(`<section data-corner="2" data-density="tight" class="p-4"><div id="child" data-corner="concentric" class="p-2">Child</div></section>`);
    // 24 − 16 × 0.8.
    expect(radius($("child"))).toBeCloseTo(11.2, 2);
  });
});

// A region with a theme of its own: a `light` or `dark` class (or data-theme)
// on a data-surface="ground" gives it its own ground, and everything in it is
// what it would be on a page of that theme, whatever theme the page has.

import { describe, expect, test } from "vitest";
import { css, dim, ground, mount, number, SETTINGS } from "./helpers.ts";
import "./fixtures/main.css";

const PAINT = ["background-color", "color", "border-top-color", "box-shadow", "outline-color", "accent-color"];
const MARKUP = `
  <p data-text="muted">Muted</p>
  <a data-color="accent">Link</a>
  <section data-surface="raised" class="border p-6">
    Card
    <p data-text="caption-faint">Faint</p>
    <input data-surface="sunken" data-color="red-tint" />
    <button data-surface="raised" data-color="accent">Go</button>
    <div data-surface="raised-2" data-material="glass">Sheet</div>
    <div data-surface="ground">Ground again</div>
  </section>`;

/** What a region and everything in it paint. */
const paintOf = (region: Element) => [region, ...region.querySelectorAll("*")].map((element) => PAINT.map((property) => css(element, property)));

describe("a region with its own theme", () => {
  for (const { scheme, page, own } of [
    { scheme: "light", page: 0, own: 100 },
    { scheme: "dark", page: 100, own: 0 },
  ]) {
    for (const mark of [`class="${scheme}"`, `data-theme="${scheme}"`]) {
      test(`${mark} on the opposite page paints what a ${scheme} page does`, () => {
        dim(own);
        const expected = paintOf(mount(`<div id="region" data-surface="ground">${MARKUP}</div>`)("region"));
        dim(page);
        const $ = mount(`<div id="region" ${mark} data-surface="ground">${MARKUP}</div>`);
        expect(paintOf($("region"))).toEqual(expected);
        expect(css($("region"), "color-scheme")).toBe(scheme);
      });
    }
  }

  test("a dimmer beside the class puts it between, and the page keeps its own", () => {
    dim(100);
    const $ = mount(`<div id="region" class="dark" data-surface="ground" style="--config-surface-dimmer: 40"></div><div id="card" data-surface="raised"></div>`);
    expect(number($("region"), "--_surface-l")).toBeCloseTo(SETTINGS.groundMin + (SETTINGS.groundMax - SETTINGS.groundMin) * 0.4, 4);
    expect(ground()).toBeCloseTo(SETTINGS.groundMax, 4);
    expect(number($("card"), "--_surface-l")).toBeGreaterThan(SETTINGS.groundMax);
  });

  test("a region inside a region of the other theme has its own ground again", () => {
    dim(100);
    const $ = mount(`<div class="dark" data-surface="ground"><div data-surface="raised"><div id="inner" class="light" data-surface="ground"></div></div></div>`);
    expect(css($("inner"), "background-color")).toBe(css(document.body, "background-color"));
  });
});

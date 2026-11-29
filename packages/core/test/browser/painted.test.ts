// API-DRAFT.md, "Pintado sem escrever nada": what surfacent paints without an
// attribute asking for it, measured on a surface and inside a colored one, as
// the dimmer moves: borders and dividers, placeholders, the accent of native
// controls and outlines, and marks that paint with currentColor.

import { describe, expect, test } from "vitest";
import { chroma, color, contrast, css, dim, expectColoredInk, hue, hueDistance, mount, readColor, sameColor, settle } from "./helpers.ts";
import "./fixtures/main.css";

/** The dimmer at both ends and where the ground is mid-tone, where an ink's two sides meet. */
const DIMMERS = [0, 25, 50, 55, 100];

/** Where a mark or a control sits: the page, a neutral surface, and solid colored ones. */
const PLACES: Record<string, string> = {
  page: "",
  raised: 'data-surface="raised"',
  "raised accent": 'data-surface="raised" data-color="accent"',
  "flat green": 'data-surface="flat" data-color="green"',
};

/** Each place, mounted: `inside(index)` is the markup that goes in it. */
function places(names: Record<string, string>, inside: (index: number) => string): string {
  return Object.entries(names)
    .map(([name, attributes], index) => `<div id="place-${index}" ${attributes} class="p-4">${name} ${inside(index)}</div>`)
    .join("");
}

/** The fill behind what sits in a place: the place's own, or the page's. */
const fillOf = (place: HTMLElement) => (place.hasAttribute("data-surface") ? place : document.body);

describe("Pintado sem escrever nada", () => {
  test("a mark that isn't a surface takes data-color and paints with currentColor: its hue, at any dimmer, on any surface", () => {
    const hues = { red: 25, green: 150, blue: 255, amber: 70 };
    for (const dimmer of DIMMERS) {
      dim(dimmer);
      const $ = mount(
        places(
          PLACES,
          (index) => `
            <svg width="40" height="10">${Object.keys(hues)
              .map((name, mark) => `<rect id="mark-${index}-${name}" x="${mark * 10}" width="8" height="8" data-color="${name}" fill="currentColor" />`)
              .join("")}</svg>
            <span id="dot-${index}" data-color="red" class="inline-block size-3 bg-current"></span>`,
        ),
      );
      for (const [index, name] of Object.keys(PLACES).entries()) {
        const fill = fillOf($(`place-${index}`));
        const on = `on ${css(fill, "background-color")}`;
        // SVG content is a mark: 3:1, WCAG's for graphics, so it keeps more of its color.
        for (const [hueName, degrees] of Object.entries(hues)) {
          const mark = $(`mark-${index}-${hueName}`);
          expectColoredInk(color(mark, "fill"), color(fill, "background-color"), degrees, `dimmer ${dimmer}, ${hueName} mark in ${name}: ${css(mark, "fill")} ${on}`, 3);
        }
        const dot = $(`dot-${index}`);
        expectColoredInk(color(dot, "background-color"), color(fill, "background-color"), 25, `dimmer ${dimmer}, a bg-current dot in ${name}: ${css(dot, "background-color")} ${on}`);
      }
    }
  });

  test("borders and dividers without a color take the line of the surface they're in, a colored one too", () => {
    dim(50);
    const $ = mount(`
      <div id="raised" data-surface="raised" class="border p-4">
        <div id="box" class="border p-2">Box</div>
        <ul class="divide-y"><li>One</li><li id="divided">Two</li></ul>
      </div>
      <div id="accent" data-surface="raised" data-color="accent" class="border p-4"><div id="accent-box" class="border p-2">Box</div></div>`);
    for (const [id, surface] of [
      ["box", "raised"],
      ["divided", "raised"],
      ["accent-box", "accent"],
    ]) {
      const at = `${id}: ${css($(id), "border-top-color")}, the surface's ${css($(surface), "border-top-color")}`;
      expect.soft(sameColor(color($(id), "border-top-color"), color($(surface), "border-top-color")), at).toBe(true);
    }
  });

  test("placeholders take the faint ink of where they are: the color's on a tint, never under 2:1", () => {
    for (const dimmer of [0, 50, 100]) {
      dim(dimmer);
      const $ = mount(`
        <div data-surface="sunken" data-color="red-tint" class="p-2"><span id="tint-faint" data-text="faint">Faint</span></div>
        <input id="tint" data-surface="sunken" data-color="red-tint" placeholder="Your name">
        <div id="accent" data-surface="raised" data-color="accent" class="p-4">
          <span id="accent-faint" data-text="faint">Faint</span><input id="in-accent" placeholder="Search">
        </div>
        <div id="raised" data-surface="raised" class="p-4">
          <span id="raised-faint" data-text="faint">Faint</span><input id="in-raised" placeholder="Search">
        </div>`);
      for (const [input, faint, fill] of [
        ["tint", "tint-faint", "tint"],
        ["in-accent", "accent-faint", "accent"],
        ["in-raised", "raised-faint", "raised"],
      ]) {
        settle();
        const placeholder = getComputedStyle($(input), "::placeholder").color;
        const at = `dimmer ${dimmer}, ${input}: placeholder ${placeholder}, faint text ${css($(faint), "color")}`;
        expect.soft(sameColor(readColor(placeholder), color($(faint))), at).toBe(true);
        expect.soft(contrast(readColor(placeholder), color($(fill), "background-color")), `${at}, on ${css($(fill), "background-color")}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  test("outlines and native controls take the accent, kept visible on the surface they're drawn on", () => {
    const where = { ...PLACES, "raised red": 'data-surface="raised" data-color="red"' };
    for (const dimmer of [0, 50, 55, 100]) {
      dim(dimmer);
      const $ = mount(
        places(
          where,
          (index) => `
            <button id="button-${index}" class="focus-visible:outline-2 focus-visible:outline-offset-2">Focus</button>
            <input id="check-${index}" type="checkbox" checked>`,
        ),
      );
      for (const [index, name] of Object.keys(where).entries()) {
        const fill = fillOf($(`place-${index}`));
        const on = `on ${css(fill, "background-color")}`;
        for (const [what, ink] of [
          ["a focus ring", color($(`button-${index}`), "outline-color")],
          ["a checkbox", color($(`check-${index}`), "accent-color")],
        ] as const) {
          const at = `dimmer ${dimmer}, ${what} in ${name}: oklab(${ink.l.toFixed(3)} ${ink.a.toFixed(3)} ${ink.b.toFixed(3)}) ${on}`;
          expect.soft(contrast(ink, color(fill, "background-color")), at).toBeGreaterThanOrEqual(3);
          expect.soft(hueDistance(hue(ink), 262), `${at}: the accent's hue`).toBeLessThan(2);
          expect.soft(chroma(ink), `${at}: still the accent`).toBeGreaterThan(0.05);
        }
      }
    }
  });

  // A ring is drawn outside its element (outline-offset-2), on what the element sits on.
  test("a surface's own focus ring: visible on what it sits on, a primary button's too", () => {
    for (const dimmer of [0, 50, 100]) {
      dim(dimmer);
      const $ = mount(`
        <button id="primary" data-surface="raised" data-color="accent" class="p-2 outline-2 outline-offset-2">Publish</button>
        <button id="danger" data-surface="flat" data-color="red-tint" class="p-2 outline-2 outline-offset-2">Delete</button>
        <button id="neutral" data-surface="raised" class="p-2 outline-2 outline-offset-2">Cancel</button>
        <div id="card" data-surface="raised" class="p-4"><div><button id="inner" data-surface="raised" data-color="accent" class="p-2 outline-2 outline-offset-2">Save</button></div></div>`);
      for (const [id, around] of [
        ["primary", document.body],
        ["danger", document.body],
        ["neutral", document.body],
        ["inner", $("card")],
      ] as const) {
        const ring = color($(id), "outline-color");
        const at = `dimmer ${dimmer}, ${id}: ring ${css($(id), "outline-color")} on ${css(around, "background-color")}`;
        expect.soft(contrast(ring, color(around, "background-color")), at).toBeGreaterThanOrEqual(3);
        expect.soft(hueDistance(hue(ring), 262), `${at}: the accent's hue`).toBeLessThan(2);
      }
    }
  });

  // D12: a ring reaches 3:1 on the real fill it's drawn on, from that fill's
  // true luminance, a colored parent's too. A primary button in a red card
  // was at 2.85:1, a neutral one in a sunken pink well at 2.82:1.
  test("a surface's own focus ring inside a colored parent: 3:1 on that parent's fill, in the accent", () => {
    const colors = ["accent", "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"];
    const materials = [...colors, ...colors.map((name) => `${name}-tint`)];
    const children: Record<string, string> = {
      neutral: 'data-surface="raised" data-color="neutral"',
      primary: 'data-surface="raised" data-color="accent"',
      plain: 'data-surface="raised"',
      danger: 'data-surface="flat" data-color="red-tint"',
    };
    const parents = materials.flatMap((material) => ["raised", "sunken"].map((position) => ({ material, position })));
    let worst = { ratio: Infinity, at: "" };
    for (const dimmer of [0, 50, 100]) {
      dim(dimmer);
      const $ = mount(
        parents
          .map(
            ({ material, position }, index) =>
              `<div id="parent-${index}" data-surface="${position}" data-color="${material}" class="p-4">${Object.entries(children)
                .map(([name, attributes]) => `<button id="child-${index}-${name}" ${attributes} class="p-2 outline-2 outline-offset-2">${name}</button>`)
                .join("")}</div>`,
          )
          .join(""),
      );
      for (const [index, { material, position }] of parents.entries()) {
        const fill = color($(`parent-${index}`), "background-color");
        for (const name of Object.keys(children)) {
          const child = $(`child-${index}-${name}`);
          const ring = color(child, "outline-color");
          const ratio = contrast(ring, fill);
          const at = `dimmer ${dimmer}, a ${name} child of ${position} ${material}: ring ${css(child, "outline-color")} on ${css($(`parent-${index}`), "background-color")}`;
          if (ratio < worst.ratio) worst = { ratio, at };
          expect.soft(ratio, at).toBeGreaterThanOrEqual(3);
          if (chroma(ring) >= 0.02) expect.soft(hueDistance(hue(ring), 262), `${at}: the accent's hue`).toBeLessThan(2);
        }
      }
    }
    console.log(`worst ring: ${worst.ratio.toFixed(3)}:1, ${worst.at}`);
  });
});

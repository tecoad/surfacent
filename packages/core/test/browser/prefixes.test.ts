// API-DRAFT.md, "Casos que precisam funcionar" › "Prefixos no atributo": any
// Tailwind variant before a value, stacked or the project's own, applies
// exactly when the same variant applies to a class.

import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { chroma, color, css, dim, emulate, ground, hover, hue, hueDistance, levels, mount, NARROW, number, tone, WIDE } from "./helpers.ts";
import "./fixtures/main.css";

/** Whether a surface token applies (a position), and whether the class with the same variant does (opacity-50). */
function applies(element: Element): { attribute: boolean; tailwind: boolean } {
  return { attribute: number(element, "--_surface-position") === 1, tailwind: css(element, "opacity") === "0.5" };
}

/** Both apply, or neither does. */
function both(on: boolean) {
  return { attribute: on, tailwind: on };
}

describe("Prefixos no atributo", () => {
  test('data-color="neutral hover:accent": accent only on hover', async () => {
    const $ = mount(`<a id="link" href="#docs" data-color="neutral hover:accent">Docs</a>`);
    const resting = color($("link"));
    expect.soft(chroma(resting), `at rest: ${css($("link"), "color")}`).toBeLessThan(0.03);
    await hover($("link"));
    const hovered = color($("link"));
    expect.soft(chroma(hovered), `hovered: ${css($("link"), "color")}`).toBeGreaterThan(0.08);
    expect(hueDistance(hue(hovered), 262)).toBeLessThan(2);
  });

  test('data-surface="flat md:sunken": sunken from md', async () => {
    dim(50);
    const $ = mount(`<div id="panel" data-surface="flat md:sunken" class="p-4">Panel</div>`);
    await page.viewport(NARROW, 600);
    expect.soft(levels(ground(), tone($("panel"))), "below md").toBeCloseTo(0, 3);
    await page.viewport(WIDE, 600);
    expect(levels(ground(), tone($("panel"))), "from md").toBeCloseTo(-1, 3);
  });

  test('data-surface="md:aria-selected:raised": only with both', async () => {
    const $ = mount(`
      <div id="on" aria-selected="true" data-surface="md:aria-selected:raised">Selected</div>
      <div id="off" aria-selected="false" data-surface="md:aria-selected:raised">Not selected</div>`);
    const position = (id: string) => number($(id), "--_surface-position");
    await page.viewport(NARROW, 600);
    expect.soft(position("on"), "selected, below md").toBe(0);
    expect.soft(position("off"), "not selected, below md").toBe(0);
    await page.viewport(WIDE, 600);
    expect.soft(position("off"), "not selected, from md").toBe(0);
    expect(position("on"), "selected, from md").toBe(1);
  });

  test('data-color="neutral group-hover:accent" in .group, group-hover/card: in .group/card: accent on the group\'s hover', async () => {
    const $ = mount(`
      <a id="row" href="#report" class="group flex gap-3 p-2"><span id="row-label">Report</span><span id="icon" data-color="neutral group-hover:accent">●</span></a>
      <div id="card" class="group/card flex gap-3 p-2"><span id="card-label">Invoices</span><span id="card-icon" data-color="neutral group-hover/card:accent">●</span></div>
      <div class="group flex flex-col gap-2 p-2"><span id="unnamed-label">Unnamed group</span>
        <div class="group/card flex gap-3 p-2"><span id="inner-label">Receipts</span><span id="inner-icon" data-color="neutral group-hover/card:accent">●</span></div>
      </div>
      <div class="group/other flex flex-col gap-2 p-2"><span id="other-label">Another group</span>
        <div class="flex gap-3 p-2"><span>Refunds</span><span id="other-icon" data-color="neutral group-hover/card:accent">●</span></div>
      </div>`);
    for (const [label, icon] of [
      ["row-label", "icon"],
      ["card-label", "card-icon"],
      ["inner-label", "inner-icon"],
    ]) {
      expect.soft(chroma(color($(icon))), `${icon} at rest`).toBeLessThan(0.03);
      await hover($(label));
      const hovered = color($(icon));
      expect.soft(chroma(hovered), `${icon} on the group's hover: ${css($(icon), "color")}`).toBeGreaterThan(0.08);
      expect.soft(hueDistance(hue(hovered), 262), `${icon} hue`).toBeLessThan(2);
    }
    // group-hover/card: answers only to its own group: hovering an unnamed .group or a .group/other around it leaves it neutral.
    await hover($("unnamed-label"));
    expect.soft(chroma(color($("inner-icon"))), `an unnamed .group hovered: ${css($("inner-icon"), "color")}`).toBeLessThan(0.03);
    await hover($("other-label"));
    expect(chroma(color($("other-icon"))), `a .group/other hovered: ${css($("other-icon"), "color")}`).toBeLessThan(0.03);
  });

  test("peer-checked:, has-checked:, in-focus:, not-first:: as in Tailwind", () => {
    const $ = mount(`
      <input id="peer" type="checkbox" class="peer">
      <div id="peer-checked" data-surface="peer-checked:raised" class="peer-checked:opacity-50">After the checkbox</div>
      <label id="has-checked" data-surface="has-checked:raised" class="has-checked:opacity-50"><input id="inner" type="checkbox"> Inside</label>
      <div id="focusable" tabindex="-1"><span id="in-focus" data-surface="in-focus:raised" class="in-focus:opacity-50">In a focused element</span></div>
      <ul><li id="first" data-surface="not-first:raised" class="not-first:opacity-50">First</li><li id="second" data-surface="not-first:raised" class="not-first:opacity-50">Second</li></ul>`);
    expect.soft(applies($("peer-checked")), "peer-checked:, unchecked").toEqual(both(false));
    ($("peer") as HTMLInputElement).checked = true;
    expect.soft(applies($("peer-checked")), "peer-checked:, checked").toEqual(both(true));

    expect.soft(applies($("has-checked")), "has-checked:, unchecked").toEqual(both(false));
    ($("inner") as HTMLInputElement).checked = true;
    expect.soft(applies($("has-checked")), "has-checked:, checked").toEqual(both(true));

    expect.soft(applies($("in-focus")), "in-focus:, without focus").toEqual(both(false));
    $("focusable").focus();
    expect.soft(applies($("in-focus")), "in-focus:, focused").toEqual(both(true));

    expect.soft(applies($("first")), "not-first:, the first").toEqual(both(false));
    expect(applies($("second")), "not-first:, the second").toEqual(both(true));
  });

  test("aria-[current=page]:, data-[state=open]:, data-checked:: as in Tailwind", () => {
    const $ = mount(`
      <a id="current" href="#a" aria-current="page" data-surface="aria-[current=page]:raised" class="aria-[current=page]:opacity-50">Current</a>
      <a id="other" href="#b" aria-current="false" data-surface="aria-[current=page]:raised" class="aria-[current=page]:opacity-50">Other</a>
      <div id="open" data-state="open" data-surface="data-[state=open]:raised" class="data-[state=open]:opacity-50">Open</div>
      <div id="closed" data-state="closed" data-surface="data-[state=open]:raised" class="data-[state=open]:opacity-50">Closed</div>
      <button id="checked" data-checked="" data-surface="data-checked:raised" class="data-checked:opacity-50">Checked</button>
      <button id="unchecked" data-surface="data-checked:raised" class="data-checked:opacity-50">Unchecked</button>`);
    expect.soft(applies($("current")), "aria-[current=page]:, current").toEqual(both(true));
    expect.soft(applies($("other")), "aria-[current=page]:, another page").toEqual(both(false));
    expect.soft(applies($("open")), "data-[state=open]:, open").toEqual(both(true));
    expect.soft(applies($("closed")), "data-[state=open]:, closed").toEqual(both(false));
    expect.soft(applies($("checked")), "data-checked:, checked").toEqual(both(true));
    expect(applies($("unchecked")), "data-checked:, unchecked").toEqual(both(false));
  });

  test("max-md:, min-[900px]:, @md:, motion-safe:, dark:, print:: as in Tailwind", async () => {
    const $ = mount(`
      <div id="max-md" data-surface="max-md:raised" class="max-md:opacity-50">Below md</div>
      <div id="min-900" data-surface="min-[900px]:raised" class="min-[900px]:opacity-50">From 900px</div>
      <div id="container" class="@container" style="width: 500px"><div id="container-md" data-surface="@md:raised" class="@md:opacity-50">In a container from md</div></div>
      <div id="motion-safe" data-surface="motion-safe:raised" class="motion-safe:opacity-50">Motion allowed</div>
      <div id="dark" data-surface="dark:raised" class="dark:opacity-50">Dark</div>
      <div id="print" data-surface="print:raised" class="print:opacity-50">Printed</div>`);
    await page.viewport(NARROW, 600);
    expect.soft(applies($("max-md")), "max-md:, 700px").toEqual(both(true));
    expect.soft(applies($("min-900")), "min-[900px]:, 700px").toEqual(both(false));
    await page.viewport(950, 600);
    expect.soft(applies($("max-md")), "max-md:, 950px").toEqual(both(false));
    expect.soft(applies($("min-900")), "min-[900px]:, 950px").toEqual(both(true));

    expect.soft(applies($("container-md")), "@md:, a 500px container").toEqual(both(true));
    $("container").style.width = "400px";
    expect.soft(applies($("container-md")), "@md:, a 400px container").toEqual(both(false));

    expect.soft(applies($("motion-safe")), "motion-safe:, motion allowed").toEqual(both(true));
    expect.soft(applies($("dark")), "dark:, a light system").toEqual(both(false));
    expect.soft(applies($("print")), "print:, on screen").toEqual(both(false));
    await emulate({ reducedMotion: "reduce", colorScheme: "dark", media: "print" });
    expect.soft(applies($("motion-safe")), "motion-safe:, reduced motion").toEqual(both(false));
    expect.soft(applies($("dark")), "dark:, a dark system").toEqual(both(true));
    expect(applies($("print")), "print:, printed").toEqual(both(true));
  });

  test('@custom-variant selected (&[aria-selected="true"]) in the project\'s CSS, and selected:raised: works', () => {
    const $ = mount(`
      <div id="on" aria-selected="true" data-surface="selected:raised">Selected</div>
      <div id="off" aria-selected="false" data-surface="selected:raised">Not selected</div>`);
    expect.soft(number($("off"), "--_surface-position"), "not selected").toBe(0);
    expect(number($("on"), "--_surface-position"), "selected").toBe(1);
  });

  // A project with prefix(tw): prefixed.test.ts, with its own CSS.

  test("md:sunken flat: the same as flat md:sunken", async () => {
    dim(50);
    const $ = mount(`
      <div id="written" data-surface="flat md:sunken" class="p-4">Flat, then sunken</div>
      <div id="reversed" data-surface="md:sunken flat" class="p-4">Sunken, then flat</div>`);
    for (const width of [NARROW, WIDE]) {
      await page.viewport(width, 600);
      for (const property of ["--_surface-l-target", "background-color", "box-shadow"]) {
        expect.soft(css($("reversed"), property), `${width}px: ${property}`).toBe(css($("written"), property));
      }
    }
    expect(levels(ground(), tone($("reversed")))).toBeCloseTo(-1, 3);
  });

  test("extra spaces and line breaks in the value: the same as one space", async () => {
    dim(50);
    // Its prefixed token is written only in this attribute, across lines, so the build had to read it that way too.
    const $ = mount(`
      <div id="spaced" data-surface="
           flat

              lg:sunken   " class="p-4">Panel</div>`);
    await page.viewport(900, 600);
    expect.soft(levels(ground(), tone($("spaced"))), "flat below lg").toBeCloseTo(0, 3);
    expect.soft(number($("spaced"), "--_surface-position"), "a position").toBe(1);
    await page.viewport(1100, 600);
    expect(levels(ground(), tone($("spaced"))), "sunken from lg").toBeCloseTo(-1, 3);
  });

  test('data-corner="0.25 md:1.5": the dot works', async () => {
    const $ = mount(`<div id="shape" data-corner="0.25 md:1.5" class="p-4">Shape</div>`);
    await page.viewport(NARROW, 600);
    expect.soft(css($("shape"), "border-top-left-radius"), "0.25 × 12px").toBe("3px");
    await page.viewport(WIDE, 600);
    expect(css($("shape"), "border-top-left-radius"), "1.5 × 12px").toBe("18px");
  });
});

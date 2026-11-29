// API-DRAFT.md, "Casos que precisam funcionar" › "Cada situação tem o valor
// inteiro": each situation, at rest or behind a prefix, has one whole value;
// what it doesn't say goes back to the default. On data-surface the position
// and the move are separate parts, and a prefix replaces only the one it writes.

import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { chroma, color, css, dim, ground, hover, hue, hueDistance, levels, mount, NARROW, number, sameColor, tone, visibleShadows, WIDE } from "./helpers.ts";
import "./fixtures/main.css";

describe("Cada situação tem o valor inteiro", () => {
  test('data-surface="raised-2 aria-selected:raised": selected is one step, not two', () => {
    dim(50);
    const $ = mount(`<button id="tab" role="tab" aria-selected="false" data-surface="raised-2 aria-selected:raised">Month</button>`);
    expect.soft(levels(ground(), tone($("tab"))), "not selected: raised-2").toBeCloseTo(2, 3);
    $("tab").setAttribute("aria-selected", "true");
    expect(levels(ground(), tone($("tab"))), "selected: raised").toBeCloseTo(1, 3);
  });

  test('data-text="caption-muted hover:caption": on hover, caption with the full ink', async () => {
    const $ = mount(`<span id="label" data-text="caption-muted hover:caption">Month</span>`);
    expect.soft(css($("label"), "font-size"), "at rest").toBe("12px");
    expect.soft(color($("label")).alpha, "at rest: muted").toBeCloseTo(0.7, 2);
    await hover($("label"));
    expect.soft(css($("label"), "font-size"), "hovered").toBe("12px");
    expect(color($("label")).alpha, "hovered: full ink").toBeCloseTo(1, 2);
  });

  test('data-surface="raised-2 hover:up", hovered: raised-2, and it rises (the move doesn\'t replace the position)', async () => {
    dim(50);
    const $ = mount(`<button id="thumb" data-surface="raised-2 hover:up" class="p-4">Thumb</button>`);
    expect.soft(levels(ground(), tone($("thumb"))), "at rest").toBeCloseTo(2, 3);
    await hover($("thumb"));
    expect.soft(number($("thumb"), "--_surface-dz-rest"), "hovered: still raised-2").toBe(2);
    expect(levels(ground(), tone($("thumb"))), "hovered: raised-2, up 0.6").toBeCloseTo(2.6, 3);
  });

  test('data-surface="raised hover:raised": nothing changes on hover (the lint warns about the repeat: node tests)', async () => {
    dim(50);
    const $ = mount(`<button id="button" data-surface="raised hover:raised" class="p-4">Button</button>`);
    const resting = ["--_surface-l-target", "background-color", "box-shadow", "color"].map((property) => css($("button"), property));
    await hover($("button"));
    expect(["--_surface-l-target", "background-color", "box-shadow", "color"].map((property) => css($("button"), property))).toEqual(resting);
  });

  test('data-surface="flat hover:sunken": sunken on hover, measured from the parent, with no move', async () => {
    dim(50);
    const $ = mount(`<div data-surface="raised" class="p-4"><button id="row" data-surface="flat hover:sunken" class="p-4">Row</button></div>`);
    const parent = tone($("row").parentElement!);
    expect.soft(levels(parent, tone($("row"))), "at rest: flat").toBeCloseTo(0, 3);
    await hover($("row"));
    expect.soft(number($("row"), "--_surface-dz-move"), "no move").toBe(0);
    expect(levels(parent, tone($("row"))), "hovered: one step below the parent").toBeCloseTo(-1, 3);
  });

  test('data-surface="flat aria-selected:raised md:sunken", selected at md: sunken (Tailwind puts md: after aria-*)', async () => {
    dim(50);
    const $ = mount(`<div id="item" aria-selected="true" data-surface="flat aria-selected:raised md:sunken" class="p-4">Item</div>`);
    await page.viewport(NARROW, 600);
    expect.soft(levels(ground(), tone($("item"))), "selected, below md: raised").toBeCloseTo(1, 3);
    await page.viewport(WIDE, 600);
    expect(levels(ground(), tone($("item"))), "selected, from md: sunken").toBeCloseTo(-1, 3);
  });

  test('no value at rest, data-surface="aria-selected:raised": no paint nor line at rest; raised when selected', () => {
    dim(50);
    const $ = mount(`<button id="tab" role="tab" aria-selected="false" data-surface="aria-selected:raised" class="p-4">Year</button>`);
    expect.soft(color($("tab"), "background-color").alpha, `at rest, no fill: ${css($("tab"), "background-color")}`).toBe(0);
    expect.soft(visibleShadows($("tab")), "at rest, no line nor shadow").toEqual([]);
    expect.soft(sameColor(color($("tab")), color(document.body)), `at rest, the color around it: ${css($("tab"), "color")}`).toBe(true);
    $("tab").setAttribute("aria-selected", "true");
    expect.soft(color($("tab"), "background-color").alpha, "selected, a fill").toBe(1);
    expect.soft(visibleShadows($("tab")).length, "selected, its light and shadow").toBeGreaterThan(0);
    expect(levels(ground(), tone($("tab"))), "selected: raised").toBeCloseTo(1, 3);
  });

  test('no value at rest, data-color="aria-checked:accent": the color around it, until checked, whatever color class it has', () => {
    const $ = mount(`
      <p id="around" data-color="green">Plan
        <span id="check" role="checkbox" aria-checked="false" data-color="aria-checked:accent">✓</span>
        <span id="classed" role="checkbox" aria-checked="false" data-color="aria-checked:accent" class="text-blue-500">✓</span>
        <input id="box" type="checkbox" checked>
        <input id="classed-box" type="checkbox" checked data-color="hover:red" class="accent-blue-500">
      </p>`);
    for (const id of ["check", "classed"]) {
      expect.soft(sameColor(color($(id)), color($("around"))), `${id}, unchecked: ${css($(id), "color")} vs ${css($("around"), "color")}`).toBe(true);
    }
    expect
      .soft(sameColor(color($("classed-box"), "accent-color"), color($("box"), "accent-color")), `a checkbox's mark at rest: ${css($("classed-box"), "accent-color")} vs ${css($("box"), "accent-color")}`)
      .toBe(true);
    for (const id of ["check", "classed"]) {
      $(id).setAttribute("aria-checked", "true");
      const checked = color($(id));
      expect.soft(chroma(checked), `${id}, checked: ${css($(id), "color")}`).toBeGreaterThan(0.08);
      expect.soft(hueDistance(hue(checked), 262), `${id}, checked: the accent`).toBeLessThan(2);
    }
  });

  // D5: an ink alone is the role around it with that ink, at rest or behind a prefix.
  test('data-text="caption hover:muted", hovered: the role around (body) with the muted ink; md:muted from md', async () => {
    const $ = mount(`
      <p id="around">Around <span id="caption" data-text="caption hover:muted">Updated</span></p>
      <h3 id="heading" data-text="heading hover:muted">Title</h3>
      <p><span id="wide" data-text="caption md:muted">Updated</span></p>`);
    const role = (element: Element) => ["font-size", "line-height", "letter-spacing", "font-weight"].map((property) => css(element, property));
    expect.soft(css($("caption"), "font-size"), "at rest: caption").toBe("12px");
    await hover($("caption"));
    expect.soft(role($("caption")), "hovered: the body around it").toEqual(role($("around")));
    expect.soft(color($("caption")).alpha, "hovered: muted").toBeCloseTo(0.7, 2);
    await hover($("heading"));
    expect.soft(role($("heading")), "a heading, hovered: the body around it, weight too").toEqual(role($("around")));
    await page.viewport(NARROW, 600);
    expect.soft(css($("wide"), "font-size"), "below md: caption").toBe("12px");
    await page.viewport(WIDE, 600);
    expect(role($("wide")), "from md: the body around it").toEqual(role($("around")));
  });

  // D5: only titles own the weight, so a situation with another role gives it up.
  test('data-text="heading hover:body", hovered: gives up the heading\'s weight (font-* applies again, or the weight around)', async () => {
    const $ = mount(`
      <div class="font-normal">
        <h3 id="classed" data-text="heading hover:body" class="font-medium">Title</h3>
        <h3 id="bare" data-text="heading hover:body">Title</h3>
        <b id="bold" data-text="caption hover:body">Bold</b>
      </div>`);
    expect.soft(css($("classed"), "font-weight"), "at rest: the heading's").toBe("600");
    await hover($("classed"));
    expect.soft(css($("classed"), "font-weight"), "hovered: font-medium").toBe("500");
    await hover($("bare"));
    expect.soft(css($("bare"), "font-weight"), "hovered, no class: the weight around").toBe("400");
    expect.soft(css($("bold"), "font-weight"), "a <b> with no title: still bold").toBe("700");
    await hover($("bold"));
    expect(css($("bold"), "font-weight"), "hovered: still bold").toBe("700");
  });

  // N1: where a role that isn't a title wins over a title of the same
  // attribute, the title's weight goes: the element's font-* class's, or the
  // weight around it, as without the title.
  test('data-text="heading md:body" from md, and "hover:heading md:caption" hovered from md: the weight it would have without the title', async () => {
    await page.viewport(NARROW, 600);
    const $ = mount(`
      <div class="font-light">
        <h3 id="classed" data-text="heading md:body" class="font-medium">Title</h3>
        <div id="bare" data-text="heading md:body">Title</div>
        <div id="hovered" data-text="hover:heading md:caption">Title</div>
      </div>`);
    expect.soft(css($("classed"), "font-weight"), "below md: the heading's").toBe("600");
    expect.soft(css($("bare"), "font-weight"), "below md: the heading's").toBe("600");
    await hover($("hovered"));
    expect.soft(css($("hovered"), "font-weight"), "hovered below md: the heading's").toBe("600");
    await page.viewport(WIDE, 600);
    await hover($("hovered"));
    expect.soft(css($("hovered"), "font-weight"), "hovered from md: caption wins, the weight around").toBe("300");
    expect.soft(css($("classed"), "font-weight"), "from md: font-medium").toBe("500");
    expect(css($("bare"), "font-weight"), "from md: the weight around").toBe("300");
  });

  // N1, D5: an ink alone behind a prefix is the role around it, so inside a title it has the title's weight.
  test('data-text="caption hover:muted" inside a heading: caption\'s weight at rest (none), the heading\'s on hover', async () => {
    const $ = mount(`
      <h3 data-text="heading">Title
        <span id="ink" data-text="caption hover:muted" class="font-light">later</span>
        <b id="bold" data-text="caption hover:muted">bold</b>
      </h3>`);
    expect.soft(css($("ink"), "font-weight"), "at rest: caption declares none, font-light").toBe("300");
    expect.soft(css($("bold"), "font-weight"), "at rest: a <b>, bolder than the heading").toBe("900");
    await hover($("ink"));
    expect.soft(css($("ink"), "font-weight"), "hovered: the heading around it").toBe("600");
    await hover($("bold"));
    expect(css($("bold"), "font-weight"), "hovered: the heading around it").toBe("600");
  });

  // wins-7, as N1 narrows it: an ink alone is the role around it, weight
  // included. Only prefixed values declare no weight: until one applies, the
  // element keeps the weight around it unless it has one of its own.
  test("an ink alone inside a heading: the heading's weight, whatever font-* it has; only prefixed values: none of their own", async () => {
    const $ = mount(`
      <h3 data-text="heading">Title
        <span id="ink" data-text="muted" class="font-light">muted</span>
        <span id="prefixed" data-text="hover:caption" class="font-light">later</span>
        <span id="bare" data-text="hover:caption">later</span>
      </h3>
      <p><span id="plain" data-text="muted" class="font-light">muted in body</span></p>`);
    expect.soft(css($("ink"), "font-weight"), "an ink alone: the heading's weight").toBe("600");
    expect.soft(css($("prefixed"), "font-weight"), "prefixed only, at rest: its font-light").toBe("300");
    expect.soft(css($("bare"), "font-weight"), "prefixed only, at rest, no class: the heading's, inherited").toBe("600");
    expect.soft(css($("plain"), "font-weight"), "an ink alone in body text: font-light").toBe("300");
    await hover($("prefixed"));
    expect(css($("prefixed"), "font-weight"), "hovered: caption, which owns no weight").toBe("300");
  });

  test('no value at rest, data-corner="md:1": concentric until md', async () => {
    const $ = mount(`<div data-corner="1" class="p-2"><div id="inner" data-corner="md:1" class="p-2">Inner</div></div>`);
    await page.viewport(NARROW, 600);
    // The curve of a 12px shape 8px away, at least 0.66 × 12px.
    expect.soft(number($("inner"), "border-top-left-radius"), "below md: concentric").toBeCloseTo(7.92, 2);
    await page.viewport(WIDE, 600);
    expect(css($("inner"), "border-top-left-radius"), "from md: 1").toBe("12px");
  });
});

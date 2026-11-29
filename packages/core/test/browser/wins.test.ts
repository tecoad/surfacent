// API-DRAFT.md, "Casos que precisam funcionar" › "O atributo vence": on its
// element, an attribute owns its properties against any class, variant,
// !important, unlayered CSS and inline style without !important. Everything
// else stays with the classes.

import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { addStyle, chroma, color, css, dim, emulate, expectColoredInk, hover, hue, hueDistance, mount, NARROW, number, rest, WIDE } from "./helpers.ts";
import "./fixtures/main.css";

/** What a surface paints. */
const PAINT = ["background-color", "color", "border-top-color", "box-shadow"];

/** The dimmer at both ends and where the ground is mid-tone, where an ink's two sides meet. */
const DIMMERS = [0, 25, 50, 55, 100];

describe("O atributo vence", () => {
  test('data-surface="raised" with bg-white border-gray-200 shadow-lg: the surface\'s fill, line and shadow', () => {
    // Half dimmed, so the raised tone isn't white anyway.
    dim(50);
    const $ = mount(`
      <div id="reference" data-surface="raised" class="border p-4">Card</div>
      <div id="card" data-surface="raised" class="border p-4 bg-white border-gray-200 shadow-lg">Card</div>
      <div id="control" class="border p-4 bg-white border-gray-200 shadow-lg">The classes alone</div>`);
    // The classes exist: without the attribute they paint.
    expect(css($("control"), "background-color")).toBe("rgb(255, 255, 255)");
    expect(css($("control"), "box-shadow")).toContain("10px 15px -3px");
    for (const property of PAINT) expect.soft(css($("card"), property), property).toBe(css($("reference"), property));
    expect(css($("card"), "background-color")).not.toBe("rgb(255, 255, 255)");
  });

  // D1: a surface owns box-shadow whole, Tailwind's ring and inset layers too.
  // A focus or selection ring on a surface is an outline, which it paints with the accent.
  test("ring-*, inset-ring-*, ring-offset-* and inset-shadow-* on a surface: still the surface's shadow", () => {
    dim(50);
    const classes = [
      "inset-shadow-sm",
      "inset-shadow-[0_0_0_9px_red]",
      "ring-2 ring-red-500",
      "inset-ring-2 inset-ring-red-500",
      "ring-2 ring-offset-4 ring-offset-red-500",
      "shadow-lg inset-shadow-sm ring-2 inset-ring-2",
    ];
    const $ = mount(`
      <div id="reference" data-surface="raised" class="border p-4">Card</div>
      ${classes.map((names, index) => `<div id="card-${index}" data-surface="raised" class="border p-4 ${names}">Card</div><div id="control-${index}" class="border p-4 ${names}">The classes alone</div>`).join("")}`);
    for (const [index, names] of classes.entries()) {
      expect.soft(css($(`control-${index}`), "box-shadow"), `${names}: the classes exist`).not.toBe("none");
      expect.soft(css($(`card-${index}`), "box-shadow"), names).toBe(css($("reference"), "box-shadow"));
    }
  });

  test('data-corner="1" with rounded-lg rounded-t-none: the corner\'s radius on all four corners', () => {
    const $ = mount(`
      <div id="shape" data-corner="1" class="rounded-lg rounded-t-none p-4">Shape</div>
      <div id="control" class="rounded-lg rounded-t-none p-4">The classes alone</div>`);
    expect(css($("control"), "border-top-left-radius")).toBe("0px");
    expect(css($("control"), "border-bottom-left-radius")).toBe("8px");
    for (const corner of ["top-left", "top-right", "bottom-right", "bottom-left"]) {
      expect.soft(css($("shape"), `border-${corner}-radius`), corner).toBe("12px");
    }
  });

  test('data-text="caption" with text-lg leading-loose tracking-wide: the role\'s size, line height and letter spacing', () => {
    const $ = mount(`
      <p id="reference" data-text="caption">Updated now</p>
      <p id="text" data-text="caption" class="text-lg leading-loose tracking-wide">Updated now</p>
      <p id="control" class="text-lg leading-loose tracking-wide">The classes alone</p>`);
    expect(css($("control"), "font-size")).toBe("18px");
    expect(css($("control"), "letter-spacing")).not.toBe("normal");
    for (const property of ["font-size", "line-height", "letter-spacing"]) {
      expect.soft(css($("text"), property), property).toBe(css($("reference"), property));
    }
    // 14px over the hierarchy once, rounded.
    expect(css($("text"), "font-size")).toBe("12px");
  });

  test('data-color="red" with text-blue-500: red, at any dimmer', () => {
    for (const dimmer of DIMMERS) {
      dim(dimmer);
      const $ = mount(`
        <a id="reference" data-color="red">Delete</a>
        <a id="link" data-color="red" class="text-blue-500">Delete</a>
        <a id="control" class="text-blue-500">The class alone</a>`);
      expect(hueDistance(hue(color($("control"))), 260)).toBeLessThan(5);
      expect.soft(css($("link"), "color"), `dimmer ${dimmer}`).toBe(css($("reference"), "color"));
      expectColoredInk(color($("link")), color(document.body, "background-color"), 25, `dimmer ${dimmer}: ${css($("link"), "color")} on the page`);
    }
  });

  test("bg-red-500! on a surface: still the surface (Tailwind's important flag: important.test.ts)", () => {
    dim(50);
    const $ = mount(`
      <div id="reference" data-surface="raised" class="border p-4">Card</div>
      <div id="card" data-surface="raised" class="border p-4 bg-red-500! text-blue-500! border-red-500! shadow-lg!">Card</div>
      <div id="control" class="border p-4 bg-red-500! text-blue-500! border-red-500! shadow-lg!">The classes alone</div>`);
    expect(hueDistance(hue(color($("control"), "background-color")), 25)).toBeLessThan(2);
    for (const property of PAINT) expect.soft(css($("card"), property), property).toBe(css($("reference"), property));
  });

  test("hover:bg-gray-100 and dark:bg-black on a surface: still the surface, in any state", async () => {
    const $ = mount(`
      <div id="reference" data-surface="raised" class="border p-4">Card</div>
      <div id="card" data-surface="raised" class="border p-4 hover:bg-gray-100 dark:bg-black">Card</div>
      <div id="control" class="border p-4 hover:bg-gray-100 dark:bg-black">The classes alone</div>`);
    const same = (state: string) => {
      for (const property of PAINT) expect.soft(css($("card"), property), `${state}: ${property}`).toBe(css($("reference"), property));
    };
    same("at rest");
    await hover($("card"));
    same("hovered");
    await hover($("control"));
    expect(css($("control"), "background-color"), "the class exists").not.toBe("rgba(0, 0, 0, 0)");
    await rest();
    await emulate({ colorScheme: "dark" });
    same("on a dark system");
    expect(css($("control"), "background-color"), "the class exists").toBe("rgb(0, 0, 0)");
    expect(css($("card"), "background-color")).not.toBe("rgb(0, 0, 0)");
  });

  test("unlayered third-party CSS, even with !important: loses to the attribute", () => {
    addStyle(`
      .third-party {
        background-color: rgb(255 0 0) !important;
        color: rgb(0 0 255) !important;
        border-color: rgb(0 255 0) !important;
        box-shadow: 0 0 0 9px rgb(255 0 0) !important;
        border-radius: 0 !important;
        font-size: 30px !important;
        line-height: 50px !important;
        letter-spacing: 9px !important;
        font-weight: 900 !important;
        accent-color: rgb(0 255 0) !important;
      }`);
    const $ = mount(`
      <div id="reference" data-surface="raised" data-corner="1" data-text="heading" class="border p-4">Card</div>
      <div id="card" data-surface="raised" data-corner="1" data-text="heading" class="third-party border p-4">Card</div>
      <span id="reference-mark" data-color="red">Failed</span>
      <span id="mark" data-color="red" class="third-party">Failed</span>
      <div id="control" class="third-party">The CSS alone</div>`);
    expect(css($("control"), "background-color")).toBe("rgb(255, 0, 0)");
    const owned = [...PAINT, "border-top-left-radius", "font-size", "line-height", "letter-spacing", "font-weight"];
    for (const property of owned) expect.soft(css($("card"), property), property).toBe(css($("reference"), property));
    for (const property of ["color", "accent-color"]) {
      expect.soft(css($("mark"), property), `data-color off a surface: ${property}`).toBe(css($("reference-mark"), property));
    }
  });

  test('style="background: red": loses; only a style with !important wins', () => {
    dim(50);
    const $ = mount(`
      <div id="reference" data-surface="raised" class="p-4">Card</div>
      <div id="inline" data-surface="raised" class="p-4" style="background: red">Card</div>
      <div id="important" data-surface="raised" class="p-4" style="background-color: red !important">Card</div>`);
    expect.soft(css($("inline"), "background-color")).toBe(css($("reference"), "background-color"));
    expect(css($("important"), "background-color")).toBe("rgb(255, 0, 0)");
  });

  test("p-4 flex gap-2 opacity-50 font-mono uppercase tabular-nums on an element with attributes: applied, no attribute owns them", () => {
    const $ = mount(`
      <div id="element" data-surface="raised" data-color="accent" data-corner="1" data-text="body" data-density="same"
           class="p-4 flex gap-2 opacity-50 font-mono uppercase tabular-nums"><span>12</span><span>34</span></div>`);
    const element = $("element");
    expect.soft(css(element, "padding-top")).toBe("16px");
    expect.soft(css(element, "display")).toBe("flex");
    expect.soft(css(element, "column-gap")).toBe("8px");
    expect.soft(css(element, "opacity")).toBe("0.5");
    expect.soft(css(element, "font-family")).toMatch(/mono/i);
    expect.soft(css(element, "text-transform")).toBe("uppercase");
    expect.soft(css(element, "font-variant-numeric")).toBe("tabular-nums");
  });

  test("data-density owns nothing: the text classes around a region still apply in it, only rescaled", () => {
    const $ = mount(`
      <div class="text-3xl leading-loose tracking-widest">
        <div id="plain">plain</div>
        <div id="same" data-density="same">same</div>
        <div id="tight" data-density="tight">tight</div>
      </div>
      <div id="own" data-density="tight" class="text-[20px] leading-[30px] tracking-[3px]">own classes</div>`);
    const text = (element: Element) => ["font-size", "line-height", "letter-spacing"].map((property) => css(element, property));
    expect.soft(text($("plain")), "the classes, outside any region").toEqual(["30px", "60px", "3px"]);
    expect.soft(text($("same")), "same: as if it had no attribute").toEqual(text($("plain")));
    // Text follows density by its square root. Text a class sized keeps its
    // distance from the role around the region (30px is 16px over the body's
    // 14px), rescaled, on the role there (13px in a tight region): 13 + 16 × √0.8.
    expect.soft(number($("tight"), "font-size"), "tight: the class's size, rescaled").toBeCloseTo(13 + 16 * Math.sqrt(0.8), 2);
    expect.soft(number($("tight"), "line-height"), "tight: the class's leading, a ratio of the size").toBeCloseTo(number($("tight"), "font-size") * 2, 3);
    expect(text($("own")), "classes on the region itself").toEqual(["20px", "30px", "3px"]);
  });

  test("border-2 on a surface: 2px, with the surface's line", () => {
    const $ = mount(`
      <div id="reference" data-surface="raised" class="border p-4">Card</div>
      <div id="card" data-surface="raised" class="border-2 p-4">Card</div>`);
    expect.soft(css($("card"), "border-top-width")).toBe("2px");
    expect.soft(css($("card"), "border-top-style")).toBe("solid");
    expect.soft(css($("card"), "border-top-color")).toBe(css($("reference"), "border-top-color"));
    // The surface's hairline: its ink at 11%.
    expect(color($("card"), "border-top-color").alpha).toBeCloseTo(0.11, 2);
  });

  test("bg-[url(…)] on a surface: the image stays; the background color is the surface's", () => {
    dim(50);
    const $ = mount(`
      <div id="reference" data-surface="raised" class="p-4">Hero</div>
      <div id="hero" data-surface="raised" class="p-4 bg-[url(/surfacent-test-pixel.svg)]">Hero</div>`);
    expect.soft(css($("hero"), "background-image")).toMatch(/^url\(".*surfacent-test-pixel\.svg"\)$/);
    expect(css($("hero"), "background-color")).toBe(css($("reference"), "background-color"));
  });

  test("font-medium on body or caption: stays, only titles own the weight", () => {
    const $ = mount(`
      <p id="body" data-text="body" class="font-medium">Label</p>
      <p id="caption" data-text="caption" class="font-medium">Hint</p>
      <h2 id="heading" data-text="heading" class="font-medium">Title</h2>`);
    expect.soft(css($("body"), "font-weight")).toBe("500");
    expect.soft(css($("caption"), "font-weight")).toBe("500");
    expect(css($("heading"), "font-weight")).toBe("600");
  });

  // N1: a title declares its weight only where it applies, and nothing else
  // declares one, so a <b>'s bold, an inline style, unlayered CSS and the weight
  // around apply as without the attribute. Titles are whole words, never part
  // of a group's name.
  test("only titles own the weight: a role that isn't one, in any situation, declares none", async () => {
    addStyle(".light-x { font-weight: 300; }");
    await page.viewport(NARROW, 600);
    const $ = mount(`
      <div class="font-normal">
        <b id="bold" data-text="caption hover:heading">Bold</b>
        <strong id="strong" data-text="body md:title">Strong</strong>
        <p id="inline" data-text="caption hover:heading" style="font-weight: 300">Inline</p>
        <p id="unlayered" data-text="caption hover:heading" class="light-x">Unlayered</p>
        <b id="group" data-text="caption group-hover/title:body">Group</b>
        <h3 data-text="heading">Title
          <span id="in-title" data-text="caption" style="font-weight: 300">caption</span>
          <b id="bold-in-title" data-text="caption">bold caption</b>
          <b id="plain-bold">plain bold</b>
        </h3>
      </div>`);
    expect.soft(css($("bold"), "font-weight"), "a <b>, caption at rest: its bold").toBe("700");
    expect.soft(css($("strong"), "font-weight"), "a <strong>, body below md: its bold").toBe("700");
    expect.soft(css($("inline"), "font-weight"), "caption at rest: its inline style").toBe("300");
    expect.soft(css($("unlayered"), "font-weight"), "caption at rest: unlayered CSS").toBe("300");
    expect.soft(css($("group"), "font-weight"), "a group named title is no title").toBe("700");
    expect.soft(css($("in-title"), "font-weight"), "a caption in a heading: its inline style").toBe("300");
    expect.soft(css($("plain-bold"), "font-weight"), "a plain <b> in a heading: bolder than 600").toBe("900");
    expect.soft(css($("bold-in-title"), "font-weight"), "a caption <b> in a heading: bolder too").toBe("900");
    await hover($("bold"));
    expect.soft(css($("bold"), "font-weight"), "the <b>, hovered: the heading's").toBe("600");
    await page.viewport(WIDE, 600);
    expect(css($("strong"), "font-weight"), "the <strong>, from md: the title's").toBe("600");
  });

  test('data-surface and data-text="muted" on the same element: that surface\'s ink, muted', () => {
    // The page just below the light threshold (tone 0.55, light ink) and a
    // raised surface just above it (0.58, dark ink): the page's muted ink and
    // the surface's differ.
    dim(47.5);
    const $ = mount(`
      <div id="full" data-surface="raised" class="p-4">Text</div>
      <div id="muted" data-surface="raised" data-text="muted" class="p-4">Text</div>`);
    const full = color($("full"));
    const muted = color($("muted"));
    expect.soft(muted.alpha, "muted is 70% of the full ink").toBeCloseTo(0.7, 2);
    expect.soft(muted.l, `the surface's ink (${css($("full"), "color")}), not the page's (${css(document.body, "color")})`).toBeCloseTo(full.l, 2);
    expect(Math.abs(muted.l - color(document.body).l)).toBeGreaterThan(0.3);
  });

  test('a child with data-color="red" inside a surface: red, the attribute wins only on its own element, in any surface at any dimmer', () => {
    const parents = {
      raised: 'data-surface="raised"',
      sunken: 'data-surface="sunken"',
      "raised accent": 'data-surface="raised" data-color="accent"',
      "flat accent": 'data-surface="flat" data-color="accent"',
      "raised blue": 'data-surface="raised" data-color="blue"',
      "flat green": 'data-surface="flat" data-color="green"',
    };
    for (const dimmer of DIMMERS) {
      dim(dimmer);
      const $ = mount(
        Object.entries(parents)
          .map(([name, attributes], index) => `<div id="parent-${index}" ${attributes} class="p-4"><span id="child-${index}" data-color="red">Failed (${name})</span></div>`)
          .join(""),
      );
      for (const [index, name] of Object.keys(parents).entries()) {
        const child = $(`child-${index}`);
        const parent = $(`parent-${index}`);
        const at = `dimmer ${dimmer}, in ${name}: ${css(child, "color")} on ${css(parent, "background-color")}`;
        expectColoredInk(color(child), color(parent, "background-color"), 25, at);
      }
    }
  });

  test("border-red-500 on an element without data-surface: red, the automatic line is only the default", () => {
    const $ = mount(`<div data-surface="raised" class="p-4"><div id="box" class="border border-red-500 p-2">Box</div></div>`);
    const line = color($("box"), "border-top-color");
    // Tailwind's red-500: oklch(63.7% 0.237 25.331).
    expect.soft(chroma(line)).toBeGreaterThan(0.2);
    expect(hueDistance(hue(line), 25.331)).toBeLessThan(1);
  });
});

// API-DRAFT.md, "Casos que precisam funcionar" › "Strict e lint", with a CSS
// that turns strict on: Tailwind's scales the attributes replace (colors,
// radii, text sizes, shadows) are gone; what isn't on a scale stays. The lint
// rows are the node tests': engine.test.ts (the diagnostics), vite.test.ts (the
// dev server and the build) and packages/mcp/test/lint.test.ts (`surfacent lint`).

import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { css, hover, mount, number, styleRules, visibleShadows, WIDE } from "./helpers.ts";
import "./fixtures/strict.css";

/** The page's rules for a class. */
const rulesFor = (name: string) => styleRules().filter((rule) => rule.selectorText === `.${CSS.escape(name)}`);

describe("Strict e lint", () => {
  test("strict: 1: bg-red-500, rounded-lg, text-sm and shadow-md generate nothing", () => {
    expect(css(document.documentElement, "--config-strict"), "this page's CSS is strict").toBe("1");
    const $ = mount(`
      <div id="element" class="bg-red-500 rounded-lg text-sm shadow-md p-4">Classes</div>
      <div id="reference" class="p-4">No classes</div>`);
    for (const name of ["bg-red-500", "rounded-lg", "text-sm", "shadow-md"]) expect.soft(rulesFor(name), `.${name}`).toEqual([]);
    expect.soft(css($("element"), "background-color")).toBe("rgba(0, 0, 0, 0)");
    expect.soft(css($("element"), "border-top-left-radius")).toBe("0px");
    expect.soft(css($("element"), "font-size")).toBe(css($("reference"), "font-size"));
    expect(visibleShadows($("element"))).toEqual([]);
  });

  test("strict: 1: bg-transparent, bg-current, rounded-none, rounded-full and shadow-none still work", () => {
    const names = ["bg-transparent", "bg-current", "rounded-none", "rounded-full", "shadow-none"];
    for (const name of names) expect.soft(rulesFor(name).length, `.${name}`).toBeGreaterThan(0);
    // Each over a base it overrides (arbitrary values, on no scale), which would show without it.
    const BASE = "bg-[#123456] rounded-[10px] shadow-[0_0_0_3px_rgb(255,0,0)]";
    const $ = mount(`
      <div id="base" class="${BASE} p-4">Base</div>
      <div id="transparent" data-kept class="${BASE} data-kept:bg-transparent p-4">Transparent</div>
      <div id="current" data-kept class="${BASE} data-kept:bg-current p-4" style="color: rgb(1, 2, 3)">Current</div>
      <div id="none" data-kept class="${BASE} data-kept:rounded-none p-4">None</div>
      <div id="full" data-kept class="${BASE} data-kept:rounded-full size-10"></div>
      <div id="flat" data-kept class="${BASE} data-kept:shadow-none p-4">Flat</div>`);
    expect(css($("base"), "background-color"), "the base's fill").toBe("rgb(18, 52, 86)");
    expect(css($("base"), "border-top-left-radius"), "the base's corners").toBe("10px");
    expect(visibleShadows($("base")), "the base's shadow").not.toEqual([]);
    expect.soft(css($("transparent"), "background-color")).toBe("rgba(0, 0, 0, 0)");
    expect.soft(css($("current"), "background-color")).toBe("rgb(1, 2, 3)");
    expect.soft(css($("none"), "border-top-left-radius")).toBe("0px");
    expect.soft(number($("full"), "border-top-left-radius")).toBeGreaterThan(1000);
    expect(visibleShadows($("flat"))).toEqual([]);
  });

  test.todo("each row of the lint table: the error, with file and line (node: engine.test.ts, vite.test.ts and packages/mcp/test/lint.test.ts)");

  test("md:aria-[current=page]:group-hover/nav:raised: applies with all three (that it raises no warning is the lint's: node tests)", async () => {
    const $ = mount(`
      <nav class="group/nav flex gap-2 p-2">
        <a id="current" href="#a" aria-current="page" data-surface="md:aria-[current=page]:group-hover/nav:raised" class="p-2">Projects</a>
        <a id="other" href="#b" data-surface="md:aria-[current=page]:group-hover/nav:raised" class="p-2">Billing</a>
      </nav>`);
    const position = (id: string) => number($(id), "--_surface-position");
    await page.viewport(WIDE, 600);
    expect.soft(position("current"), "md and current, the nav not hovered").toBe(0);
    await hover($("other"));
    expect.soft(position("current"), "md, current, the nav hovered").toBe(1);
    expect.soft(position("other"), "md, the nav hovered, not current").toBe(0);
    await page.viewport(700, 600);
    await hover($("other"));
    expect(position("current"), "current, the nav hovered, below md").toBe(0);
  });

  test.todo("a variant from a JS plugin (addVariant): a warning of an unknown variant, without breaking the build (node: engine.test.ts, which finds the engine compiles it instead)");
});

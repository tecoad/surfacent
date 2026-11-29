// API-DRAFT.md, "O atributo vence", second half of "bg-red-500!, ou o Tailwind
// com important, num surface": with Tailwind's `important` flag every utility
// is !important, and the attribute still wins on what it owns.

import { describe, expect, test } from "vitest";
import { color, css, dim, hue, hueDistance, mount, styleRules } from "./helpers.ts";
import "./fixtures/important.css";

describe("O atributo vence", () => {
  test("Tailwind with important, on a surface: still the surface", () => {
    dim(50);
    const $ = mount(`
      <div id="control" class="bg-red-500 p-4">The class alone</div>
      <div id="reference" data-surface="raised" data-corner="1" data-text="caption" class="border p-4">Card</div>
      <div id="card" data-surface="raised" data-corner="1" data-text="caption" class="border p-4 bg-red-500 text-blue-500 border-red-500 shadow-lg rounded-lg text-lg leading-loose tracking-wide">Card</div>`);
    // The flag is on: the class is !important and paints without the attribute.
    const rule = styleRules().find((entry) => entry.selectorText === ".bg-red-500");
    expect(rule?.style.getPropertyPriority("background-color")).toBe("important");
    expect(hueDistance(hue(color($("control"), "background-color")), 25)).toBeLessThan(2);
    const owned = ["background-color", "color", "border-top-color", "box-shadow", "border-top-left-radius", "font-size", "line-height", "letter-spacing"];
    for (const property of owned) expect.soft(css($("card"), property), property).toBe(css($("reference"), property));
  });
});

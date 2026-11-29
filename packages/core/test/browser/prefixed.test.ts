// API-DRAFT.md, "Prefixos no atributo" › "Projeto com prefix(tw)": the classes
// take the project's prefix (tw:p-4), the attribute's prefixes don't.

import { describe, expect, test } from "vitest";
import { css, dim, hover, levels, mount, number, SETTINGS, tone } from "./helpers.ts";
import "./fixtures/prefixed.css";

describe("Prefixos no atributo", () => {
  test("a project with prefix(tw): the attribute takes hover:, without tw:", async () => {
    dim(50);
    const $ = mount(`<button id="button" data-surface="raised hover:up" class="tw:p-4 p-8">Publish</button>`);
    // The prefix is on: tw:p-4 pads, the unprefixed p-8 does nothing.
    expect(css($("button"), "padding-top")).toBe("16px");
    const resting = tone($("button"));
    await hover($("button"));
    expect(levels(resting, tone($("button")))).toBeCloseTo(SETTINGS.share, 3);
  });

  // Beyond the row's own expectation, in the same project: the attributes that
  // read Tailwind's spacing, which a prefixed Tailwind names --tw-spacing.
  // Density reads it through Tailwind's --theme() and writes it under the
  // name `prefix: tw` in the @plugin block gives; the corners' padding hooks
  // read it through Tailwind's --spacing().
  test("a project with prefix(tw): density and concentric corners read its spacing too", () => {
    const $ = mount(`
      <div id="toolbar" data-density="tight" class="tw:p-4">Toolbar</div>
      <article data-corner="1" class="tw:p-1"><div id="image" data-corner="concentric" class="tw:p-2">Image</div></article>`);
    expect.soft(number($("toolbar"), "padding-top"), "tight with tw:p-4: 16px × 0.8").toBeCloseTo(12.8, 2);
    expect(number($("image"), "border-top-left-radius"), "concentric in a tw:p-1 shape: 12 − 4").toBeCloseTo(8, 2);
  });
});

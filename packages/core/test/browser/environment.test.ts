// API-DRAFT.md, "Casos que precisam funcionar" › "Ferramentas e ambiente", the
// rows a browser test can judge. The others are node tests: a page rendered on
// the server and a dark system, both without JS, a value written while the dev
// server runs and the plugin turned off mid-migration in ../environment.test.ts,
// the CSS size in ../size.test.ts. The toolbar's preview of a prefix the code
// doesn't have is in toolbar.test.ts, through the toolbar's own code.

import { describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { getAspect, withRest } from "../../src/index.ts";
import { castOffset, color, css, dim, emulate, ground, levels, mount, NARROW, number, SETTINGS, tone, WIDE } from "./helpers.ts";
import "./fixtures/main.css";

/** Whether an element shows apart from the page: a fill of its own, a border or an outline. */
function distinguishable(element: Element): string | null {
  const own = css(element, "background-color");
  if (own !== css(document.body, "background-color")) return `fill ${own}`;
  for (const side of ["top", "right", "bottom", "left"]) {
    if (number(element, `border-${side}-width`) > 0 && css(element, `border-${side}-style`) !== "none") return `border-${side}`;
  }
  if (number(element, "outline-width") > 0 && css(element, "outline-style") !== "none") return "outline";
  return null;
}

describe("Ferramentas e ambiente", () => {
  test("the toolbar switching the rest of flat md:sunken to raised: writes raised md:sunken, the prefixes stay", async () => {
    const surface = getAspect("surface");
    if (!surface) throw new Error("no surface aspect");
    const written = withRest(surface, "flat md:sunken", "raised");
    expect(written).toBe("raised md:sunken");
    const $ = mount(`<div id="panel" class="p-4">Panel</div>`);
    $("panel").setAttribute("data-surface", written ?? "");
    await page.viewport(NARROW, 600);
    expect.soft(number($("panel"), "--_surface-dz-rest"), "below md: raised").toBe(1);
    await page.viewport(WIDE, 600);
    expect(number($("panel"), "--_surface-dz-rest"), "from md: sunken").toBe(-1);
  });

  test("a dark system: the page opens dark, from the CSS alone", async () => {
    await emulate({ colorScheme: "dark" });
    expect.soft(css(document.documentElement, "color-scheme")).toBe("dark");
    expect.soft(ground(), "the darkest ground").toBeCloseTo(SETTINGS.groundMin, 3);
    expect(color(document.body, "background-color").l).toBeCloseTo(SETTINGS.groundMin, 2);
  });

  test("forced-colors: the surfaces stay distinguishable", async () => {
    await emulate({ forcedColors: "active" });
    expect(matchMedia("(forced-colors: active)").matches).toBe(true);
    const $ = mount(`
      <article id="raised" data-surface="raised" class="p-4">A card</article>
      <input id="sunken" data-surface="sunken" class="h-(--density-control) px-(--density-inset)" placeholder="A field">
      <div id="flat" data-surface="flat" class="p-4">A row</div>`);
    for (const id of ["raised", "sunken", "flat"]) {
      const element = $(id);
      expect
        .soft(distinguishable(element), `${id}: fill ${css(element, "background-color")}, border ${css(element, "border-top-width")} ${css(element, "border-top-style")}, outline ${css(element, "outline-style")}, shadow ${css(element, "box-shadow")}`)
        .not.toBeNull();
    }
    expect(levels(ground(), tone($("raised"))), "the levels are still computed").toBeCloseTo(1, 3);
  });

  test("forced-colors: a focused surface keeps an edge, its own focus style taking the outline away or not", async () => {
    await emulate({ forcedColors: "active" });
    const $ = mount(`
      <input id="field" data-surface="sunken focus:up" class="h-(--density-control) px-(--density-inset) outline-none" placeholder="Your name">
      <button id="button" data-surface="raised hover:up active:down" class="p-4 focus-visible:outline-none focus-visible:ring-2">Save</button>`);
    const edge = (element: Element) =>
      `outline ${css(element, "outline-width")} ${css(element, "outline-style")}, border ${css(element, "border-top-width")}, fill ${css(element, "background-color")}, shadow ${css(element, "box-shadow")}`;
    $("field").focus();
    expect.soft($("field").matches(":focus-visible"), "the field has focus").toBe(true);
    expect.soft(distinguishable($("field")), `the focused field: ${edge($("field"))}`).not.toBeNull();
    await userEvent.tab();
    expect.soft($("button").matches(":focus-visible"), "the button has keyboard focus").toBe(true);
    expect(distinguishable($("button")), `the focused button: ${edge($("button"))}`).not.toBeNull();
  });

  // Decision 5: a menu goes where its opener is (libraries take a `container`),
  // or, portaled to <body>, takes a step more. Either way it sits a level above
  // the dialog: a tone of its own, or, where the tones stop at white, a longer
  // shadow. Raised on <body> as it is, it would be the dialog's twin.
  test("a menu in a portal opened from a dialog: distinguishable from the dialog, portaled into it or one step higher on the page", () => {
    for (const dimmer of [0, 50, 100]) {
      dim(dimmer);
      const $ = mount(`
        <div id="dialog" role="dialog" data-surface="raised" data-corner="1" class="p-6">
          Rename the project
          <div id="inside" role="menu" data-surface="raised" data-corner="concentric" class="p-1">Portaled into the dialog</div>
        </div>
        <div id="outside" role="menu" data-surface="raised-2" data-corner="1" class="p-1">Portaled to the page, a step more</div>
        <div id="twin" role="menu" data-surface="raised" data-corner="1" class="p-1">Portaled to the page as it is</div>`);
      const dialog = $("dialog");
      for (const id of ["inside", "outside"]) {
        const menu = $(id);
        const at = `dimmer ${dimmer}, ${id}`;
        expect.soft(number(menu, "--_surface-z") - number(dialog, "--_surface-z"), `${at}: a level above the dialog`).toBeCloseTo(1, 3);
        const apart = tone(menu) > tone(dialog) + 0.001 || castOffset(menu) > castOffset(dialog);
        expect.soft(apart, `${at}: a lighter tone (${tone(menu)} over ${tone(dialog)}) or a longer shadow (${castOffset(menu)}px over ${castOffset(dialog)}px)`).toBe(true);
      }
      expect.soft(css($("twin"), "background-color"), `dimmer ${dimmer}: raised on the page is the dialog's fill`).toBe(css(dialog, "background-color"));
      expect(css($("twin"), "box-shadow"), `dimmer ${dimmer}: and its shadow`).toBe(css(dialog, "box-shadow"));
    }
  });
});

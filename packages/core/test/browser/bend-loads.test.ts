// `import "surfacent/material"`, as an app has it: next to nothing until a sheet
// on the page bends, and then what draws it, by itself.

import { afterAll, expect, test } from "vitest";
import "../../../material/src/index.ts";
import { mount, resetPage } from "./helpers.ts";
import "./fixtures/main.css";

/** Whether the browser asked for what draws the sheets. */
const loaded = () => performance.getEntriesByType("resource").some(({ name }) => new URL(name).pathname.endsWith("/material/src/engine.ts"));
/** Long enough for it to have looked at the page: it waits half a second at most for the browser to be idle. */
const looked = () => new Promise((resolve) => setTimeout(resolve, 700));

afterAll(resetPage);

test("nothing more loads for glass that doesn't bend, and the first sheet that does is drawn", async () => {
  const $ = mount(`<div id="sheet" data-surface="raised" data-material="glass" class="h-24">Glass</div><div data-surface="raised" class="h-24">Solid</div>`);
  await looked();
  expect.soft(loaded(), "glass, which only CSS draws").toBe(false);
  $("sheet").setAttribute("data-material", "ice");
  await expect.poll(() => $("sheet").hasAttribute("data-surfacent-drawn"), { message: "ice, which bends", timeout: 5000 }).toBe(true);
  expect(loaded()).toBe(true);
});

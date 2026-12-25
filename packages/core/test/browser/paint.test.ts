// `--config-paint` on <html>: at 0 the page is a wireframe of itself, every
// attribute kept. Surfaces, colors and corners paint nothing; text keeps its
// roles and inks, legible on the ground that shows behind it, at any dimmer.
// At 1 everything paints again, easing.

import { describe, expect, test } from "vitest";
import { chroma, color, configure, contrast, css, dim, hover, mount, number, readColor, visibleShadows } from "./helpers.ts";
import "./fixtures/main.css";

/** A card with what paints in it: a nested accent surface, a deep well, colored text, a ghost, muted text and a line. */
const BOARD = `
  <div id="card" data-surface="raised" data-corner="1" class="p-4 border-b">
    <p id="text">Body text</p>
    <p id="muted" data-text="caption-muted">Muted caption</p>
    <span id="red" data-color="red">Red text</span>
    <div id="accent" data-surface="raised" data-color="accent" data-corner="concentric" class="p-2"><span id="on-accent">On accent</span></div>
    <div id="well" data-surface="sunken-2" class="p-2"><span id="in-well">In a well</span></div>
    <button id="ghost" data-surface="hover:up active:down" data-color="red-tint" class="p-2">Ghost</button>
  </div>`;

const unpainted = (element: Element) => color(element, "background-color").alpha < 0.001;

describe("Paint", () => {
  test("at 0, nothing paints: no fill, line, shadow, color or radius, and every attribute stays", () => {
    const $ = mount(BOARD);
    configure("--config-paint", "0");
    for (const id of ["card", "accent", "well"]) {
      expect.soft(unpainted($(id)), `${id}: no fill`).toBe(true);
      expect.soft(visibleShadows($(id)), `${id}: no line or shadow`).toEqual([]);
    }
    expect.soft(css($("card"), "border-top-left-radius"), "the card is square").toBe("0px");
    expect.soft(css($("accent"), "border-top-left-radius"), "and so is the shape inside it").toBe("0px");
    expect.soft(chroma(color($("red"))), "colored text is the neutral").toBeLessThan(0.03);
    expect.soft($("card").getAttribute("data-surface"), "the attributes stay").toBe("raised");
  });

  test("at 0, text keeps its floors on the ground behind it, at every dimmer", () => {
    const $ = mount(BOARD);
    configure("--config-paint", "0");
    for (const dimmer of [0, 25, 50, 75, 100]) {
      dim(dimmer);
      const ground = color(document.body, "background-color");
      for (const id of ["text", "red", "on-accent", "in-well", "ghost"]) {
        expect.soft(contrast(color($(id)), ground), `${id} at dimmer ${dimmer}`).toBeGreaterThanOrEqual(4.5);
      }
      expect.soft(contrast(color($("muted")), ground), `muted at dimmer ${dimmer}`).toBeGreaterThanOrEqual(3);
    }
  });

  test("at 0, a move moves nothing: a hovered ghost stays without paint", async () => {
    const $ = mount(BOARD);
    configure("--config-paint", "0");
    await hover($("ghost"));
    expect(unpainted($("ghost"))).toBe(true);
    expect(visibleShadows($("ghost"))).toEqual([]);
  });

  test("back at 1, everything paints again, easing", () => {
    const $ = mount(BOARD);
    configure("--config-paint", "0");
    expect(unpainted($("card"))).toBe(true);
    configure("--config-paint", "1");
    // The first read starts the transitions, so the fill is still where it was: it eases in.
    expect(readColor(getComputedStyle($("card")).backgroundColor).alpha, "the fill eases in from none").toBeLessThan(0.5);
    expect(document.getAnimations().length, "the paint eases back").toBeGreaterThan(0);
    expect.soft(unpainted($("card")), "the card's fill").toBe(false);
    expect.soft(visibleShadows($("card")), "its line and shadow").not.toEqual([]);
    expect.soft(number($("card"), "border-top-left-radius"), "its radius").toBeGreaterThan(0);
    expect.soft(chroma(color($("red"))), "the red").toBeGreaterThan(0.05);
  });
});

// The light: its direction, its distance and its strength, which the toolbar
// edits as one. surface-light turns where the light comes from, and every
// layer of a surface follows it: the edge facing it is lit, what a raised
// surface casts falls away from it, and in a recess the shade sits under the
// edge facing it and the lit lip across. What a raised surface casts is five
// layers, as Beautiful Shadows layers it: each further (by the square of its
// place), softer and fainter than the last. surface-shadow-distance is how far
// the farthest falls per level, and the blur follows it; surface-shadow is how
// dark they are.

import { describe, expect, test } from "vitest";
import { configure, dim, mount, press, release, settle, shadows } from "./helpers.ts";
import "./fixtures/main.css";

/** Where shadows fall with the light at `degrees`: away from it, on the screen (y down). */
const away = (degrees: number) => ({ x: -Math.cos((degrees * Math.PI) / 180), y: Math.sin((degrees * Math.PI) / 180) });

/** What a surface casts, nearest first: the layers outside its box but its contact shadow, the one tucked in. */
const casts = (element: Element) =>
  shadows(element)
    .filter((layer) => !layer.inset && layer.spread === 0)
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
/** Its farthest layer. */
const cast = (element: Element) => casts(element).at(-1)!;

/** A white line drawn inside the box, offset to one side: a lit edge, or a recess's lip. */
const litEdge = (element: Element) =>
  shadows(element).find((layer) => layer.inset && layer.blur === 0 && layer.spread === 0 && Math.hypot(layer.x, layer.y) > 0.5 && layer.color.l > 0.9);

describe("The light's direction", () => {
  for (const degrees of [90, 0, 180, 270, 45]) {
    test(`with the light at ${degrees}°, a raised card's lit edge faces it and its shadow falls away from it`, () => {
      dim(80);
      configure("--config-surface-light", `${degrees}deg`);
      const $ = mount(`<div id="card" data-surface="raised" class="p-6">Card</div>`);
      settle();
      const direction = away(degrees);
      const shadow = cast($("card"));
      expect.soft(shadow.x, "cast, across").toBeCloseTo(direction.x * 16, 1);
      expect.soft(shadow.y, "cast, down").toBeCloseTo(direction.y * 16, 1);
      const edge = litEdge($("card"));
      expect(edge, "a lit edge").toBeTruthy();
      // An inset line offset away from the light shows on the edge facing it.
      expect.soft(edge!.x, "lit edge, across").toBeCloseTo(direction.x, 1);
      expect.soft(edge!.y, "lit edge, down").toBeCloseTo(direction.y, 1);
    });
  }

  test("in a recess, the shade sits under the edge facing the light, and the lit lip across from it", () => {
    dim(80);
    configure("--config-surface-light", "0deg");
    const $ = mount(`<div id="well" data-surface="sunken" class="p-6">Well</div>`);
    settle();
    const inside = shadows($("well")).filter((layer) => layer.inset);
    const shade = inside.find((layer) => layer.blur === 2 && layer.color.l < 0.1);
    const lip = litEdge($("well"));
    expect(shade, "the shade").toBeTruthy();
    expect(lip, "the lip").toBeTruthy();
    // The light on the right: the shade under the right edge (offset left), the lip on the left one.
    expect.soft(shade!.x).toBeCloseTo(-1, 1);
    expect.soft(shade!.y).toBeCloseTo(0, 1);
    expect.soft(lip!.x).toBeCloseTo(1, 1);
    expect.soft(lip!.y).toBeCloseTo(0, 1);
  });
});

describe("What a raised surface casts", () => {
  test("five layers, each further, softer and fainter than the last: their distances grow by the square of their place", () => {
    dim(80);
    const $ = mount(`<div id="card" data-surface="raised" class="p-6">Card</div>`);
    settle();
    const layers = casts($("card"));
    expect(layers, "five layers").toHaveLength(5);
    // At the default 16px, a level up: the farthest 16px away, the others 1/25, 4/25, 9/25 and 16/25 of it.
    expect.soft(layers.map((layer) => layer.y)).toEqual([0.64, 2.56, 5.76, 10.24, 16].map((y) => expect.closeTo(y, 1)));
    // Their blur grows fast, then levels off: 0.088 to 0.28 of the farthest one's distance.
    expect.soft(layers.map((layer) => layer.blur)).toEqual([1.41, 2.56, 3.46, 4.1, 4.48].map((blur) => expect.closeTo(blur, 1)));
    const alphas = layers.map((layer) => layer.color.alpha);
    expect(alphas.every((alpha, index) => index === 0 || alpha < alphas[index - 1]!), `fainter and fainter: ${alphas.join(", ")}`).toBe(true);
    // In an S: the nearest nearly as dark as the contact shadow, the farthest nearly gone.
    expect.soft(alphas[0]! / alphas[2]!, "the nearest, twice the middle one").toBeCloseTo(1.96, 1);
    expect(alphas[4]! / alphas[0]!, "the farthest, under 2% of the nearest").toBeLessThan(0.02);
  });
});

describe("The light's distance and strength", () => {
  test("its distance sets how far the shadow reaches and how soft it is, per level of height", () => {
    dim(80);
    configure("--config-surface-shadow-distance", "24px");
    const $ = mount(`<div id="card" data-surface="raised" class="p-6">Card <div id="menu" data-surface="raised" class="p-4">Menu</div></div>`);
    settle();
    expect.soft(cast($("card")).y, "one level: 24px down").toBeCloseTo(24, 1);
    expect.soft(cast($("card")).blur, "one level: 0.28 of it soft").toBeCloseTo(6.72, 1);
    expect.soft(cast($("menu")).y, "two levels: 48px down").toBeCloseTo(48, 1);
    expect(cast($("menu")).blur, "two levels: twice as soft").toBeCloseTo(13.44, 1);
  });

  test("a recess's shade follows the light's distance, further and softer the deeper it is", () => {
    dim(80);
    configure("--config-surface-shadow-distance", "32px");
    const $ = mount(`<div id="well" data-surface="sunken" class="p-6">Well</div><div id="deep" data-surface="sunken-2" class="p-6">Deeper</div>`);
    settle();
    const shade = (element: Element) => shadows(element).find((layer) => layer.inset && layer.blur > 0 && layer.color.l < 0.1);
    // A sixteenth of the distance and an eighth of it soft, a level: 1px and 2px at the default 16px.
    expect.soft(shade($("well"))?.y, "one level down: 2px").toBeCloseTo(2, 1);
    expect.soft(shade($("well"))?.blur, "one level down: 4px soft").toBeCloseTo(4, 1);
    expect.soft(shade($("deep"))?.y, "two levels down: 4px").toBeCloseTo(4, 1);
    expect(shade($("deep"))?.blur, "two levels down: 8px soft").toBeCloseTo(8, 1);
  });

  test("its strength sets how dark: twice as dark at 2, none at 0, inside a recess too", () => {
    dim(80);
    const $ = mount(`<div id="card" data-surface="raised" class="p-6">Card</div><div id="well" data-surface="sunken" class="p-6">Well</div>`);
    settle();
    const card = casts($("card")).map((layer) => layer.color.alpha);
    const recess = (element: Element) => shadows(element).filter((layer) => layer.inset && layer.blur === 2).length;
    expect.soft(recess($("well")), "a recess's shade at 1").toBe(1);
    configure("--config-surface-shadow", "2");
    settle();
    expect.soft(casts($("card")).map((layer) => layer.color.alpha), "at 2").toEqual(card.map((alpha) => expect.closeTo(Math.min(1, alpha * 2), 3)));
    configure("--config-surface-shadow", "0");
    settle();
    expect.soft(shadows($("card")).filter((layer) => !layer.inset && layer.color.alpha > 0), "at 0: nothing cast").toEqual([]);
    expect(recess($("well")), "at 0: no shade in the recess").toBe(0);
  });
});

describe("A move's shadows", () => {
  /** The shade inside a recess, under the edge facing the light. */
  const recess = (element: Element) => shadows(element).find((layer) => layer.inset && layer.blur > 0 && layer.color.l < 0.1);
  /** Presses an element, reads it with its transitions landed, and lets go. */
  const pressed = async <T,>(element: Element, read: () => T): Promise<T> => {
    try {
      await press(element);
      settle();
      return read();
    } finally {
      await release();
    }
  };

  test("pushed in, a raised surface casts less and less, then past its parent sinks into a recess as deep as it goes", async () => {
    dim(80);
    const $ = mount(`<button id="press" data-surface="raised active:down" class="p-6">Press</button><button id="through" data-surface="raised active:down-2/100" class="p-6">Through</button>`);
    settle();
    expect.soft(cast($("press")).y, "at rest, a level up: 16px").toBeCloseTo(16, 1);
    const down = await pressed($("press"), () => ({ cast: cast($("press"))?.y, recess: recess($("press")), lit: litEdge($("press")) }));
    expect.soft(down.cast, "pressed, 0.4 of a level up: 6.4px").toBeCloseTo(6.4, 1);
    expect.soft(down.lit, "pressed, still lit").toBeTruthy();
    expect.soft(down.recess, "pressed, still above its parent: no recess").toBeUndefined();
    const through = await pressed($("through"), () => ({ casts: casts($("through")), recess: recess($("through")) }));
    expect.soft(through.casts, "a level below its parent: nothing cast").toEqual([]);
    expect.soft(through.recess?.y, "a level below its parent: 1px").toBeCloseTo(1, 1);
    expect(through.recess?.blur, "a level below its parent: 2px soft").toBeCloseTo(2, 1);
  });

  test("a sunken surface's recess deepens as it sinks and fades as it rises", async () => {
    dim(80);
    const $ = mount(`<button id="well" data-surface="sunken active:down" class="p-6">Well</button><input id="field" data-surface="sunken focus:up" class="p-6">`);
    settle();
    expect.soft(recess($("well"))?.y, "at rest, a level down: 1px").toBeCloseTo(1, 1);
    const deeper = await pressed($("well"), () => recess($("well")));
    expect.soft(deeper?.y, "pressed, 1.6 levels down: 1.6px").toBeCloseTo(1.6, 1);
    expect.soft(deeper?.blur, "pressed: 3.2px soft").toBeCloseTo(3.2, 1);
    $("field").focus();
    settle();
    expect(recess($("field"))?.y, "focused, 0.4 of a level down: 0.4px").toBeCloseTo(0.4, 1);
  });
});

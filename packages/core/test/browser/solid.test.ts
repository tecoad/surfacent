// Text on a solid color is white, or dark on colors an app makes light, and
// nothing the element does changes that: the colors' tone says which one, and
// the fill is only as light as white text keeps 4.5:1 on at its hue, or, with
// dark text, never as dark. At rest it stops a move short of there, so hover
// still lightens it. Neutral surfaces and tints keep the dimmer's tone.

import { describe, expect, test } from "vitest";
import { colorNow, configure, contrast, css, dim, ground, mount, SETTINGS, settle, SHARE, tone } from "./helpers.ts";
import "./fixtures/main.css";

const COLORS = ["accent", "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"];
/** What an element can be at rest and in a state: each position, and every move and position behind a prefix. */
const VALUES = [
  "sunken-3",
  "sunken data-on:up",
  "flat data-on:raised",
  "flat data-on:up-3/100",
  "raised data-on:up",
  "raised data-on:down",
  "raised data-on:raised-3",
  "raised data-on:sunken",
  "raised-3 data-on:up-3/100",
  "ground data-on:up",
];
const WHITE = { l: 1, a: 0, b: 0, alpha: 1 };
const BLACK = { l: 0, a: 0, b: 0, alpha: 1 };
/** A level, in a color's tone (color-step-scale 0.5). */
const LEVEL = SETTINGS.step * 0.5;

/** Every value in these colors, and each inside itself (but ground, the page again there: a raised one). */
function mountAll(colors: string[]): HTMLElement[] {
  mount(
    colors
      .flatMap((color) =>
        VALUES.map((value) => `<div data-surface="${value}" data-color="${color}" class="solid p-1">On the page<div data-surface="${value.replace("ground", "raised")}" class="solid p-1">Nested</div></div>`),
      )
      .join(""),
  );
  return [...document.querySelectorAll<HTMLElement>(".solid")];
}

/** What's wrong with these fills and their text, at rest and in their states: `side`'s text on every one, at 4.5:1. */
function wrong(elements: HTMLElement[], side: "white" | "dark", at: string): string[] {
  const found: string[] = [];
  for (const on of [false, true]) {
    for (const element of elements) element.toggleAttribute("data-on", on);
    settle();
    for (const element of elements) {
      const [fill, text] = [colorNow(element, "background-color"), colorNow(element)];
      const could = contrast(side === "white" ? WHITE : BLACK, fill);
      const has = contrast(text, fill);
      if (text.l > 0.5 === (side === "white") && could >= 4.5 && has >= 4.5) continue;
      found.push(`${at}, ${element.dataset.surface} ${element.dataset.color ?? "nested"}${on ? ", on" : ""}: ${css(element, "color")} on ${css(element, "background-color")}, ${has.toFixed(2)}:1`);
    }
  }
  return found;
}

describe("text on a solid color", () => {
  test("white on every color, at every dimmer, whatever its position and its state", () => {
    const elements = mountAll(COLORS);
    const found: string[] = [];
    for (const dimmer of [0, 25, 45, 50, 75, 100]) {
      dim(dimmer);
      found.push(...wrong(elements, "white", `dimmer ${dimmer}`));
    }
    expect(found).toEqual([]);
  });

  test("white at any accent hue and chroma, up to a tone of 0.7", () => {
    const elements = mountAll(["accent"]);
    const found: string[] = [];
    for (const [chroma, brand] of [
      ["0.05", "0.58"],
      ["0.19", "0.7"],
      ["0.24", "0.55"],
      ["0.37", "0.62"],
    ] as const) {
      configure("--config-color-chroma", chroma);
      configure("--config-color-tone", brand);
      for (let hue = 5; hue < 360; hue += 10) {
        configure("--config-color-accent-hue", String(hue));
        found.push(...wrong(elements, "white", `hue ${hue}, chroma ${chroma}, tone ${brand}`));
      }
    }
    expect(found).toEqual([]);
  });

  test("dark past a tone of 0.7, on every color, whatever its position and its state, also with levels far apart", () => {
    const elements = mountAll(COLORS);
    const found: string[] = [];
    for (const [brand, step] of [
      ["0.701", "0.03"],
      ["0.8", "0.03"],
      ["0.701", "0.15"],
    ] as const) {
      configure("--config-color-tone", brand);
      configure("--config-surface-step", step);
      for (const dimmer of [0, 50, 100]) {
        dim(dimmer);
        found.push(...wrong(elements, "dark", `tone ${brand}, step ${step}, dimmer ${dimmer}`));
      }
    }
    expect(found).toEqual([]);
  });

  test("a darker color is the app's own, a lighter one only as dark as it takes: raised and pointed at, it's as light as white text reads on", () => {
    dim(100);
    const $ = mount(`<div id="flat" data-surface="flat" data-color="blue">Flat</div>
      <div id="raised" data-surface="raised data-on:up" data-color="blue">Raised</div>`);
    configure("--config-color-tone", "0.5");
    expect.soft(tone($("flat")), "tone 0.5, flat on the page").toBeCloseTo(0.5, 4);
    expect.soft(tone($("raised")), "and a level up, raised").toBeCloseTo(0.5 + LEVEL, 4);
    configure("--config-color-tone", "0.65");
    const flat = tone($("flat"));
    const raised = tone($("raised"));
    expect.soft(raised - flat, "tone 0.65: still a level between them").toBeCloseTo(LEVEL, 4);
    $("raised").toggleAttribute("data-on", true);
    expect.soft(tone($("raised")) - raised, "and hover lightens it as far as anywhere").toBeCloseTo(SHARE * LEVEL, 4);
    const could = contrast(WHITE, colorNow($("raised"), "background-color"));
    expect.soft(could, "where white keeps 4.5:1, and little more").toBeGreaterThanOrEqual(4.5);
    expect.soft(could).toBeLessThan(4.8);
  });

  // The numbers AGENTS.md and color-tone's description quote.
  test("the default accent: 0.541 on a flat surface, 0.556 raised and 0.565 while it's pointed at, at every dimmer", () => {
    const $ = mount(`<div id="flat" data-surface="flat" data-color="accent">Flat</div>
      <div id="card" data-surface="raised"><div id="raised" data-surface="raised data-on:up" data-color="accent">Raised</div></div>`);
    for (const dimmer of [0, 50, 100]) {
      dim(dimmer);
      $("raised").removeAttribute("data-on");
      expect.soft(tone($("flat")), `dimmer ${dimmer}, flat`).toBeCloseTo(0.541, 3);
      expect.soft(tone($("raised")), `dimmer ${dimmer}, raised in a card`).toBeCloseTo(0.556, 3);
      $("raised").toggleAttribute("data-on", true);
      expect.soft(tone($("raised")), `dimmer ${dimmer}, pointed at`).toBeCloseTo(0.565, 3);
    }
  });

  test("what sits on one keeps its tone while it's pointed at", () => {
    configure("--config-color-tone", "0.65");
    const $ = mount(`<div id="card" data-surface="raised data-on:up" data-color="accent">Card <div id="inside" data-surface="flat">Inside</div></div>`);
    $("card").toggleAttribute("data-on", true);
    expect(tone($("inside"))).toBeCloseTo(tone($("card")), 4);
  });

  test("neutral surfaces and tints still take the dimmer's tone, through the middle", () => {
    const $ = mount(`<div id="raised" data-surface="raised">Raised</div><div id="tint" data-surface="flat" data-color="blue-tint">Tint</div>`);
    for (const dimmer of [45, 50, 55, 60]) {
      dim(dimmer);
      expect.soft(tone($("raised")), `dimmer ${dimmer}, raised`).toBeCloseTo(ground() + SETTINGS.step, 4);
      expect.soft(tone($("tint")), `dimmer ${dimmer}, a tint`).toBeCloseTo(ground() + 0.15 * (0.58 - ground()), 4);
    }
  });
});

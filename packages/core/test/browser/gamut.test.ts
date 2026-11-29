// API-DRAFT.md, "Pintado sem escrever nada" and "Relativo ao contexto", swept
// over every color and the dimmer. D13: every fill and ink surfacent paints
// stays inside sRGB, so the contrast it works out (exact inside sRGB) is what
// any screen shows, an sRGB one or a P3 one. D12: legibility first, then
// color. Text keeps 4.5:1 (full ink), 3:1 (muted) and 2:1 (faint) on what it
// sits on, colored text with its exact hue and as much chroma as sRGB holds at
// its lightness (M11: 90% of it at least); marks (SVG content, a native
// control's mark) and outlines keep 3:1, a surface's own ring on what it sits
// on. M9 and M10: at every setting inside its documented range too. Read with
// no motion, so every value is where it lands.

import { describe, expect, test } from "vitest";
import { CHROMA_KEPT, chroma, configure, contrast, dim, emulate, gamutChroma, gamutExcess, GAMUT_EPSILON, hue, hueDistance, mount, readColor, SETTINGS } from "./helpers.ts";
import "./fixtures/main.css";

/** The hue colors at their hues, and the accent at its default. */
const HUES: Record<string, number> = {
  accent: 262,
  red: 25,
  orange: 50,
  amber: 70,
  yellow: 90,
  lime: 130,
  green: 150,
  emerald: 165,
  teal: 190,
  cyan: 215,
  blue: 255,
  indigo: 275,
  violet: 290,
  purple: 300,
  fuchsia: 320,
  pink: 350,
  rose: 15,
};
const COLORS = Object.keys(HUES);

/** Every 5 from 0 to 100, and every 1 around the middle, where an ink's two sides meet. */
const DIMMERS = [...new Set([...Array.from({ length: 21 }, (_, step) => step * 5), ...Array.from({ length: 19 }, (_, step) => 41 + step)])].sort((a, b) => a - b);

/** The positions a colored surface takes, nested colored ones aside. */
const POSITIONS = ["raised", "raised-2", "flat", "sunken", "sunken-3"];

/** Where colored text, marks and outlines sit: the page, neutral surfaces, and colored ones of each kind. */
const PLACES: Record<string, string> = {
  page: "",
  raised: 'data-surface="raised"',
  "sunken-3": 'data-surface="sunken-3"',
  "raised accent": 'data-surface="raised" data-color="accent"',
  "flat green": 'data-surface="flat" data-color="green"',
  "raised red-tint": 'data-surface="raised" data-color="red-tint"',
  "sunken teal": 'data-surface="sunken" data-color="teal"',
  "raised red": 'data-surface="raised" data-color="red"',
  "raised fuchsia": 'data-surface="raised" data-color="fuchsia"',
  "sunken-3 accent": 'data-surface="sunken-3" data-color="accent"',
};

/** Muted and faint text, the full ink's softer shares. */
const softer = (id: string) => `<span id="${id}-muted" data-text="muted">muted</span> <span id="${id}-faint" data-text="faint">faint</span>`;

/** What one sweep reads: a painted color, where it's painted, what it sits on, and the least it keeps there. */
interface Paint {
  /** What it is, for the report. */
  at: string;
  /** The element and the property it paints. */
  element: string;
  property: string;
  /** The element whose fill it sits on, or the page's. */
  on: string;
  /** The contrast it keeps there at least, or 0 for a fill. */
  floor: number;
  /** A colored ink's hue, which it keeps exactly. */
  hue?: number;
  /** For a pseudo-element's paint, which one. */
  pseudo?: string;
}

/**
 * The sweep's markup and what it reads: colored surfaces (each material,
 * solid and tint, at each position, with a field's placeholder, a surface
 * nested in one and a ghost at rest in one, which shows what's behind it),
 * colored text, SVG marks and native checkboxes on every place, and focus
 * rings: on an element that isn't a surface, and a surface's own, in each
 * colored parent. Muted and faint colored text on a colored fill of another
 * hue too, which the browser blends with it channel by channel.
 */
function sweep(colors: string[]): { html: string; paints: Paint[] } {
  const paints: Paint[] = [];
  let html = "";
  const text = (id: string, on: string, at: string, hueDegrees?: number) => {
    paints.push({ at, element: id, property: "color", on, floor: 4.5, hue: hueDegrees });
    paints.push({ at: `${at}, muted`, element: `${id}-muted`, property: "color", on, floor: 3 });
    paints.push({ at: `${at}, faint`, element: `${id}-faint`, property: "color", on, floor: 2 });
  };
  for (const name of colors) {
    for (const material of [name, `${name}-tint`]) {
      const tinted = material.endsWith("-tint");
      for (const position of POSITIONS) {
        const id = `s-${material}-${position}`;
        html += `<div id="${id}" data-surface="${position}" data-color="${material}" class="p-1">Text ${softer(id)}<input id="${id}-field" placeholder="Hint"></div>`;
        paints.push({ at: `${position} ${material}: its fill`, element: id, property: "background-color", on: id, floor: 0 });
        paints.push({ at: `${position} ${material}: a placeholder`, element: `${id}-field`, property: "color", on: id, floor: 2, pseudo: "::placeholder" });
        // A tint's text is in its color.
        text(id, id, `${position} ${material}: its text`, tinted ? HUES[name] : undefined);
      }
      // A surface inside a colored one is made of its material, a level up, with a surface's ink.
      const nested = `n-${material}`;
      html += `<div id="${nested}-outer" data-surface="raised" data-color="${material}" class="p-1"><div id="${nested}" data-surface="raised" class="p-1">Nested ${softer(nested)}</div></div>`;
      paints.push({ at: `raised in raised ${material}: its fill`, element: nested, property: "background-color", on: nested, floor: 0 });
      text(nested, nested, `raised in raised ${material}: its text`);
      // A ghost at rest paints nothing: what's inside it sits on the colored fill behind it.
      const ghost = `g-${material}`;
      html += `<div id="${ghost}-outer" data-surface="raised" data-color="${material}" class="p-1"><div id="${ghost}" data-surface="hover:up active:down" class="p-1">Ghost ${softer(ghost)}
        <span id="${ghost}-red" data-color="red">red</span><button id="${ghost}-focus" class="outline-2 outline-offset-2">Focus</button></div></div>`;
      text(ghost, `${ghost}-outer`, `a ghost in raised ${material}: its text`, tinted ? HUES[name] : undefined);
      paints.push({ at: `red text in a ghost in raised ${material}`, element: `${ghost}-red`, property: "color", on: `${ghost}-outer`, floor: 4.5, hue: HUES.red });
      paints.push({ at: `a focus ring in a ghost in raised ${material}`, element: `${ghost}-focus`, property: "outline-color", on: `${ghost}-outer`, floor: 3, hue: HUES.accent });
    }
  }
  for (const [index, [place, attributes]] of Object.entries(PLACES).entries()) {
    const placeId = `place-${index}`;
    const on = attributes ? placeId : "body";
    html += `<div id="${placeId}" ${attributes} class="p-1">`;
    for (const name of colors) {
      const id = `${placeId}-ink-${name}`;
      html += `<span id="${id}" data-color="${name}">${name} <span id="${id}-muted" data-text="muted">muted</span> <span id="${id}-faint" data-text="faint">faint</span></span>`;
      text(id, on, `${name} text on ${place}`, HUES[name]);
      html += `<svg width="20" height="10"><rect id="${id}-mark" width="8" height="8" data-color="${name}" fill="currentColor" /></svg>`;
      paints.push({ at: `a ${name} chart mark on ${place}`, element: `${id}-mark`, property: "fill", on, floor: 3, hue: HUES[name] });
      html += `<svg id="${id}-icon" data-color="${name}" width="10" height="10" fill="none" stroke="currentColor"><path d="M1 1h8v8" /></svg>`;
      paints.push({ at: `a ${name} icon on ${place}`, element: `${id}-icon`, property: "stroke", on, floor: 3, hue: HUES[name] });
      html += `<input id="${id}-box" type="checkbox" checked data-color="${name}">`;
      paints.push({ at: `a ${name} checkbox on ${place}`, element: `${id}-box`, property: "accent-color", on, floor: 3, hue: HUES[name] });
    }
    // What takes the accent by itself: a native control and an outline.
    html += `<input id="${placeId}-check" type="checkbox" checked><button id="${placeId}-focus" class="p-1 outline-2 outline-offset-2">Focus</button></div>`;
    paints.push({ at: `a checkbox on ${place}`, element: `${placeId}-check`, property: "accent-color", on, floor: 3, hue: HUES.accent });
    paints.push({ at: `a focus ring on ${place}`, element: `${placeId}-focus`, property: "outline-color", on, floor: 3, hue: HUES.accent });
  }
  // A surface's own ring is drawn outside it, on the colored parent it sits on.
  for (const name of colors) {
    for (const material of [name, `${name}-tint`]) {
      const parent = `r-${material}`;
      html += `<div id="${parent}" data-surface="sunken" data-color="${material}" class="p-4">
        <button id="${parent}-plain" data-surface="raised" class="p-1 outline-2 outline-offset-2">Plain</button>
        <button id="${parent}-neutral" data-surface="raised" data-color="neutral" class="p-1 outline-2 outline-offset-2">Neutral</button>
        <button id="${parent}-primary" data-surface="raised" data-color="accent" class="p-1 outline-2 outline-offset-2">Primary</button>
        <button id="${parent}-danger" data-surface="flat" data-color="red-tint" class="p-1 outline-2 outline-offset-2">Danger</button>
      </div>`;
      for (const child of ["plain", "neutral", "primary", "danger"]) {
        paints.push({ at: `a ${child} surface's ring in sunken ${material}`, element: `${parent}-${child}`, property: "outline-color", on: parent, floor: 3, hue: HUES.accent });
      }
    }
  }
  return { html, paints };
}

/** The fill behind what sits on an element: its own, or the page's. */
function fillOf(id: string): string {
  const element = id === "body" ? document.body : document.getElementById(id)!;
  return getComputedStyle(element).backgroundColor;
}

interface Worst {
  value: number;
  at: string;
}

/**
 * Reads every paint at the dimmer it's at: the colors outside sRGB, the inks
 * under their floor, and colored inks off their hue or duller than sRGB holds
 * at their lightness, up to the colors' chroma.
 */
function read(paints: Paint[], where: string, failures: string[], worst: Record<string, Worst>, colorChroma: number = SETTINGS.colorChroma): void {
  const note = (key: string, value: number, at: string) => {
    if (!worst[key] || value < worst[key].value) worst[key] = { value, at };
  };
  for (const paint of paints) {
    const element = document.getElementById(paint.element)!;
    const text = getComputedStyle(element, paint.pseudo ?? null).getPropertyValue(paint.property);
    const painted = readColor(text);
    const fillText = fillOf(paint.on);
    const at = `${where}, ${paint.at}: ${text.trim()} on ${fillText}`;
    const excess = gamutExcess({ ...painted, alpha: 1 });
    note("inside sRGB (margin)", -excess, at);
    if (excess > GAMUT_EPSILON) failures.push(`${at}: outside sRGB by ${excess.toFixed(4)}`);
    if (!paint.floor) continue;
    const ratio = contrast(painted, readColor(fillText));
    note(`${paint.floor}:1`, ratio / paint.floor, at);
    if (ratio < paint.floor) failures.push(`${at}: ${ratio.toFixed(3)}:1, under ${paint.floor}:1`);
    if (paint.hue === undefined) continue;
    const vivid = chroma(painted);
    if (vivid >= 0.02 && hueDistance(hue(painted), paint.hue) >= 2) failures.push(`${at}: hue ${hue(painted).toFixed(1)}, not ${paint.hue}`);
    const holds = Math.min(colorChroma, gamutChroma(painted.l, paint.hue));
    if (holds > 0.005) note("chroma kept", vivid / holds, at);
  }
}

/** Reports the worst of each measure, how many fail each way, and the first failures. */
function report(title: string, failures: string[], worst: Record<string, Worst>): void {
  const kinds = ["outside sRGB", "under 4.5:1", "under 3:1", "under 2:1", ": hue "].map((kind) => `${kind} ${failures.filter((failure) => failure.includes(kind)).length}`);
  console.log(`${title}: ${failures.length} failures (${kinds.join(", ")})`);
  for (const [key, { value, at }] of Object.entries(worst)) console.log(`  worst ${key}: ${value.toFixed(4)} (${at})`);
  for (const failure of failures.slice(0, 12)) console.log(`  ${failure}`);
}

describe("Every color inside sRGB, every ink at its floor", () => {
  test("every material, solid and tint, at every position and dimmer: inside sRGB, its text at 4.5:1, muted 3:1, faint 2:1; colored text and marks too, and rings", async () => {
    await emulate({ reducedMotion: "reduce" });
    const { html, paints } = sweep(COLORS);
    mount(html);
    const failures: string[] = [];
    const worst: Record<string, Worst> = {};
    for (const dimmer of DIMMERS) {
      dim(dimmer);
      read(paints, `dimmer ${dimmer}`, failures, worst);
    }
    report("the default accent", failures, worst);
    expect(failures.length, failures.slice(0, 12).join("\n")).toBe(0);
    // D12: as much chroma as sRGB holds at an ink's lightness, up to the colors' chroma.
    expect(worst["chroma kept"].value, worst["chroma kept"].at).toBeGreaterThanOrEqual(CHROMA_KEPT);
  }, 120_000);

  test("the accent at every hue, 0 to 360 in steps of 30: inside sRGB, and its text, marks and rings at their floors", async () => {
    await emulate({ reducedMotion: "reduce" });
    const { html, paints } = sweep(["accent"]);
    mount(html);
    const failures: string[] = [];
    const worst: Record<string, Worst> = {};
    for (let accentHue = 0; accentHue <= 360; accentHue += 30) {
      configure("--config-color-accent-hue", String(accentHue));
      const atHue = paints.map((paint) => (paint.hue === HUES.accent ? { ...paint, hue: accentHue } : paint));
      for (const dimmer of DIMMERS.filter((value) => value % 10 === 0 || (value > 44 && value < 56))) {
        dim(dimmer);
        read(atHue, `accent hue ${accentHue}, dimmer ${dimmer}`, failures, worst);
      }
    }
    report("the accent at every hue", failures, worst);
    expect(failures.length, failures.slice(0, 12).join("\n")).toBe(0);
    expect(worst["chroma kept"].value, worst["chroma kept"].at).toBeGreaterThanOrEqual(CHROMA_KEPT);
  }, 120_000);

  // M9 and M10: every floor at every setting inside its documented range, at
  // the corners of color-chroma (up to 0.37, past what sRGB holds at any hue),
  // color-tone, Tint strength, Step scale, the surface's Step, the accent hue
  // and Tint chroma, where the colors are most vivid, darkest and lightest,
  // and a fill of one hue holds text of another (green muted on a vivid red
  // was 2.73:1, teal faint 1.51:1; white faint on a sunken pink 1.90:1).
  test("every setting at the corners of its range: inside sRGB, every ink at its floor, colored inks as vivid as sRGB holds", async () => {
    await emulate({ reducedMotion: "reduce" });
    const { html, paints } = sweep(COLORS);
    mount(html);
    const failures: string[] = [];
    const worst: Record<string, Worst> = {};
    const corners: Record<string, string>[] = [
      { "color-chroma": "0.37", "color-tone": "0.3" },
      { "color-chroma": "0.37", "color-tone": "0.45" },
      { "color-chroma": "0.37", "color-tone": "0.85" },
      // A dark tone whose colors a surface lights far up: the tone of a tint
      // in raised-2 is far from color-tone (an indigo tint's text was 3.12:1).
      { "color-chroma": "0.37", "color-tone": "0.1", "color-step-scale": "2", "surface-step": "0.1" },
      { "color-chroma": "0.08", "color-tone": "0.7" },
      { "color-chroma": "0.37", "color-tint": "1" },
      { "color-tint": "0.6" },
      { "color-chroma": "0.37", "color-step-scale": "2" },
      { "color-chroma": "0.37", "color-accent-hue": "330" },
      { "color-chroma": "0.37", "color-tone": "0.3", "color-accent-hue": "200" },
      { "color-chroma": "0.37", "surface-chroma": "0.06", "surface-hue": "30" },
    ];
    for (const corner of corners) {
      document.documentElement.removeAttribute("style");
      for (const [name, value] of Object.entries(corner)) configure(`--config-${name}`, value);
      const atHue = paints.map((paint) => (paint.hue === HUES.accent ? { ...paint, hue: Number(corner["color-accent-hue"] ?? HUES.accent) } : paint));
      for (const dimmer of [0, 25, 45, 50, 55, 75, 100]) {
        dim(dimmer);
        read(atHue, `${JSON.stringify(corner)}, dimmer ${dimmer}`, failures, worst, Number(corner["color-chroma"] ?? SETTINGS.colorChroma));
      }
    }
    report("the corners of the settings", failures, worst);
    expect(failures.length, failures.slice(0, 12).join("\n")).toBe(0);
    expect(worst["chroma kept"].value, worst["chroma kept"].at).toBeGreaterThanOrEqual(CHROMA_KEPT);
  }, 300_000);

  // The draft's own badge, "Badge de status": a tint's text is its color, at 4.5:1 on the tint.
  test('the status badge, data-surface="flat" data-color="red-tint" data-text="caption": its text at 4.5:1 at every dimmer, in red', async () => {
    await emulate({ reducedMotion: "reduce" });
    mount(`<span id="badge" data-surface="flat" data-color="red-tint" data-text="caption" data-corner="pill" class="px-2">Falhou</span>`);
    const badge = document.getElementById("badge")!;
    for (let dimmer = 0; dimmer <= 100; dimmer += 2.5) {
      dim(dimmer);
      const ink = readColor(getComputedStyle(badge).color);
      const fill = readColor(getComputedStyle(badge).backgroundColor);
      const at = `dimmer ${dimmer}: ${getComputedStyle(badge).color} on ${getComputedStyle(badge).backgroundColor}`;
      expect.soft(contrast(ink, fill), at).toBeGreaterThanOrEqual(4.5);
      if (chroma(ink) >= 0.02) expect.soft(hueDistance(hue(ink), HUES.red), `${at}: red`).toBeLessThan(2);
    }
  });
});

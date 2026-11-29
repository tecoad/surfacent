// D13: every fill and every ink stays inside sRGB. gamut.ts caps a color's
// chroma at each lightness: under its hue's most chroma per lightness toward
// black, and under a quadratic toward white that follows sRGB's edge there.
// Here the cap is checked against sRGB's exact edge, worked out from the OKLab
// matrices, at every hue color and at every hue from 0 to 360: it stays
// inside, and it keeps nearly all the chroma sRGB holds (M11: the line from
// white along the edge's slope there kept as little as 69%).

import assert from "node:assert/strict";
import { test } from "node:test";
import { NEUTRAL } from "../src/aspects/surface.ts";
import { ENCODED_GAP, gamut, gamutCss, insideCss } from "../src/gamut.ts";
import { aspects, parseWord, restWords } from "../src/index.ts";

/** Linear sRGB channels of an OKLCH color, unclipped. */
function channels(l: number, c: number, hueDegrees: number): number[] {
  const angle = (hueDegrees * Math.PI) / 180;
  const [a, b] = [c * Math.cos(angle), c * Math.sin(angle)];
  const lms = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map((cone) => cone ** 3);
  return [
    4.0767416621 * lms[0]! - 3.3077115913 * lms[1]! + 0.2309699292 * lms[2]!,
    -1.2684380046 * lms[0]! + 2.6097574011 * lms[1]! - 0.3413193965 * lms[2]!,
    -0.0041960863 * lms[0]! - 0.7034186147 * lms[1]! + 1.707614701 * lms[2]!,
  ];
}

const inside = (l: number, c: number, hueDegrees: number) => channels(l, c, hueDegrees).every((channel) => channel >= -1e-12 && channel <= 1 + 1e-12);

/** The most chroma sRGB holds at a lightness and hue. */
function edge(l: number, hueDegrees: number): number {
  let [low, high] = [0, 0.5];
  for (let step = 0; step < 50; step++) {
    const middle = (low + high) / 2;
    if (inside(l, middle, hueDegrees)) low = middle;
    else high = middle;
  }
  return low;
}

/**
 * The chroma the cap leaves at a lightness `n` (`lift` 0) or on an ink's line,
 * whose lightness is n − lift × chroma: insideCss(), worked out here as numbers.
 */
function capped(n: number, { dark, light, curve }: ReturnType<typeof gamut>, lift = 0): number {
  const m = n - lift * light;
  const span = 2 * light * (1 - n);
  const below = Math.max(span / dark, m + Math.sqrt(Math.max(0, m * m + curve * n * (1 - n))));
  return (n * span) / (below + lift * span);
}

/** The hue colors' hues, from the color aspect's numbers: a value's is its hue. */
const color = aspects.find((aspect) => aspect.key === "color")!;
const HUES = restWords(color)
  .filter((word) => !/tint|accent|neutral/.test(word))
  .map((word) => {
    const read = parseWord(color, word);
    if (!("value" in read)) throw new Error(word);
    return Number(color.rules(read.value, { attribute: "data-color", selector: "[data-color]", is: () => "", theme: (name) => name, settings: {} })["--_color-id"]);
  });
const ACCENT = 262;

/** Every hue from 0 to 360 in steps of `step`. */
const every = (step: number) => Array.from({ length: Math.round(360 / step) }, (_, index) => Number((index * step).toFixed(2)));

test("the hue colors are the 16 the draft names, at their hues", () => {
  assert.deepEqual(HUES, [25, 50, 70, 90, 130, 150, 165, 190, 215, 255, 275, 290, 300, 320, 350, 15]);
});

test("at every hue color, the accent's default and every hue from 0 to 360 in steps of 0.1: the cap stays inside sRGB at every lightness, and on an ink's line", () => {
  const outside: string[] = [];
  for (const hueDegrees of [...HUES, ACCENT, ...every(0.1)]) {
    const lines = gamut(hueDegrees);
    for (let l = 0.0025; l < 1; l += 0.0025) {
      const c = capped(l, lines);
      if (!inside(l, c, hueDegrees)) outside.push(`hue ${hueDegrees}, L ${l.toFixed(4)}: chroma ${c.toFixed(5)}, sRGB holds ${edge(l, hueDegrees).toFixed(5)}`);
      // An ink found as a neutral of cube root `l` and moved along its hue's line.
      for (const lift of [-0.15, 0.15]) {
        const ink = capped(l, lines, lift);
        if (!inside(l - lift * ink, ink, hueDegrees)) outside.push(`hue ${hueDegrees}, n ${l.toFixed(4)}, lift ${lift}: chroma ${ink.toFixed(5)}`);
      }
    }
  }
  assert.deepEqual(outside.slice(0, 10), []);
});

// M11: a colored ink takes as much chroma as sRGB holds at its lightness, up to
// color-chroma, and a fill too: the cap is what they take where sRGB holds less.
test("at every hue color, the accent's default and every whole hue, the cap keeps 90% of the chroma sRGB holds at every lightness, or more; 80% just before yellow", () => {
  const under: string[] = [];
  let least = { share: 1, at: "" };
  for (const hueDegrees of [...HUES, ACCENT, ...every(1)]) {
    const lines = gamut(hueDegrees);
    // Just before yellow's secondary (109.8°), the edge toward white leaves
    // white on the green channel and reaches the cusp on the red one, so one
    // quadratic can't follow it all the way.
    const floor = hueDegrees >= 107 && hueDegrees <= 109 ? 0.8 : 0.9;
    for (let l = 0.0025; l < 1; l += 0.0025) {
      const holds = edge(l, hueDegrees);
      if (holds < 0.002) continue;
      const share = capped(l, lines) / holds;
      if (floor === 0.9 && share < least.share) least = { share, at: `hue ${hueDegrees}, L ${l.toFixed(4)}` };
      if (share < floor) under.push(`hue ${hueDegrees}, L ${l.toFixed(4)}: ${(share * 100).toFixed(1)}% of ${holds.toFixed(4)}`);
    }
  }
  console.log(`least share kept: ${(least.share * 100).toFixed(1)}% (${least.at})`);
  assert.deepEqual(under.slice(0, 10), [], `${under.length} lightnesses under the floor`);
});

test("the neutral's tapers stay inside sRGB at any tint hue", () => {
  const outside: string[] = [];
  for (const hueDegrees of every(0.1)) {
    for (let l = 0.0025; l < 1; l += 0.0025) {
      const c = Math.min(l * NEUTRAL.taperDark, (1 - l) * NEUTRAL.taperLight);
      if (!inside(l, c, hueDegrees)) outside.push(`hue ${hueDegrees}, L ${l.toFixed(4)}: ${c.toFixed(5)}`);
    }
  }
  assert.deepEqual(outside.slice(0, 10), []);
});

// M9: the browser blends muted and faint text with what's behind it channel by
// channel, in sRGB's encoding, so text keeps its floors with that encoding's
// channels, weighted as luminance weighs them. The page's is worked out from
// its luminance, less ENCODED_GAP × its chroma²: never more than the real one.
test("a neutral's encoded channels never fall under its luminance's encoding by more than ENCODED_GAP × chroma², at any tint hue and tone", () => {
  const encode = (linear: number) => (linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055);
  const under: string[] = [];
  for (const hueDegrees of every(1)) {
    for (let l = 0.005; l < 1; l += 0.005) {
      for (const most of [0.002, 0.008, 0.02, 0.04, 0.06]) {
        const c = Math.min(most, l * NEUTRAL.taperDark, (1 - l) * NEUTRAL.taperLight);
        const linear = channels(l, c, hueDegrees).map((channel) => Math.min(1, Math.max(0, channel)));
        const y = 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
        const real = 0.2126 * encode(linear[0]!) + 0.7152 * encode(linear[1]!) + 0.0722 * encode(linear[2]!);
        // As the CSS works it out: the encoding without its toe.
        const worked = 1.055 * y ** 0.416667 - 0.055 - ENCODED_GAP * c * c;
        if (worked > real) under.push(`hue ${hueDegrees}, L ${l.toFixed(3)}, chroma ${c.toFixed(4)}: ${worked.toFixed(5)} over ${real.toFixed(5)}`);
      }
    }
  }
  assert.deepEqual(under.slice(0, 10), []);
});

/** Works out CSS math made of numbers: calc(), max(), min(), pow(), sqrt(), + − × ÷ and parentheses. */
function evaluate(expression: string): number {
  const tokens = expression.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?|[a-z]+\(|[()+\-*/,]/g) ?? [];
  let index = 0;
  const next = () => tokens[index++]!;
  const list = () => {
    const values = [sum()];
    while (next() === ",") values.push(sum());
    return values;
  };
  const primary = (): number => {
    const token = next();
    if (token === "(" || token === "calc(") {
      const value = sum();
      next();
      return value;
    }
    if (token === "max(") return Math.max(...list());
    if (token === "min(") return Math.min(...list());
    if (token === "sqrt(") return Math.sqrt(list()[0]!);
    if (token === "pow(") {
      const [base, exponent] = list();
      return base! ** exponent!;
    }
    return Number(token);
  };
  const product = (): number => {
    let value = primary();
    while (tokens[index] === "*" || tokens[index] === "/") value = next() === "*" ? value * primary() : value / primary();
    return value;
  };
  const sum = (): number => {
    let value = product();
    while (tokens[index] === "+" || tokens[index] === "-") value = next() === "+" ? value + product() : value - product();
    return value;
  };
  return sum();
}

test("the CSS works the numbers and the cap out as gamut() and the cap here do", () => {
  for (const hueDegrees of [0, 25, 100, 104, 108, 262, 264, 265, 300, ...HUES]) {
    const angle = (hueDegrees * Math.PI) / 180;
    const lines = gamut(hueDegrees);
    const [a, b] = [String(Math.cos(angle)), String(Math.sin(angle))];
    const numbers = { dark: String(lines.dark), light: String(lines.light) };
    // The cusp's cone responses first, which the curve reads.
    const cusp = gamutCss(a, b, String(hueDegrees), { ...numbers, cusp: ["0", "0", "0"] }).cusp.map((css) => String(evaluate(css)));
    const css = gamutCss(a, b, String(hueDegrees), { ...numbers, cusp });
    for (const key of ["dark", "light", "curve"] as const) {
      assert.ok(Math.abs(evaluate(css[key]) - lines[key]) < 1e-9, `hue ${hueDegrees}, ${key}: ${evaluate(css[key])} and ${lines[key]}`);
    }
    const cap = { ...numbers, curve: String(lines.curve) };
    for (const n of [0.05, 0.3, 0.6, 0.9, 0.99]) {
      for (const lift of [0, -0.12, 0.04]) {
        const chroma = evaluate(insideCss(String(n), String(lift), cap));
        assert.ok(Math.abs(chroma - capped(n, lines, lift)) < 1e-12, `hue ${hueDegrees}, n ${n}, lift ${lift}: ${chroma} and ${capped(n, lines, lift)}`);
      }
    }
  }
});

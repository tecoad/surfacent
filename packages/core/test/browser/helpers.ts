// What the browser tests measure with: a stage to mount markup on, computed
// values read once every transition has landed, colors as OKLab, contrast,
// and the media a phone, a dark system or a printer would have.

import { expect } from "vitest";
import { cdp, page, userEvent } from "vitest/browser";

/** The settings every fixture writes out (fixtures/*.css), as the tests use them. */
export const SETTINGS = {
  /** surface-ground-min: the ground with the dimmer at 0. */
  groundMin: 0.17,
  /** surface-ground-max: the ground with the dimmer at 100. */
  groundMax: 0.97,
  /** color-chroma: how vivid the accent and the hue colors are. */
  colorChroma: 0.19,
  /** surface-step: a level, in tone. */
  step: 0.03,
  /** surface-shadow-distance: how far the farthest cast layer falls per level, in pixels. */
  shadowDistance: 16,
  /** corner-radius, in pixels. */
  radius: 12,
  cornerMin: 0.66,
  /** surface-motion 1, Moderate, in milliseconds. */
  motionMs: 160,
} as const;

/** The share of a level a move travels without `/`: 60%, on every element. */
export const SHARE = 0.6;

/** The viewport of the config, which each test starts from. */
const VIEWPORT = { width: 1024, height: 768 } as const;
/** Either side of Tailwind's `md` (48rem). */
export const NARROW = 700;
export const WIDE = 800;

/**
 * Puts markup on a fresh stage and returns its elements by id. The stage has
 * room around it, so the pointer resting at the page's corner is over nothing
 * under test.
 */
export function mount(html: string): (id: string) => HTMLElement {
  document.body.innerHTML = `<main style="padding: 32px">${html}</main>`;
  return (id) => {
    const element = document.getElementById(id);
    if (!element) throw new Error(`#${id} isn't on the stage`);
    return element;
  };
}

/** Unlayered CSS on the page, like a third party's. */
export function addStyle(css: string): void {
  const style = document.createElement("style");
  style.dataset.test = "";
  style.textContent = css;
  document.head.append(style);
}

/**
 * Lands every transition at once: a surface eases to each new tone, light and
 * shadow over surface-motion, so values read in between would be on the way.
 */
export function settle(): void {
  for (let round = 0; round < 20; round++) {
    const running = document.getAnimations();
    if (!running.length) return;
    for (const animation of running) animation.finish();
  }
  throw new Error("transitions keep starting");
}

/** A computed value, after every transition landed. */
export function css(element: Element, property: string): string {
  settle();
  return getComputedStyle(element).getPropertyValue(property).trim();
}

export function number(element: Element, property: string): number {
  return Number.parseFloat(css(element, property));
}

/** Where a surface's tone heads: its level, from what it sits on (0 black, 1 white). */
export function tone(element: Element): number {
  return number(element, "--_surface-l-target");
}

/** The page's tone, the ground, with the dimmer where it is now. */
export function ground(): number {
  return number(document.documentElement, "--_surface-ground");
}

/** How many levels apart two tones are, in steps of the neutral pigment. */
export function levels(from: number, to: number): number {
  return (to - from) / SETTINGS.step;
}

/** The dimmer on <html>, as a visitor would set it: 50 leaves room above and below every tone. */
export function dim(value: number): void {
  document.documentElement.style.setProperty("--config-surface-dimmer", String(value));
}

/** A configuration variable on <html> (`--config-corner-min`), as the toolbar or a visitor sets it. */
export function configure(name: string, value: string): void {
  document.documentElement.style.setProperty(name, value);
}

// -----------------------------------------------------------------------------
// Pointer
// -----------------------------------------------------------------------------

export async function hover(element: Element): Promise<void> {
  await userEvent.hover(element);
}

/** Presses the main button on an element and keeps it down. */
export async function press(element: Element): Promise<void> {
  await userEvent.pointer({ target: element, keys: "[MouseLeft>]" });
}

export async function release(): Promise<void> {
  await userEvent.pointer("[/MouseLeft]");
}

/** Moves the pointer onto an element, keeping the buttons as they are. */
export async function moveTo(element: Element): Promise<void> {
  await userEvent.pointer({ target: element });
}

/** Moves the pointer to the page's corner, over no element under test. */
export async function rest(): Promise<void> {
  await userEvent.pointer({ coords: { x: 1, y: 1 } });
}

// -----------------------------------------------------------------------------
// Media
// -----------------------------------------------------------------------------

interface Media {
  media?: "print" | "screen";
  colorScheme?: "light" | "dark";
  reducedMotion?: "reduce" | "no-preference";
  forcedColors?: "active" | "none";
  reducedTransparency?: "reduce" | "no-preference";
}

/**
 * Emulates media features for the page, as a system setting or a printer
 * would set them. Each call sets all of them, and one left out is what
 * Playwright gives every page (a light screen with motion and no forced
 * colors), whatever the machine running the tests is set to.
 */
export async function emulate({ media = "screen", colorScheme = "light", reducedMotion = "no-preference", forcedColors = "none", reducedTransparency = "no-preference" }: Media): Promise<void> {
  const features = [
    { name: "prefers-color-scheme", value: colorScheme },
    { name: "prefers-reduced-motion", value: reducedMotion },
    { name: "forced-colors", value: forcedColors },
    { name: "prefers-reduced-transparency", value: reducedTransparency },
  ];
  await cdp().send("Emulation.setEmulatedMedia", { media, features });
}

/** A phone: touch, no hover, a coarse pointer. */
export async function touchscreen(enabled: boolean): Promise<void> {
  await cdp().send("Emulation.setTouchEmulationEnabled", { enabled, maxTouchPoints: 1 });
}

/** A finger tapping the element's center. */
export async function tap(element: Element): Promise<void> {
  const frame = window.frameElement?.getBoundingClientRect() ?? { left: 0, top: 0 };
  const box = element.getBoundingClientRect();
  const point = { x: frame.left + box.left + box.width / 2, y: frame.top + box.top + box.height / 2 };
  await cdp().send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  await cdp().send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  // The tap's mouse events follow the touch ones, and Chrome keeps a tapped
  // element :active for at least 150ms so the press shows.
  await new Promise((resolve) => setTimeout(resolve, 300));
}

export async function resetPage(): Promise<void> {
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("style");
  for (const style of document.head.querySelectorAll("style[data-test]")) style.remove();
  await rest();
  await emulate({});
  await touchscreen(false);
  await page.viewport(VIEWPORT.width, VIEWPORT.height);
}

// -----------------------------------------------------------------------------
// Colors
// -----------------------------------------------------------------------------

/** A color in OKLab, with its alpha. */
interface Oklab {
  l: number;
  a: number;
  b: number;
  alpha: number;
}

/** A color function as Chrome computes it: `rgb()`/`rgba()` for sRGB, `oklab()`, `oklch()`, `color(srgb …)` and `color(xyz-d65 …)`. */
const COLOR = /(rgba?|oklab|oklch|color)\(([^)]*)\)/;

/** A computed color in OKLab. */
function parseColor(text: string): Oklab {
  const match = COLOR.exec(text);
  if (!match) throw new Error(`Not a color I can read: ${text}`);
  const [, kind, body] = match;
  const [channels, alphaText] = body.split("/");
  let parts = channels.trim().split(/[\s,]+/);
  let alpha = alphaText === undefined ? 1 : amount(alphaText.trim(), 1);
  if (kind === "color") {
    if (parts[0] === "srgb") {
      const [r, g, b] = parts.slice(1).map((part) => amount(part, 1));
      return { ...fromSrgb(r, g, b), alpha };
    }
    if (parts[0] !== "xyz-d65" && parts[0] !== "xyz") throw new Error(`Not a color space I can read: ${text}`);
    const [x, y, z] = parts.slice(1).map((part) => amount(part, 1));
    return { ...fromLinear(3.2409699419 * x - 1.5373831776 * y - 0.4986107603 * z, -0.9692436363 * x + 1.8759675015 * y + 0.0415550574 * z, 0.0556300797 * x - 0.2039769589 * y + 1.0569715142 * z), alpha };
  }
  if (kind === "rgb" || kind === "rgba") {
    if (parts.length === 4) {
      alpha = amount(parts[3], 1);
      parts = parts.slice(0, 3);
    }
    const [r, g, b] = parts.map((part) => amount(part, 255) / 255);
    return { ...fromSrgb(r, g, b), alpha };
  }
  const l = amount(parts[0], 1);
  if (kind === "oklab") return { l, a: amount(parts[1], 0.4), b: amount(parts[2], 0.4), alpha };
  const c = amount(parts[1], 0.4);
  const h = parts[2] === "none" ? 0 : (Number.parseFloat(parts[2]) * Math.PI) / 180;
  return { l, a: c * Math.cos(h), b: c * Math.sin(h), alpha };
}

/** A number, or a percentage of `full`. */
function amount(text: string, full: number): number {
  if (text === "none") return 0;
  return text.endsWith("%") ? (Number.parseFloat(text) / 100) * full : Number.parseFloat(text);
}

export function color(element: Element, property = "color"): Oklab {
  return parseColor(css(element, property));
}

/** A color as getComputedStyle gives it (a pseudo-element's, say), read. */
export function readColor(text: string): Oklab {
  return parseColor(text);
}

export function chroma({ a, b }: Oklab): number {
  return Math.hypot(a, b);
}

/** The hue, in degrees from 0 to 360. */
export function hue({ a, b }: Oklab): number {
  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
}

/** The shortest way around the hue circle between two hues. */
export function hueDistance(from: number, to: number): number {
  const distance = Math.abs(from - to) % 360;
  return Math.min(distance, 360 - distance);
}

/** The same color, within the rounding of computed values. */
export function sameColor(one: Oklab, other: Oklab): boolean {
  return (["l", "a", "b", "alpha"] as const).every((channel) => Math.abs(one[channel] - other[channel]) <= 0.002);
}

const linear = (channel: number) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
const encoded = (channel: number) => (channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055);

function fromSrgb(r: number, g: number, b: number): Omit<Oklab, "alpha"> {
  const [lr, lg, lb] = [r, g, b].map(linear);
  return fromLinear(lr, lg, lb);
}

function fromLinear(lr: number, lg: number, lb: number): Omit<Oklab, "alpha"> {
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Linear sRGB channels, unclipped: outside 0 to 1 where the color is outside sRGB. */
function toLinear({ l, a, b }: Oklab): [number, number, number] {
  const l1 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m1 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s1 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l1 - 3.3077115913 * m1 + 0.2309699292 * s1,
    -1.2684380046 * l1 + 2.6097574011 * m1 - 0.3413193965 * s1,
    -0.0041960863 * l1 - 0.7034186147 * m1 + 1.707614701 * s1,
  ];
}

/** sRGB channels from 0 to 1, clipped to the gamut, as an sRGB screen shows the color. */
function toSrgb(color: Oklab): [number, number, number] {
  return toLinear(color).map((channel) => Math.min(1, Math.max(0, encoded(channel)))) as [number, number, number];
}

/** How far a color is outside sRGB: its linear channels' furthest step past 0 or 1, 0 or less inside it. */
export function gamutExcess(color: Oklab): number {
  return Math.max(...toLinear(color).map((channel) => Math.max(channel - 1, -channel)));
}

/** The most chroma sRGB holds at an OKLCH lightness and hue (degrees). */
export function gamutChroma(l: number, hueDegrees: number): number {
  const angle = (hueDegrees * Math.PI) / 180;
  let low = 0;
  let high = 0.5;
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2;
    const inside = gamutExcess({ l, a: middle * Math.cos(angle), b: middle * Math.sin(angle), alpha: 1 }) <= 0;
    if (inside) low = middle;
    else high = middle;
  }
  return low;
}

/** A color over another, as the browser composites them (in sRGB). */
function over(top: Oklab, bottom: Oklab): [number, number, number] {
  const front = toSrgb(top);
  const back = toSrgb(bottom);
  return front.map((channel, index) => channel * top.alpha + back[index] * (1 - top.alpha)) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG contrast of text over its background (the background taken as opaque). */
export function contrast(text: Oklab, background: Oklab): number {
  const opaque = { ...background, alpha: 1 };
  const front = luminance(over(text, opaque));
  const back = luminance(toSrgb(opaque));
  return (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05);
}

/** What shows where a color lies over another (a fill fading in over its parent's), as the browser composites them: opaque. */
export function composite(top: Oklab, bottom: Oklab): Oklab {
  const [r, g, b] = over(top, { ...bottom, alpha: 1 });
  return { ...fromSrgb(r, g, b), alpha: 1 };
}

/** How far past sRGB's channels a painted color may read, for the rounding of computed values. */
export const GAMUT_EPSILON = 0.001;

/**
 * D12 and M11: of the chroma sRGB holds at a colored ink's lightness (up to
 * the colors' chroma), the share it keeps at least. Legibility comes first,
 * then as much of the color as sRGB holds there; the gamut surfacent computes
 * stays a little inside sRGB's (gamut.test.ts: 90% at every hue but just
 * before yellow, 107° to 109°).
 */
export const CHROMA_KEPT = 0.9;

/**
 * D12 and D13: a colored ink (text, or a mark painting with currentColor) on
 * its fill. Its floor, 4.5:1 for text and 3:1 for a mark (SVG content, a
 * native control's mark); inside sRGB; its own hue, wherever it has chroma to
 * show one (near black and white, where an ink near the middle of the dimmer
 * must go, it fades); and as much chroma as sRGB holds at its lightness.
 * `hueDegrees` is the color's OKLCH hue.
 */
export function expectColoredInk(ink: Oklab, fill: Oklab, hueDegrees: number, at: string, floor = 4.5): void {
  const ratio = contrast(ink, fill);
  const vivid = chroma(ink);
  const said = `${at} (L ${ink.l.toFixed(3)}, chroma ${vivid.toFixed(3)}, ${ratio.toFixed(2)}:1)`;
  expect.soft(ratio, `${said}: at least ${floor}:1`).toBeGreaterThanOrEqual(floor);
  expect.soft(gamutExcess(ink), `${said}: inside sRGB`).toBeLessThanOrEqual(GAMUT_EPSILON);
  if (vivid >= 0.02) expect.soft(hueDistance(hue(ink), hueDegrees), `${said}: its hue`).toBeLessThan(2);
  const holds = Math.min(SETTINGS.colorChroma, gamutChroma(ink.l, hueDegrees));
  expect.soft(vivid, `${said}: as much chroma as sRGB holds there (${holds.toFixed(3)})`).toBeGreaterThanOrEqual(CHROMA_KEPT * holds - 0.002);
}

/** The layers of a computed box-shadow that show: a color that isn't transparent. */
export function visibleShadows(element: Element): string[] {
  const value = css(element, "box-shadow");
  if (value === "none") return [];
  return splitList(value).filter((layer) => parseColor(layer).alpha > 0.001);
}

/** One layer of a computed box-shadow: inside the box or under it, its offsets, blur and spread in pixels, and its color. */
interface ShadowLayer {
  inset: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: Oklab;
}

function readShadow(layer: string): ShadowLayer {
  const color = parseColor(layer);
  const rest = layer.replace(COLOR, "");
  const [x = 0, y = 0, blur = 0, spread = 0] = [...rest.matchAll(/(-?[\d.]+(?:e[+-]?\d+)?)px/g)].map((match) => Number(match[1]));
  return { inset: /\binset\b/.test(rest), x, y, blur, spread, color };
}

/** The layers of a computed box-shadow that show, read: a pseudo-element's with `pseudo`. */
export function shadows(element: Element, pseudo?: string): ShadowLayer[] {
  settle();
  const value = getComputedStyle(element, pseudo).boxShadow;
  if (value === "none") return [];
  return splitList(value)
    .map(readShadow)
    .filter((layer) => layer.color.alpha > 0.001);
}

/** How far a surface's cast shadow drops below it, in pixels: its farthest layer outside its box, 0 without one. */
export function castOffset(element: Element): number {
  return Math.max(0, ...shadows(element).filter((layer) => !layer.inset).map((layer) => layer.y));
}

/** The edge line a surface draws inside its box, as it shows: one pixel all round, or null without one. */
export function edgeLine(element: Element): ShadowLayer | null {
  return shadows(element).find((layer) => layer.inset && layer.x === 0 && layer.y === 0 && layer.blur === 0 && layer.spread === 1) ?? null;
}

// -----------------------------------------------------------------------------
// While it moves
// -----------------------------------------------------------------------------

/** A computed color as it is right now, a transition on the way included. */
export function colorNow(element: Element, property = "color"): Oklab {
  return parseColor(getComputedStyle(element).getPropertyValue(property));
}

const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

/**
 * Reads something on every frame for `ms` milliseconds from now, as the page
 * paints it: what a transition shows on the way, each read with the time
 * since the call.
 */
export async function eachFrame<T>(ms: number, read: () => T): Promise<{ at: number; value: T }[]> {
  const start = performance.now();
  const samples: { at: number; value: T }[] = [];
  for (let now = await frame(); now - start <= ms; now = await frame()) samples.push({ at: performance.now() - start, value: read() });
  return samples;
}

/** A comma-separated list, commas inside parentheses aside. */
function splitList(value: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index++) {
    const char = value[index];
    if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (char === "," && depth === 0) {
      items.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  items.push(value.slice(start).trim());
  return items;
}

// -----------------------------------------------------------------------------
// Stylesheets
// -----------------------------------------------------------------------------

/** Every style rule on the page, inside layers, media and container queries too. */
export function styleRules(): CSSStyleRule[] {
  const rules: CSSStyleRule[] = [];
  const walk = (list: CSSRuleList) => {
    for (const rule of list) {
      if (rule instanceof CSSStyleRule) rules.push(rule);
      if ("cssRules" in rule && rule.cssRules instanceof CSSRuleList) walk(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) walk(sheet.cssRules);
  return rules;
}

/** The at-rules around a rule, outermost first: `@layer base`, `@media (hover: hover)`. */
export function conditions(rule: CSSRule): string[] {
  const around: string[] = [];
  for (let parent = rule.parentRule; parent; parent = parent.parentRule) {
    around.unshift(parent.cssText.slice(0, parent.cssText.indexOf("{")).trim());
  }
  return around;
}

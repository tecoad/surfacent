// The dimmer: a page doesn't switch between a light and a dark theme, it sits
// anywhere between its darkest ground and its lightest, like a light on a
// dimmer. Everything else is relative to the ground, so it follows.

/** The dimmer's CSS variable, on <html>: 0 is the darkest ground, 100 the lightest. Configuration, like the settings. */
export const DIMMER = "--config-surface-dimmer";

/**
 * Whether the page paints, on <html>: 1 paints, 0 turns off what surfaces,
 * colors and corners paint, leaving the page's structure, its ground, text and
 * density: a wireframe of it. The attributes stay, so 1 paints them again.
 * Configuration with no aspect, like strict, and written by the app, like the dimmer.
 */
export const PAINT = "--config-paint";

/** The page's ground tone now, from the ground settings and the dimmer. Internal: the toolbar reads it to keep `dark` in step. */
export const GROUND = "--_surface-ground";

/** The pigment of the page and of whatever has no color of its own (`--_surface-pigment`): a color's is its hue. */
export const NEUTRAL_ID = -1;

/** A dark theme set the usual way, a `dark` class or `data-theme="dark"` on <html>: the dimmer at 0. */
export const DARK_SELECTOR = ':root:where(.dark, [data-theme="dark"])';

/**
 * A region with a theme of its own, a light or a dark one, whatever the page
 * has: the same class or attribute below <html>, and where the dimmer starts
 * there. `data-surface="ground"` paints it.
 */
export const REGIONS = [
  { scheme: "light", selector: ':not(:root):where(.light, [data-theme="light"])', dimmer: "100" },
  { scheme: "dark", selector: ':not(:root):where(.dark, [data-theme="dark"])', dimmer: "0" },
] as const;

/**
 * The setting every eased change takes, surface-motion: a duration and an
 * easing. Whatever a prefix changes, on any attribute, eases over it.
 */
export const MOTION = "--config-surface-motion";

/**
 * The relative luminance where black and white text have the same contrast
 * (4.58:1, WCAG's): on a lighter fill dark ink can reach more, on a darker
 * one light ink. Six decimals, as CSS takes it.
 */
export const LIGHT_FILL_Y = Number((Math.sqrt(0.05 * 1.05) - 0.05).toFixed(6));

/**
 * The OKLCH lightness of a neutral fill at that luminance (0.5637): above it a
 * fill reads as light and takes dark ink, below it light ink. A ground below
 * it is a dark page.
 */
export const LIGHT_FILL_L = Number(Math.cbrt(LIGHT_FILL_Y).toFixed(4));

/** OKLab's three cone responses before they're cubed: the lightness plus these multiples of a and b. */
export const CONES = [
  [0.3963377774, 0.2158037573],
  [-0.1055613458, -0.0638541728],
  [-0.0894841775, -1.291485548],
];
/** What each cone, cubed, adds to the luminance: sRGB's channels, weighted as WCAG weighs them. */
const CONE_LUMINANCE = [-0.040775, 1.112492, -0.071718];

/**
 * The relative luminance WCAG measures contrast with (0 black, 1 white), as
 * CSS, of an OKLCH color given as numbers: lightness, chroma and hue in
 * degrees. Exact inside sRGB; for a neutral it's the lightness cubed.
 */
export function luminance(l: string, c: string, h: string): string {
  const cubes = CONES.map(
    ([a, b], index) => `${CONE_LUMINANCE[index]} * pow((${l}) + ${a} * (${c}) * cos((${h}) * 1deg) + ${b} * (${c}) * sin((${h}) * 1deg), 3)`,
  );
  return `max(0, ${cubes.join(" + ")})`;
}

/** Of the luminance, the terms in a hue's cosine and sine, and their squares and product. */
const sum = (term: (cone: readonly number[]) => number) => CONES.reduce((total, cone, index) => total + CONE_LUMINANCE[index]! * term(cone), 0);
const [A, B] = [sum(([a]) => a!), sum(([, b]) => b!)];
const [AA, AB, BB] = [sum(([a]) => a! * a!), sum(([a, b]) => 2 * a! * b!), sum(([, b]) => b! * b!)];
const round = (value: number) => Number(value.toFixed(4));

/**
 * How a hue's chroma moves its luminance, as CSS: a color at lightness L and
 * chroma C, at the hue whose cosine and sine are `cos` and `sin`, has about the
 * luminance of a neutral at L + lift × C (a luminance's cube root), where its
 * chroma per lightness is about `slope`. It's the first two terms of that
 * cube root's expansion in chroma: within a fraction of a percent of it inside
 * sRGB.
 */
export function hueLift(slope: string, cos: string, sin: string): string {
  const curve = [round(BB - B * B), round(AA - A * A - (BB - B * B)), round(AB - 2 * A * B)];
  return `calc(${round(A)} * ${cos} + ${round(B)} * ${sin} + ${slope} * (${curve[0]} + ${curve[1]} * ${cos} * ${cos} + ${curve[2]} * ${cos} * ${sin}))`;
}

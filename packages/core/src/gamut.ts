import { CONES } from "./theme.ts";

// sRGB, in OKLCH, at a hue: every fill and ink surfacent paints stays inside
// it, so what it works out from a color (its luminance, its contrast, exact
// inside sRGB) is what any screen shows, an sRGB one or a P3 one.
//
// At a hue, take a color's chroma per lightness, x = C / L. Dimming its light
// dims its lightness and chroma alike, so x stays, and each linear sRGB
// channel is L³ times a cubic in x: the color is inside while x stays under
// the hue's most chroma per lightness (`dark`: toward black, sRGB ends on a
// ray, exactly) and while its brightest channel stays under 1, which puts the
// edge toward white at 1 / L = (that cubic)^⅓, a curve in x that leaves white
// at the hue's slope there (1 / `light`) and reaches the cusp, sRGB's most
// vivid color, at x = `dark`. A quadratic from white at that slope, bent by
// `curve` to pass through the cusp (or, just before yellow, where the red
// channel's edge bends in, to follow that bend), stays above it: a color is
// inside while 1 / L − 1 ≥ x / light + curve / 4 × (x / light)². So each
// lightness keeps nearly all the chroma sRGB holds there: 90% or more at every
// hue but 107° to 109°, where the edge leaves white on the green channel and
// reaches the cusp on the red one: 81% there (gamut.test.ts).

/** Linear sRGB from OKLab's cone responses, cubed: one row per channel. */
export const SRGB = [
  [4.0767416621, -3.3077115913, 0.2309699292],
  [-1.2684380046, 2.6097574011, -0.3413193965],
  [-0.0041960863, -0.7034186147, 1.707614701],
];

/**
 * A neutral's channels in sRGB's encoding, weighted as luminance weighs them,
 * fall under its luminance's encoding (the browser blends text with them), by
 * this × its chroma² at most, at the neutral's tapers, any hue and lightness
 * (7.45 at worst: gamut.test.ts).
 */
export const ENCODED_GAP = 8;

/** Each cone's response per chroma at a hue: multiples of the hue's cosine and sine. */
const cone = (a: number, b: number) => CONES.map(([ca, cb]) => ca! * a + cb! * b);

/**
 * Near white, each channel is 1 less 3 × (1 − lightness) plus 3 × chroma ×
 * these multiples of the hue's cosine and sine: the channel reaching 1 first
 * gives the edge's slope there. To three decimals.
 */
const WHITE = SRGB.map((row) => [0, 1].map((axis) => Number(row.reduce((sum, weight, index) => sum + weight * CONES[index]![axis]!, 0).toFixed(3))));

/**
 * The hue's lightness per chroma toward black, as the greatest of three
 * curves, one per channel (each is where its channel reaches 0): multiples of
 * 1, the hue's cosine and sine, and for the first its cosine squared and its
 * cosine times its sine. Fitted to sRGB's edge from 0 to 360 degrees and
 * raised until it's never under it, so `dark` never takes more chroma than
 * sRGB holds.
 */
const SATURATION = [
  [-1.4282, -8.2004, -2.6653, -1.2221, -0.5991],
  [1.8117, 0.6567, 0.2636],
  [0.003, 0.0522, 4.8905],
];

/**
 * Just before blue's primary (264.1°), the red channel's edge drops at once:
 * past this hue its curve comes down this much per degree, so the curve keeps
 * up with the edge there and gives way to the green channel's after it.
 */
const BLUE = { from: 263.5, fall: 0.4 };

/**
 * Where the red channel's edge toward white bends in (just before yellow), its
 * curve there: its response's second order less its slope's square, as
 * multiples of cos², cos × sin and sin².
 */
const RED_BEND = [
  CONES.reduce((sum, [a], index) => sum + SRGB[0]![index]! * a! * a!, 0) - WHITE[0]![0]! ** 2,
  CONES.reduce((sum, [a, b], index) => sum + 2 * SRGB[0]![index]! * a! * b!, 0) - 2 * WHITE[0]![0]! * WHITE[0]![1]!,
  CONES.reduce((sum, [, b], index) => sum + SRGB[0]![index]! * b! * b!, 0) - WHITE[0]![1]! ** 2,
].map((value) => Number(value.toFixed(4)));

/** Where the red channel isn't the brightest near white, how fast its bend stops counting: per its slope's shortfall. */
const BEND_FADE = 10;

/** A cube root, as CSS takes it. */
const CUBE_ROOT = 0.333333;

/** A little inside every line, for the rounding of computed values. */
const SAFETY = 0.995;

/** The hue's numbers: its most chroma per lightness toward black, its slope toward white, and how far its edge there bends from that slope. */
interface Gamut {
  dark: number;
  light: number;
  curve: number;
}

/** The same, as CSS numbers. */
export type GamutCss = Record<keyof Gamut, string>;

/** The curve's bend at a hue, from its lines and its cosine and sine. */
function bend(a: number, b: number, dark: number, light: number): number {
  const white = SAFETY / light;
  // At the cusp, x = dark: what's left of 1 / L past the slope.
  const brightest = Math.max(...SRGB.map((row) => row.reduce((sum, weight, index) => sum + weight * (1 + dark * cone(a, b)[index]!) ** 3, 0)));
  const atCusp = (brightest ** CUBE_ROOT - 1 - white * dark) / (dark * dark);
  // Near white, where the red channel's edge bends in.
  const red = WHITE[0]![0]! * a + WHITE[0]![1]! * b;
  const nearWhite = RED_BEND[0]! * a * a + RED_BEND[1]! * a * b + RED_BEND[2]! * b * b + BEND_FADE * (red - white);
  return (4 * Math.max(atCusp, nearWhite) * light * light) / SAFETY;
}

/** The hue's numbers, as gamutCss() works them out. */
export function gamut(hueDegrees: number): Gamut {
  const angle = (hueDegrees * Math.PI) / 180;
  const [a, b] = [Math.cos(angle), Math.sin(angle)];
  const saturation = SATURATION.map(([one, cos, sin, cos2 = 0, cossin = 0]) => one! + cos! * a + sin! * b + cos2 * a * a + cossin * a * b);
  saturation[0] = saturation[0]! - Math.max(0, BLUE.fall * (hueDegrees - BLUE.from));
  const dark = SAFETY / Math.max(...saturation);
  const light = SAFETY / Math.max(...WHITE.map(([cos, sin]) => cos! * a + sin! * b));
  return { dark, light, curve: bend(a, b, dark, light) };
}

/**
 * The hue's numbers as CSS, at the hue whose cosine, sine and degrees are
 * `a`, `b` and `h` (CSS numbers), and the cone responses at its cusp, cubed,
 * which the curve is worked out from. Each reads the others where they're
 * worked out (`lines`, each a var()).
 */
export function gamutCss(a: string, b: string, h: string, lines: { dark: string; light: string; cusp: string[] }): GamutCss & { cusp: string[] } {
  const term = (multiple: number, of: string) => (multiple ? ` + ${multiple} * ${of}` : "");
  const saturation = SATURATION.map(
    ([one, cos, sin, cos2 = 0, cossin = 0]) => `${one}${term(cos!, a)}${term(sin!, b)}${term(cos2, `${a} * ${a}`)}${term(cossin, `${a} * ${b}`)}`,
  );
  saturation[0] = `${saturation[0]} - max(0, ${BLUE.fall} * (${h} - ${BLUE.from}))`;
  const white = WHITE.map(([cos, sin]) => `${cos} * ${a}${term(sin!, b)}`);
  const channels = SRGB.map((row) => row.map((weight, index) => `${weight} * ${lines.cusp[index]}`).join(" + "));
  const slope = `${SAFETY} / ${lines.light}`;
  const atCusp = `(pow(max(${channels.join(", ")}), ${CUBE_ROOT}) - 1 - ${slope} * ${lines.dark}) / (${lines.dark} * ${lines.dark})`;
  const [aa, ab, bb] = RED_BEND;
  const nearWhite = `${aa} * ${a} * ${a} + ${ab} * ${a} * ${b} + ${bb} * ${b} * ${b} + ${BEND_FADE} * (${white[0]} - ${slope})`;
  return {
    dark: `calc(${SAFETY} / max(${saturation.join(", ")}))`,
    light: `calc(${SAFETY} / max(${white.join(", ")}))`,
    curve: `calc(4 * max(${atCusp}, ${nearWhite}) * ${lines.light} * ${lines.light} / ${SAFETY})`,
    cusp: CONES.map(([ca, cb]) => `pow(1 + ${lines.dark} * (${ca} * ${a} + ${cb} * ${b}), 3)`),
  };
}

/**
 * The most chroma inside a hue's lines (CSS numbers) for a color whose
 * lightness is `n` less `lift` × its chroma (`lift` "0": at lightness `n`), as
 * CSS: its chroma per lightness x is the least of `dark` and the quadratic's
 * root, 2 × light × (1 − n) / (m + √(m² + curve × n × (1 − n))) with
 * m = n − lift × light, and its chroma n × x / (1 + lift × x), worked out
 * with no division by 0, at white or at black.
 */
export function insideCss(n: string, lift: string, lines: GamutCss): string {
  const flat = lift === "0";
  const m = flat ? n : `(${n} - ${lift} * ${lines.light})`;
  const span = `2 * ${lines.light} * (1 - ${n})`;
  const below = `max(${span} / ${lines.dark}, ${m} + sqrt(max(0, ${m} * ${m} + ${lines.curve} * ${n} * (1 - ${n}))))`;
  return flat ? `${n} * ${span} / ${below}` : `${n} * ${span} / (${below} + ${lift} * ${span})`;
}

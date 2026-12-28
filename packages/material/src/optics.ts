/**
 * What light does in a sheet of glass, from what the page's CSS says of it.
 * The CSS decides everything that makes what's on it legible: its fill, how
 * much of what's behind it it covers, and every ink. This only says how the
 * rest is bent, softened, toned and lit, in the numbers of Apple's two
 * materials, as liquid-glass read them from iOS 27: `clear`, which a material
 * with hardly any blur is, and `regular`, which one with more is. A material
 * between them is between them in everything. Lengths are CSS pixels.
 */

import { LIGHT_FILL_Y } from "surfacent-core/theme";
import type { Frame } from "./render/page.ts";

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

type Four = readonly [number, number, number, number];

/** What the CSS says of a sheet on this frame. */
export interface Material {
  /** Its fill, straight sRGB. */
  readonly fill: readonly number[];
  /** How much of what's behind it its fill covers. */
  readonly alpha: number;
  /** The luminance of its fill with its move, and without it: a hover brightens it, a press darkens it. */
  readonly tone: number;
  readonly rest: number;
  /** 1 for a light fill, which takes dark ink: the worst behind it is black. 0 for a dark one: white. */
  readonly light: number;
  /** How much of a light sheet's glass it has: as much as that, but for one on its way from one to the other. */
  readonly lit: number;
  /** How much of its paint shows: all of it, but for one that comes or goes. */
  readonly shown: number;
  /** Its clarity, by how much of its position it has. */
  readonly through: number;
  readonly blur: number;
  /** How frosted it is: 0 is Apple's clear glass, 1 its regular one (`frostOf`). */
  readonly frost: number;
  /** How far its edge bends, outwards (positive) or inwards. */
  readonly edge: number;
  /** How strong the page's highlights are: 1 at the setting's default. */
  readonly highlight: number;
  /** Clockwise from the top left. */
  readonly radii: Four;
}

/** How to draw it, as the glass shader takes it. */
export interface Look {
  /** Its centre and half its size, and its corners. */
  readonly shape: Four;
  readonly radii: Four;
  /** How far the bend leans from the edge's normal towards the centre. */
  readonly lean: number;
  /** The ray through the bevel: how far away from the middle the very edge looks, and how wide the bevel is. */
  readonly inner: readonly [amount: number, height: number];
  /** A second ray, mixed in over the edge's last pixel, and how dark the soft shade inside the edge is. */
  readonly outer: readonly [amount: number, height: number, share: number, shade: number];
  /** The blur's radius, half the sheet's shorter side, and the radius's share there and towards the edge. */
  readonly blur: Four;
  /** An unbent layer over it, softer: its radius, how much of what's lighter and of what's darker than it it takes away, and its share. */
  readonly frost: Four;
  /** The tone of what shows through: what white and black become, how vivid, and the white laid over it. */
  readonly face: Four;
  /** The lightest that what's behind it counts as, before that, and how much lighter the sheet's move makes it, after. */
  readonly range: readonly [brightest: number, move: number];
  /** On a large sheet, what's beyond its edge, seen in it: how far, how soft, how much, and whether in what's light (1) or dark (0). */
  readonly bleed: Four;
  readonly fill: Four;
  /** The tone every ink on it was found for, sRGB encoded, and its side: never darker where it's light (1), never lighter where it's dark. Then how far from the good end a point can be before it's held to it. */
  readonly promise: readonly [tone: number, light: number, farthest: number];
  /** The dark hairline around it: the cosine of how far round it goes from the sides, and how strong it is. */
  readonly rim: readonly [spread: number, strength: number];
  /** The light along its top and bottom: the cosines of how far round its line and its band go, and how strong it is. */
  readonly lit: readonly [line: number, band: number, strength: number];
  /** What that light does to what's there: how vivid, how light, and what it adds. */
  readonly glint: readonly [vivid: number, gain: number, lift: number];
  readonly shown: number;
}

const { PI, abs, cos, max, min, sign } = Math;
const unit = (value: number) => min(1, max(0, value));
const mix = (a: number, b: number, share: number) => a + (b - a) * share;
/** The same of several numbers. */
const blend = <T extends readonly number[]>(a: T, b: T, share: number) => a.map((value, index) => mix(value, b[index]!, share)) as unknown as T;

/** The share of a colored fill that stays whatever is behind it, and gives the sheet its color. A neutral one's tone is the glass's own. */
const TINT = 0.75;
/** The channels of a fill are this far apart where it starts to count as colored, and where it does. */
const NEUTRAL = 0.03;
const COLORED = 0.09;
/** How much more a move shows on glass than on a solid surface: what's behind it hides some of it. */
const MOVES = 2;

const decoded = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const encoded = (y: number) => (y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055);
/** The luminance of a color, sRGB encoded. */
const toneOf = ([r, g, b]: readonly number[]) => encoded(0.2126 * decoded(r) + 0.7152 * decoded(g) + 0.0722 * decoded(b));

/** The blur a material has at the ground's level up to which its glass is clear, and from which it's frosted. */
const CLEAR = 0.75;
const FROSTED = 2.5;
/** How frosted a sheet is, from how soft what's behind it looks there and how many levels above the ground it is, which soften it as much again each. */
export const frostOf = (blur: number, height: number): number => unit((blur / (1 + max(0, height)) - CLEAR) / (FROSTED - CLEAR));

/** How far a ray goes for an edge that bends this much: Apple's `reach` at 1, and never close to the other side. */
const push = (side: number, edge: number, reach: number): number => sign(edge) * min(reach * abs(edge), 0.75 * side);

/**
 * The bend of a sheet whose shorter side is `side`, in Apple's proportions times
 * the material's own: how far from where it is its very edge looks, towards the
 * middle where it rises (positive) and away from it where it sinks, and how far
 * from the edge that fades out (`bendAt`).
 */
export const bevelOf = (side: number, edge: number, frost: number): readonly [reach: number, width: number] => [
  push(side, edge, min(side * mix(0.65, 0.5, frost), 60)),
  min(side * mix(0.36, 0.25, frost), 20),
];

/** The share of the edge's bend that's left at a distance from it, as in the shader: a quarter circle's. */
export const bendAt = (distance: number, width: number): number => {
  const share = min(1, max(0, distance / width));
  return 1 - Math.sqrt((2 - share) * share);
};

/** The tone of what shows through glass this light and this frosted: what white and black become, how vivid, and the white laid over it. */
const faceOf = (lit: number, frost: number): Four => blend<Four>([1.08, 0.125, 1.06, 0], blend<Four>([1.125, 0.125, 1.3, 0], [1.03, 0.4, 1.2, 0.2], lit), frost);

/** The shorter side up to which glass is small enough to turn as light, or as dark, as what's behind it: Apple's bars and buttons. */
export const TURNS = 88;
/** How much further than where it turned what's behind it has to go for it to turn back. */
const BACK = 0.2;
/** The tone past which dark text has more contrast than light text. */
const SWITCH = encoded(LIGHT_FILL_Y);

/**
 * How light what's behind small glass has to be (sRGB encoded) for it to be
 * dark, and to be light: between the two it stays as it is. On a dark page
 * it's Apple's, only over what's nearly white, since light text reads on a
 * mid tone better than its ratio says. For the same reason, on a light one
 * dark text stops sooner than Apple's, which is nearly black: where what shows
 * through the glass has more contrast with light text.
 */
export function turnsAt(light: number, frost: number): readonly [dark: number, light: number] {
  if (light < 0.5) return [0.9 - BACK, 0.9];
  const [white, black, , veil] = faceOf(1, frost);
  const dark = max(0.1, ((SWITCH - veil) / (1 - veil) - black) / (white - black));
  return [dark, dark + BACK];
}

/** How to draw a sheet of this size, or null where it lets nothing through: its CSS draws it then. */
export function lookOf(material: Material, width: number, height: number): Look | null {
  const { fill, alpha, tone, rest, light, lit, shown, through, blur, frost, edge, highlight, radii } = material;
  if (width < 1 || height < 1 || shown <= 0 || through <= 0) return null;
  const side = min(width, height);
  // Small glass (a button) turns into large glass (a menu) between 64 and 160 pixels.
  const large = unit((side - 64) / 96);
  const [reach, bevel] = bevelOf(side, edge, frost);
  const strength = min(1, abs(edge));
  // Its fill where it's all there: as opaque as its text needs, but for its clarity.
  const opaque = alpha / shown;
  const colored = unit((max(...fill.slice(0, 3)) - min(...fill.slice(0, 3)) - NEUTRAL) / (COLORED - NEUTRAL));
  const covered = 1 - through * (1 - TINT * colored);

  const face = faceOf(lit, frost);
  const brightest = mix(1, mix(max(0.35, 0.6 * (1 - large)), 0.94, lit), frost);
  const [white, black, , veil] = face;
  /** The farthest tone what shows through can have, black under a light sheet and white under a dark one, and with the fill over it. */
  const worst = min(1, (1 - veil) * (light > 0.5 ? black : black + (white - black) * brightest) + veil);
  const over = covered * toneOf(fill) + (1 - covered) * worst;

  const line = mix((80 * PI) / 180, PI / 2, unit((side - 96) / 96));
  return {
    shape: [width / 2, height / 2, width / 2, height / 2],
    radii: radii.map((radius) => min(radius, side / 2)) as unknown as Four,
    lean: large > 0 ? 0.5 * frost : 0,
    inner: [-reach, bevel],
    outer: [push(side, edge, max(16, side / 4)), max(16, side / 5), 0.6 * strength * frost, 0.06 * strength * frost],
    // The bent layer is sharper than the unbent one over it.
    blur: [blur * mix(0.75, 0.625, frost), side / 2, mix(1, 0.8 * large, frost), mix(0.5, 0.4 * large, frost)],
    frost: [blur, 0.9 * frost * (1 - lit), 0.9 * frost * lit, 0.5 * frost],
    face,
    range: [brightest, MOVES * (encoded(min(1, tone)) - encoded(min(1, rest)))],
    bleed: [0.35 * side, 0.5 * min(0.35 * side, 160), mix(0.8, 0.5, lit) * large * frost, lit],
    fill: [fill[0]!, fill[1]!, fill[2]!, covered],
    promise: [opaque * toneOf(fill) + (1 - opaque) * (1 - light), light, light > 0.5 ? 1 - over : over],
    rim: [mix(cos((75 * PI) / 180), cos((106 * PI) / 180), frost * lit), strength],
    lit: [cos(line), cos(0.65 * line), strength * highlight],
    glint: blend([1.3333, 1.2667, 0.2], [1.1765, 0.9118, 0.1471], frost),
    shown,
  };
}

/** The softest any of what shows through it is. */
export const softestOf = ({ blur, frost, bleed }: Look): number => max(blur[0], frost[3] > 0 ? frost[0] : 0, bleed[2] > 0 ? bleed[1] : 0);

/** Texels per CSS pixel the page is put together at behind it. The softer the glass, the fewer it takes. */
export function densityOf({ blur: [radius, , share], frost }: Look, pixelRatio: number): number {
  if (frost[3] < 0.25 && radius < 2) return pixelRatio;
  return radius * share > 2 ? 0.75 : min(1.5, max(1, pixelRatio));
}

/** Texels per CSS pixel the page is drawn at for it: as many, or two that become one evenly. */
export function pageDensityOf(look: Look, pixelRatio: number): number {
  const density = densityOf(look, pixelRatio);
  return density < 1 ? 2 * density : density;
}

/** How far beyond its edge it looks. */
const reachOf = (look: Look): number => max(0, look.inner[0], look.outer[2] > 0 ? look.outer[0] : 0, look.bleed[2] > 0 ? look.bleed[0] : 0) + 2 * softestOf(look) + 2;

/**
 * The part of the page a sheet can show, in viewport pixels. It starts on a
 * whole texel, so that what is behind a moving sheet keeps still in it.
 */
export function areaOf({ x, y, scaleX, scaleY, originX, originY, look }: Frame, pixelRatio: number): Box {
  const [centreX, centreY, halfX, halfY] = look.shape;
  const reach = reachOf(look);
  const density = densityOf(look, pixelRatio);
  const snap = (value: number) => Math.floor(value * density) / density;
  return {
    x: snap(x + (originX + centreX - halfX - reach) * scaleX),
    y: snap(y + (originY + centreY - halfY - reach) * scaleY),
    width: Math.ceil(2 * (halfX + reach) * scaleX) + 2,
    height: Math.ceil(2 * (halfY + reach) * scaleY) + 2,
  };
}

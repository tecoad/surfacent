/**
 * What light does in a sheet of glass, from what the page's CSS says of it.
 * The CSS decides everything that makes what's on it legible: its fill, how
 * much of what's behind it it covers, and every ink. This only says how the
 * rest is bent, softened and lit. Lengths are CSS pixels.
 */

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
  /** 1 for a light fill, which takes dark ink: the worst behind it is black. 0 for a dark one: white. */
  readonly light: number;
  /** How much of its paint shows: all of it, but for one that comes or goes. */
  readonly shown: number;
  /** Its clarity, by how much of its position it has. */
  readonly through: number;
  readonly blur: number;
  /** How far its edge bends, outwards (positive) or inwards. */
  readonly edge: number;
  /** How much more vivid what shows through is. */
  readonly vivid: number;
  /** How strong the page's highlights are, 0 to 1, and where its light comes from, in radians, counterclockwise from the right. */
  readonly highlight: number;
  readonly from: number;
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
  /** A second ray, mixed in over the edge's last pixel. */
  readonly outer: readonly [amount: number, height: number, share: number, none: number];
  /** The blur's radius, half the sheet's shorter side, how much less soft it is along the edge, and how vivid. */
  readonly soft: Four;
  readonly fill: Four;
  /** The tone every ink on it was found for, sRGB encoded, and its side: never darker where it's light (1), never lighter where it's dark. */
  readonly promise: readonly [tone: number, light: number];
  /** Where the light comes from, how much of it the far edge gives back, and how strong it is. */
  readonly lit: Four;
  readonly shown: number;
}

const { abs, cos, exp, max, min, sign, sin } = Math;

/** The share of the fill its text needs that stays whatever is behind it, and gives the sheet its color. The rest is found point by point. */
const TINT = 0.35;

const decoded = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const encoded = (y: number) => (y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055);
/** The luminance of a color, sRGB encoded. */
const toneOf = ([r, g, b]: readonly number[]) => encoded(0.2126 * decoded(r) + 0.7152 * decoded(g) + 0.0722 * decoded(b));

/** How far the very edge looks from where it is: `far` for each unit of bend at first, and never past the middle of the sheet. */
const push = (side: number, bend: number, far: number): number => (sign(bend) * side * (1 - exp((-2 * far * abs(bend)) / side))) / 2;

/**
 * The bend of a sheet whose shorter side is `side`, in Apple's proportions times
 * the material's own: how far from where it is its very edge looks, towards the
 * middle where it rises (positive) and away from it where it sinks, and how far
 * from the edge that fades out (`bendAt`).
 */
export const bevelOf = (side: number, edge: number): readonly [reach: number, width: number] => [push(side, edge, 60), min(side / 4, 20)];

/** The share of the edge's bend that's left at a distance from it, as in the shader: a quarter circle's. */
export const bendAt = (distance: number, width: number): number => {
  const share = min(1, max(0, distance / width));
  return 1 - Math.sqrt((2 - share) * share);
};

/** How to draw a sheet of this size, or null where it lets nothing through: its CSS draws it then. */
export function lookOf(material: Material, width: number, height: number): Look | null {
  const { fill, alpha, light, shown, through, blur, edge, vivid, highlight, from, radii } = material;
  if (width < 1 || height < 1 || shown <= 0 || through <= 0) return null;
  const side = min(width, height);
  const [reach, bevel] = bevelOf(side, edge);
  const strength = min(1, abs(edge));
  // Its fill where it's all there: as opaque as its text needs, but for its clarity.
  const opaque = alpha / shown;
  const needs = 1 - (1 - opaque) / through;
  // A recess's edges catch the light the other way round.
  const facing = edge < 0 ? -1 : 1;
  return {
    shape: [width / 2, height / 2, width / 2, height / 2],
    radii: radii.map((radius) => min(radius, side / 2)) as unknown as Four,
    lean: side > 64 ? 0.5 : 0,
    inner: [-reach, bevel],
    outer: [push(side, edge, max(16, side / 4)), max(16, side / 5), 0.6 * strength, 0],
    soft: [blur, side / 2, strength, vivid],
    fill: [fill[0], fill[1], fill[2], 1 - through * (1 - TINT * needs)],
    promise: [opaque * toneOf(fill) + (1 - opaque) * (1 - light), light],
    lit: [cos(from) * facing, -sin(from) * facing, 0.6, strength * highlight],
    shown,
  };
}

/** Texels per CSS pixel the page is put together at behind it. The softer the glass, the fewer it takes. */
export const densityOf = ({ soft: [blur] }: Look, pixelRatio: number): number => (blur < 2 ? pixelRatio : 0.75);

/** Texels per CSS pixel the page is drawn at for it: as many, or two that become one evenly. */
export function pageDensityOf(look: Look, pixelRatio: number): number {
  const density = densityOf(look, pixelRatio);
  return density < 1 ? 2 * density : density;
}

/** How far beyond its edge it looks. */
const reachOf = ({ inner, outer, soft: [blur] }: Look): number => max(0, inner[0], outer[0]) + 2 * blur + 2;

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

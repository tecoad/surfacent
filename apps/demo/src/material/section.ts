import { useLayoutEffect, useState, type RefObject } from "react";
import { bendAt, bevelOf, frostOf } from "surfacent-material/optics";

// The page cut from the side. Every surface marked with data-cut in a stage is
// read as surfacent has it now, its level and what its material does, so the
// drawing says what the page does: a move, a setting or the dimmer changes both.

/** A surface in the cut. Lengths across are the page's own pixels, from the stage's left edge. */
export interface Slab {
  from: number;
  to: number;
  /** How many levels above the page it is. */
  level: number;
  /** How many of them it rises from what it sits on. */
  rise: number;
  /** Part of the sheet it sits on, a line or a recess in it, rather than a piece of its own. */
  part: boolean;
  /** The color it's of, if any. */
  color?: string;
  /** The share of the light that goes through it: 0 where it's solid. */
  through: number;
  /** How soft that light comes out, in pixels. */
  blur: number;
  /** How far from its edge the edge itself looks, inwards where it's positive, and how wide the bend is. */
  bend: number;
  bevel: number;
  /** How far its shadow falls, and how far of that goes along the cut. */
  shadow: number;
  aside: number;
  /** The contrast of its text over the worst that could be behind it. */
  contrast: number;
}

export interface Section {
  width: number;
  slabs: Slab[];
}

const NONE: Section = { width: 0, slabs: [] };

let pixel: OffscreenCanvasRenderingContext2D | null = null;
const lights = new Map<string, number>();

/** The luminance of any CSS color. */
function luminance(color: string): number {
  const known = lights.get(color);
  if (known !== undefined) return known;
  pixel ??= new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
  pixel.fillStyle = color;
  pixel.fillRect(0, 0, 1, 1);
  const [r, g, b] = [...pixel.getImageData(0, 0, 1, 1).data].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number, number];
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (lights.size > 200) lights.clear();
  lights.set(color, light);
  return light;
}

/** What surfacent's CSS says of a surface: these are its internal numbers, which only a page about them reads. */
function slabOf(element: HTMLElement, left: number): Slab {
  const style = getComputedStyle(element);
  const number = (name: string) => Number.parseFloat(style.getPropertyValue(name)) || 0;
  const box = element.getBoundingClientRect();
  const level = number("--_surface-z");
  const rise = number("--_surface-dz-rest") + number("--_surface-dz-move");
  const sheet = element.dataset.material !== undefined;
  const through = sheet ? number("--_material-open") * number("--_surface-through") : 0;
  const [bend, bevel] = bevelOf(Math.min(box.width, box.height), through ? number("--_material-edge") : 0, frostOf(number("--_material-soft"), level));
  const shadow = Math.max(0, level) * number("--config-surface-shadow-distance") * Math.sign(Math.max(0, rise));
  const [behind, ink] = [number("--_surface-luminance"), luminance(style.color)];
  return {
    from: box.left - left,
    to: box.right - left,
    level,
    rise,
    part: !sheet && rise <= 0 && element.parentElement?.closest("[data-cut]") != null,
    color: element.dataset.color,
    through,
    blur: through ? number("--_material-soft") : 0,
    bend,
    bevel,
    shadow,
    aside: -Math.cos((number("--config-surface-light") * Math.PI) / 180) * shadow,
    contrast: (Math.max(behind, ink) + 0.05) / (Math.min(behind, ink) + 0.05),
  };
}

function read(stage: HTMLElement): Section {
  const { left, width } = stage.getBoundingClientRect();
  return { width, slabs: [...stage.querySelectorAll<HTMLElement>("[data-cut]")].map((element) => slabOf(element, left)) };
}

/** A step of `share` from one drawing to another, and whether it's there. */
function toward(from: Section, to: Section, share: number): [Section, boolean] {
  if (share >= 1 || from.width !== to.width || from.slabs.length !== to.slabs.length) return [to, true];
  let there = true;
  const slabs = to.slabs.map((slab, index) => {
    const now: Slab = { ...slab };
    for (const key of ["level", "rise", "through", "blur", "bend", "shadow", "aside"] as const) {
      const at = from.slabs[index]![key];
      const next = at + (slab[key] - at) * share;
      if (Math.abs(slab[key] - next) > 0.01) {
        now[key] = next;
        there = false;
      }
    }
    return now;
  });
  return [{ ...to, slabs }, there];
}

/** How long the drawing takes to follow, in milliseconds: about the page's own motion. */
const FOLLOW = 45;
const EVENTS = ["pointerover", "pointerout", "pointerdown", "pointerup", "pointercancel", "focusin", "focusout", "keydown", "keyup"] as const;

/** The cut through a stage's surfaces, as they are now, easing as they move. */
export function useSection(stage: RefObject<HTMLElement | null>): Section {
  const [section, setSection] = useState(NONE);
  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let shown = NONE;
    let frame = 0;
    let last = 0;
    // The page eases into a change, and its numbers with it: it's read until both are there.
    let until = 0;
    const step = (now: number) => {
      const target = read(element);
      const [next, there] = toward(shown, target, still.matches ? 1 : 1 - Math.exp((last - now) / FOLLOW));
      last = now;
      shown = next;
      setSection(next);
      frame = there && now > until ? 0 : requestAnimationFrame(step);
    };
    const wake = () => {
      until = performance.now() + 400;
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    };
    shown = read(element);
    setSection(shown);
    wake();
    for (const event of EVENTS) element.addEventListener(event, wake);
    const sizes = new ResizeObserver(wake);
    sizes.observe(element);
    // The toolbar's settings and dimmer are on <html>, a saved one in the page's stylesheet, a material on its element.
    const changes = new MutationObserver(wake);
    changes.observe(document.documentElement, { attributes: true });
    changes.observe(document.head, { childList: true, characterData: true, subtree: true });
    changes.observe(element, { attributes: true, attributeFilter: ["data-material"], subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      for (const event of EVENTS) element.removeEventListener(event, wake);
      sizes.disconnect();
      changes.disconnect();
    };
  }, [stage]);
  return section;
}

/** A ray's way down: where it is across, and how wide it has spread, at each height it passes. */
export type Ray = { x: number; y: number; spread: number }[];

/** The slab's place in the drawing, in pixels from the top. */
export type Placed = Slab & { top: number };

/** About how far apart the rays are. */
const APART = 7;
/** How far from a sheet's edge it has more of them, since the bend is steep there: the one on the edge shows all of it. */
const EDGE = [0, 1.2];

/** Where the rays come down: over all of the drawing, alike on both sides of every surface, and the ones a sheet's edges add. */
export function raysOver(width: number, slabs: readonly Slab[]): { x: number; added: boolean }[] {
  const edges = [...new Set([0, width, ...slabs.flatMap(({ from, to }) => [from, to])])].toSorted((a, b) => a - b);
  const all = edges.slice(1).flatMap((to, index) => {
    const from = edges[index]!;
    const count = Math.max(1, Math.round((to - from) / APART));
    return Array.from({ length: count }, (_, at) => ({ x: from + ((at + 0.5) * (to - from)) / count, added: false }));
  });
  const added = slabs.filter(({ bend }) => Math.abs(bend) > 0.5).flatMap(({ from, to }) => EDGE.flatMap((far) => [from + far, to - far]));
  return [...all, ...added.map((x) => ({ x, added: true }))];
}

/**
 * The way a ray down at `x` takes to the ground under it, at `floor`: each
 * sheet it goes through sends it aside, as much as its edge bends there, and
 * softens it. A solid surface stops it. `slabs` are pieces, the highest first.
 */
export function trace(x: number, slabs: readonly Placed[], floor: number): { ray: Ray; entry: number | null; through: number } {
  const passed: { top: number; aside: number; blur: number }[] = [];
  let through = 1;
  const at = (y: number) =>
    passed.reduce(
      (now, { top, aside, blur }) => {
        const share = floor > top ? (y - top) / (floor - top) : 1;
        return { x: now.x + aside * share, y, spread: now.spread + blur * share };
      },
      { x, y, spread: 0 },
    );
  const ray: Ray = [];
  let entry: number | null = null;
  for (const { from, to, top, through: share, bend, bevel, blur } of slabs) {
    // What's lower than the ground here is in a recess elsewhere.
    if (top >= floor) break;
    const here = at(top);
    if (here.x < from || here.x > to) continue;
    entry ??= top;
    ray.push(here);
    if (share <= 0.001) return { ray, entry, through: 0 };
    through *= share;
    passed.push({ top, blur, aside: bend * (bendAt(here.x - from, bevel) - bendAt(to - here.x, bevel)) });
  }
  ray.push(at(floor));
  return { ray, entry, through };
}

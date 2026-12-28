/** One sheet that is drawn: an element, what its CSS says of it, and the canvas under its content. */

import { HIGHLIGHT } from "surfacent-core/edge";
import { GROUND, LIGHT_FILL_L, NEUTRAL_ID } from "surfacent-core/theme";
import { length } from "./capture/css.ts";
import { parseColor } from "./capture/gradient.ts";
import { numberOf } from "./find.ts";
import { frostOf, lookOf, TURNS, turnsAt } from "./optics.ts";
import type { Box, Material } from "./optics.ts";
import type { Frame } from "./render/page.ts";
import { DRAWN, layerCss, OURS, sheetOf, TURNED } from "./styles.ts";

/** How far around its element the canvas goes, in CSS pixels: the hairline is just outside it. */
const MARGIN = 2;

/** How long glass takes to go from light to dark, in milliseconds, as Apple's does. */
const CHANGES = 300;
const still = matchMedia("(prefers-reduced-motion: reduce)");

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Where an element is in the viewport, and how much it's scaled. */
interface Place extends Box {
  readonly scaleX: number;
  readonly scaleY: number;
}

function placeOf(element: HTMLElement): Place {
  const { x, y, width, height } = element.getBoundingClientRect();
  const scale = (shown: number, laid: number) => (laid > 0 && Math.abs(shown - laid) > 0.5 ? shown / laid : 1);
  const scaleX = scale(width, element.offsetWidth);
  const scaleY = scale(height, element.offsetHeight);
  return { x, y, width: width / scaleX, height: height / scaleY, scaleX, scaleY };
}

/** Everything an element's transforms, and those around it, do: how far they move it, and whether they turn it. */
function transformsOf(element: HTMLElement): { x: number; y: number; turned: boolean } {
  let [x, y, turned] = [0, 0, false];
  for (let at: Element | null = element; at; at = at.parentElement) {
    const { transform, translate, rotate } = getComputedStyle(at);
    if (transform !== "none") {
      const matrix = new DOMMatrixReadOnly(transform);
      x += matrix.e;
      y += matrix.f;
      turned ||= !matrix.is2D || Math.abs(matrix.b) + Math.abs(matrix.c) > 1e-4;
    }
    if (translate !== "none") {
      const [across = "0px", down = "0px"] = translate.split(" ");
      const { offsetWidth = 0, offsetHeight = 0 } = at as Partial<HTMLElement>;
      x += length(across, offsetWidth);
      y += length(down, offsetHeight);
    }
    turned ||= rotate !== "none";
  }
  return { x, y, turned };
}

/** In the viewport, and how far the page was scrolled then. */
interface Covered extends Box {
  readonly scrollX: number;
  readonly scrollY: number;
}

let ids = 0;
/** The shadow roots made for sheets: an element keeps the one it got. */
const roots = new WeakMap<HTMLElement, ShadowRoot>();
let styles: CSSStyleSheet | undefined;

/**
 * Where a sheet's layer goes: in a shadow root with the element's content in a
 * slot, where neither the app's selectors (`:first-child`) nor its framework
 * see it, or, in an element that can't have one (a button, a link), as its
 * first child.
 */
function rootOf(host: HTMLElement): HTMLElement | ShadowRoot {
  const known = roots.get(host);
  if (known) return known;
  try {
    const root = host.attachShadow({ mode: "closed" });
    root.adoptedStyleSheets = [(styles ??= sheetOf(layerCss))];
    root.append(document.createElement("slot"));
    roots.set(host, root);
    return root;
  } catch {
    return host;
  }
}

export class Sheet {
  readonly id = ++ids;
  readonly host: HTMLElement;
  readonly canvas = document.createElement("canvas");
  readonly #layer = document.createElement(OURS);
  /** The light and the line on a plain sheet's edge, which fade as this one bends. */
  readonly #plain = document.createElement("i");
  place: Place = { x: 0, y: 0, width: 0, height: 0, scaleX: 1, scaleY: 1 };
  /** The part of the page that was drawn for it last. */
  covered: Covered | undefined;
  #material: Omit<Material, "lit"> | undefined;
  /** How light what's behind it is (0 to 1), once it's known. */
  #behind: number | undefined;
  /** The page around it is light (1) or dark (0), where it may turn the other way. */
  #page: number | undefined;
  #turned = false;
  /** The luminance of its fill without its move, and whether it's still on its way there from what it was. */
  #rest: number | undefined;
  #passing = false;
  /** How much of a light sheet's glass it has, and when that last moved. */
  #lit: number | undefined;
  #time = 0;
  /** How far transforms move its element. Only known when that isn't on a whole pixel. */
  #shift = { x: 0, y: 0 };
  /** The canvas's style, and how strong the plain light is; none while its CSS draws it. */
  #style: Record<string, string> | undefined;
  #written = "";

  constructor(host: HTMLElement) {
    this.host = host;
    this.#layer.setAttribute("aria-hidden", "true");
    this.#layer.append(this.canvas, this.#plain);
    this.#layer.hidden = true;
    this.attach();
  }

  attach(): void {
    rootOf(this.host).prepend(this.#layer);
  }

  get attached(): boolean {
    return this.#layer.isConnected;
  }

  /** Whether it's still on its way from light to dark, or back. */
  get changing(): boolean {
    return this.#material !== undefined && this.#lit !== this.#material.light;
  }

  /** Reads where it is. */
  measure(): void {
    this.place = placeOf(this.host);
  }

  /** Reads what only changes with the page's styles. */
  restyle(): void {
    const { host, place } = this;
    const whole = (value: number) => Number.isInteger(round(value * devicePixelRatio));
    this.#shift = { x: 0, y: 0 };
    if (place.scaleX !== 1 || place.scaleY !== 1 || !whole(place.x) || !whole(place.y)) {
      const { x, y, turned } = transformsOf(host);
      this.#shift = { x, y };
      // What's behind a turned sheet isn't upright in it: its CSS does that right.
      if (turned) return void (this.#material = undefined);
    }
    const style = getComputedStyle(host);
    const number = (name: string) => numberOf(style, name);
    const position = number("--_surface-position-now");
    const around = host.parentElement;
    // Only a small, neutral one turns: a color stays what it is, and on a sheet that turned everything has.
    const turns = around && Math.min(place.width, place.height) <= TURNS && number("--_surface-pigment") === NEUTRAL_ID && !around.closest(`[${TURNED}]`);
    const page = turns ? Number(numberOf(getComputedStyle(around), GROUND) > LIGHT_FILL_L) : undefined;
    // What was behind it on a page of the other side says nothing of this one: it goes with the page until that's known.
    if (page !== this.#page) [this.#page, this.#behind, this.#turned] = [page, undefined, false];
    // A page that goes from light to dark takes every fill along, which is no move of the sheet's: its move is then the one it lands with.
    const [now, landed, rest] = [number("--_surface-l-now"), number("--_surface-l"), number("--_surface-y-rest")];
    this.#passing = Math.abs(now - landed) > 1e-4 && (this.#passing || (this.#rest !== undefined && rest !== this.#rest));
    this.#rest = rest;
    const radius = (corner: string) =>
      corner.endsWith("%") ? (Number.parseFloat(corner) / 100) * Math.min(host.offsetWidth, host.offsetHeight) : Number.parseFloat(corner);
    this.#material = {
      fill: parseColor(getComputedStyle(this.#layer).color),
      alpha: number("--_surface-alpha-now"),
      tone: number("--_surface-y") * (this.#passing ? (landed / Math.max(now, 0.01)) ** 3 : 1),
      rest,
      light: number("--_material-light-now"),
      shown: number("--_surface-shown-now"),
      through: number("--_material-clarity-now") * position,
      blur: number("--_material-soft"),
      frost: frostOf(number("--_material-soft"), number("--_surface-z")),
      edge: number("--_material-edge"),
      // At its default, the page's highlight lights an edge as much as Apple's.
      highlight: number("--config-surface-highlight") / HIGHLIGHT,
      radii: [radius(style.borderTopLeftRadius), radius(style.borderTopRightRadius), radius(style.borderBottomRightRadius), radius(style.borderBottomLeftRadius)],
    };
  }

  /** Takes in how light what's behind it is, as it was asked on a page that's light (1) or dark (0). */
  learn(luma: number, page: number): void {
    if (page === this.#page) this.#behind = luma;
  }

  /** Takes the side of what's behind it, where that's clear and it may. */
  #turn(frost: number): void {
    if (this.#page === undefined || this.#behind === undefined) return;
    const [dark, light] = turnsAt(this.#page, frost);
    if (this.#behind < dark) this.#turned = this.#page === 1;
    else if (this.#behind > light) this.#turned = this.#page === 0;
  }

  /** Moves on from light to dark, or back. */
  #change(light: number): number {
    const now = performance.now();
    // Between one frame and the next: it may have been a while since the last one.
    const step = still.matches ? 1 : Math.min(32, now - this.#time) / CHANGES;
    const from = this.#lit ?? light;
    this.#time = now;
    return (this.#lit = from + Math.max(-step, Math.min(step, light - from)));
  }

  /** What to draw for it now, on whole pixels of the display, or nothing where its CSS does. `put` moves the canvas there. */
  frame(pixelRatio: number): Frame | undefined {
    const { place, host } = this;
    const material = this.#material && { ...this.#material, lit: this.#change(this.#material.light) };
    if (material) this.#turn(material.frost);
    const look = material && lookOf(material, place.width, place.height);
    this.#style = undefined;
    if (!look) return undefined;
    const snap = (value: number) => Math.round(value * pixelRatio) / pixelRatio;
    const flat = place.scaleX === 1 && place.scaleY === 1;
    const x = flat ? snap(place.x - MARGIN) - place.x : -MARGIN;
    const y = flat ? snap(place.y - MARGIN) - place.y : -MARGIN;
    const width = Math.ceil((place.width + 2 * MARGIN) * pixelRatio) / pixelRatio;
    const height = Math.ceil((place.height + 2 * MARGIN) * pixelRatio) / pixelRatio;
    // Browsers put a canvas on a whole pixel first and transform it after, so the fraction that
    // its host has from transforms can only be taken out by one.
    const laid = { x: place.x - this.#shift.x, y: place.y - this.#shift.y };
    const left = snap(laid.x - MARGIN) - laid.x;
    const top = snap(laid.y - MARGIN) - laid.y;
    this.#style = {
      left: `${round(left - host.clientLeft)}px`,
      top: `${round(top - host.clientTop)}px`,
      translate: `${round(x - left)}px ${round(y - top)}px`,
      // As large as its picture, and made smaller: that way its sides are whole numbers.
      width: `${Math.round(width * pixelRatio)}px`,
      height: `${Math.round(height * pixelRatio)}px`,
      scale: String(1 / pixelRatio),
      opacity: String(round(1 - look.rim[1])),
    };
    return {
      id: this.id,
      x: place.x + x * place.scaleX,
      y: place.y + y * place.scaleY,
      scaleX: place.scaleX,
      scaleY: place.scaleY,
      width,
      height,
      originX: -x,
      originY: -y,
      look,
      asks: this.#page,
    };
  }

  /** Shows the frame's picture in place of what its CSS draws, or gives it back to it. Says whether that changed what its CSS draws. */
  put(): boolean {
    const turned = this.#turned && this.#style !== undefined;
    if (this.host.hasAttribute(TURNED) !== turned) this.host.toggleAttribute(TURNED, turned);
    const written = JSON.stringify(this.#style ?? {});
    if (written === this.#written) return false;
    this.#written = written;
    const drawn = this.#style !== undefined;
    const changed = this.#layer.hidden === drawn;
    this.#layer.hidden = !drawn;
    this.host.toggleAttribute(DRAWN, drawn);
    if (!this.#style) return changed;
    const { opacity, ...box } = this.#style;
    Object.assign(this.canvas.style, box);
    this.#plain.style.opacity = opacity;
    return changed;
  }

  /** Leaves it to its CSS. */
  clear(): void {
    this.#style = undefined;
    this.put();
  }

  remove(): void {
    this.#layer.remove();
    this.host.removeAttribute(DRAWN);
    this.host.removeAttribute(TURNED);
  }
}

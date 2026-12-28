/**
 * Keeps the drawn sheets of a page up to date: watches the page, draws what changed of it, follows
 * what moves, and has the glass over it drawn in the same frame.
 */

import { overlaps } from "./capture/css.ts";
import { Live } from "./capture/live.ts";
import { forgetDrawing, whenPicturesLoad } from "./capture/pictures.ts";
import { SpaceMap } from "./capture/spaces.ts";
import type { Space } from "./capture/spaces.ts";
import { forgetFonts } from "./capture/text.ts";
import { Tiles } from "./capture/tiles.ts";
import { inToolbar, Walk } from "./capture/walk.ts";
import type { Window } from "./capture/walk.ts";
import { bentSheets } from "./find.ts";
import { Loop } from "./loop.ts";
import { areaOf, pageDensityOf } from "./optics.ts";
import type { Box } from "./optics.ts";
import { spaceSize } from "./render/page.ts";
import type { Frame, Layer } from "./render/page.ts";
import { Renderer } from "./render/renderer.ts";
import { Sheet } from "./sheet.ts";
import { DRAWN, isOurs, pageCss, sheetOf } from "./styles.ts";

/** Pixels of page drawn around a sheet that moves by itself, so it isn't drawn again every frame. */
const roam = 96;
/** The loop goes on this long after the last sign of movement, in milliseconds. */
const linger = 300;
/** What an animation may change without its element having to be drawn again. */
const followable = /^(transform|translate|scale|opacity|offset|computedOffset|easing|composite)$/;

class Engine {
  readonly #renderer = new Renderer({
    lost: () => this.#giveBack(),
    restored: () => {
      this.#tiles.reset();
      this.#live.reset();
      this.invalidate();
    },
    changed: () => this.invalidate(),
  });
  /** What plays under a sheet. */
  readonly #live = new Live(this.#renderer, () => this.wake());
  readonly #tiles = new Tiles(this.#renderer, this.#live);
  readonly #sheets = new Map<Element, Sheet>();
  readonly #spaces = new SpaceMap();
  readonly #animated = new Set<Element>();
  /** What the page paints may be different, and so may its styles. */
  #dirty = true;
  #restyle = true;
  /** Something on the page may be animating. */
  #animating = true;
  /** The browser couldn't draw a frame, so its CSS draws every sheet from then on. */
  #failed = false;
  #layers: Layer[] = [];
  #order: Space[] = [];
  #shown = "";
  #awakeUntil = 0;
  #waiting: (() => void)[] = [];
  readonly #sizes = new ResizeObserver(() => this.invalidate());
  /** After `#sizes`, so it draws knowing of them. */
  readonly #loop = new Loop(() => this.#tryDraw());

  constructor() {
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheetOf(pageCss)];
    whenPicturesLoad(() => this.invalidate());
    this.#watch();
    this.wake();
  }

  /** Resolves once everything that changed so far is on screen. */
  drawn(): Promise<void> {
    this.invalidate();
    return new Promise((resolve) => this.#waiting.push(resolve));
  }

  /** Something on the page looks different. */
  invalidate(): void {
    this.#dirty = this.#restyle = true;
    this.wake();
  }

  wake(): void {
    this.#awakeUntil = performance.now() + linger;
    if (!this.#failed && document.visibilityState === "visible") this.#loop.wake();
  }

  // ---- What can change ----

  #watch(): void {
    const changed = () => this.invalidate();
    const everywhere = { capture: true, passive: true } as const;
    addEventListener("scroll", () => this.wake(), everywhere);
    const resized = () => {
      this.#spaces.forgetAll();
      this.invalidate();
    };
    addEventListener("resize", resized);
    // A window that goes to another display may keep its size.
    const denser = () => {
      const here = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
      here.addEventListener("change", () => (denser(), resized()), { once: true });
    };
    denser();
    // Hovering, pressing and focusing restyle elements without a trace in the DOM.
    document.addEventListener("pointerover", ({ buttons }) => buttons === 0 && changed(), everywhere);
    // A pointer that goes to the toolbar leaves the page, which tells.
    for (const event of ["pointerdown", "pointerup"]) addEventListener(event, changed, everywhere);
    for (const event of ["focusin", "focusout", "input", "change", "toggle"])
      addEventListener(event, ({ target }) => !inToolbar(target) && changed(), everywhere);
    for (const event of ["transitionrun", "animationstart", "transitionend", "transitioncancel", "animationend"])
      addEventListener(
        event,
        ({ target }) => {
          if (inToolbar(target)) return;
          this.#animating = true;
          changed();
        },
        everywhere,
      );
    // Loading is told to the document, never to the window.
    for (const event of ["load", "loadeddata", "emptied"]) document.addEventListener(event, changed, everywhere);
    document.addEventListener("visibilitychange", changed);
    document.fonts.addEventListener("loadingdone", () => {
      forgetFonts();
      this.#spaces.forgetAll();
      this.invalidate();
    });
    for (const query of ["(prefers-color-scheme: dark)", "(prefers-reduced-transparency: reduce)", "(forced-colors: active)"])
      matchMedia(query).addEventListener("change", changed);
    new MutationObserver((records) => this.#mutated(records)).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  }

  #mutated(records: readonly MutationRecord[]): void {
    let changed = false;
    for (const { target, type, attributeName, addedNodes, removedNodes } of records) {
      if (attributeName === DRAWN || isOurs(target)) continue;
      if (type === "childList") {
        // Setting `textContent`, as React does for plain text, takes the layer out as well.
        const sheet = this.#sheets.get(target as Element);
        if (sheet && !sheet.attached) sheet.attach();
        if ([...addedNodes, ...removedNodes].every(isOurs)) continue;
      }
      this.#spaces.forget(target);
      forgetDrawing(target);
      changed = true;
    }
    if (!changed) return;
    // A change may have started an animation that sends no events.
    this.#animating = true;
    this.invalidate();
  }

  /** Finds what the browser animates. Slides and fades are followed, the rest is drawn again. */
  #findAnimated(): void {
    this.#animating = false;
    const found = new Set<Element>();
    for (const animation of document.getAnimations()) {
      const { effect } = animation;
      if (animation.playState !== "running" || !(effect instanceof KeyframeEffect)) continue;
      const { target } = effect;
      if (!target || effect.pseudoElement || isOurs(target) || inToolbar(target)) continue;
      this.#animating = true;
      const followed = effect
        .getKeyframes()
        .every(
          (frame) =>
            Object.keys(frame).every((name) => followable.test(name)) && !/rotate|skew|matrix|3d/.test(String(frame.transform)),
        );
      // Drawn on its own, so what is around it isn't drawn again with it.
      if (!target.matches("svg *")) found.add(target);
      if (!followed && this.#underSheet(target)) this.#dirty = true;
    }
    const moving = (element: Element, moves: boolean) => {
      if (moves) {
        this.#animated.add(element);
        this.#spaces.moving.add(element);
      } else {
        this.#animated.delete(element);
        this.#spaces.moving.delete(element);
      }
      this.#spaces.forget(element);
      this.#dirty = true;
    };
    for (const element of this.#animated) if (!found.has(element)) moving(element, false);
    for (const element of found) if (!this.#animated.has(element)) moving(element, true);
  }

  /** Whether what was drawn for a sheet still is all it shows, as it stays in view or scrolls along. */
  #covers(drawn: NonNullable<Sheet["covered"]>, now: Box): boolean {
    const holds = (x: number, y: number) =>
      now.x >= x && now.y >= y && now.x + now.width <= x + drawn.width && now.y + now.height <= y + drawn.height;
    return holds(drawn.x, drawn.y) || holds(drawn.x + drawn.scrollX - scrollX, drawn.y + drawn.scrollY - scrollY);
  }

  #underSheet(element: Element): boolean {
    const rect = element.getBoundingClientRect();
    return [...this.#sheets.values()].some((sheet) => {
      const { x, y, width, height, scaleX, scaleY } = sheet.place;
      const margin = 100;
      return overlaps(rect, { x: x - margin, y: y - margin, width: width * scaleX + 2 * margin, height: height * scaleY + 2 * margin });
    });
  }

  // ---- A frame ----

  /** Leaves every sheet to its CSS. */
  #giveBack(): void {
    for (const sheet of this.#sheets.values()) sheet.clear();
  }

  #tryDraw(): boolean {
    try {
      return this.#draw();
    } catch (error) {
      this.#failed = true;
      this.#giveBack();
      console.error("[surfacent] Glass can't be bent in this browser, so its CSS draws it from here on:", error);
      return false;
    }
  }

  /** Takes up the sheets that bend, and leaves the ones that don't any more to their CSS. */
  #findSheets(): void {
    const found = new Set(bentSheets());
    for (const [host, sheet] of this.#sheets) {
      if (found.has(host as HTMLElement)) continue;
      this.#sheets.delete(host);
      this.#sizes.unobserve(host);
      this.#renderer.remove(sheet.id);
      sheet.remove();
    }
    // Nothing draws any more, so nothing else would let go of the videos.
    if (found.size === 0) this.#live.reset();
    for (const host of found) {
      if (this.#sheets.has(host)) continue;
      const sheet = new Sheet(host);
      this.#sheets.set(host, sheet);
      this.#sizes.observe(host);
      this.#renderer.add(sheet.id, sheet.canvas);
      this.#dirty = true;
    }
  }

  #draw(): boolean {
    if (document.visibilityState !== "visible") return false;
    // Reading comes first and writing after, so the page isn't laid out again in between.
    const animating = this.#animating;
    const restyle = this.#restyle || animating;
    this.#restyle = false;
    if (restyle) this.#findSheets();
    const sheets = [...this.#sheets.values()];
    if (sheets.length === 0) {
      this.#settle();
      return false;
    }
    if (!this.#renderer.ready) {
      this.#restyle = restyle;
      return !this.#renderer.lost;
    }
    for (const { id, luma, page } of this.#renderer.measured()) sheets.find((sheet) => sheet.id === id)?.learn(luma, page);
    for (const sheet of sheets) sheet.measure();
    if (animating) this.#findAnimated();

    const pixelRatio = devicePixelRatio;
    const frames: Frame[] = [];
    const windows = new Map<Element, Window>();
    const view = { x: -64, y: -64, width: innerWidth + 128, height: innerHeight + 128 };
    for (const space of this.#spaces.used) space.measure();
    for (const sheet of sheets) {
      if (restyle) sheet.restyle();
      const frame = sheet.frame(pixelRatio);
      if (!frame) continue;
      const region = areaOf(frame, pixelRatio);
      if (!overlaps(region, view)) continue;
      frames.push(frame);
      const escaped = sheet.covered !== undefined && !this.#covers(sheet.covered, region);
      if (escaped) this.#dirty = true;
      const room = escaped ? roam : 0;
      windows.set(sheet.host, {
        id: sheet.id,
        region: { x: region.x - room, y: region.y - room, width: region.width + 2 * room, height: region.height + 2 * room },
        density: pageDensityOf(frame.look, pixelRatio),
      });
    }

    const shown = [...windows.values()].map(({ id, density }) => `${id} ${density}`).join();
    const strayed = [...this.#spaces.used].some((space) => space.strayed);
    if (this.#dirty || strayed || shown !== this.#shown) {
      this.#dirty = false;
      this.#shown = shown;
      for (const sheet of sheets) {
        const region = windows.get(sheet.host)?.region;
        sheet.covered = region && { ...region, scrollX, scrollY };
      }
      this.#drawPage(windows);
    }
    const spaces = new Float32Array(this.#order.length * spaceSize);
    for (const [index, { x, y, scaleX, scaleY, opacity }] of this.#order.entries()) spaces.set([x, y, scaleX, scaleY, opacity], index * spaceSize);
    // What a sheet's CSS paints shows in the ones over it.
    for (const sheet of sheets) if (sheet.put()) this.#dirty = true;
    this.#live.send();
    this.#renderer.draw(pixelRatio, spaces, this.#layers, frames);
    this.#settle();
    return this.#animating || this.#live.restless || this.#renderer.measuring || sheets.some((sheet) => sheet.changing) || performance.now() < this.#awakeUntil;
  }

  #settle(): void {
    for (const done of this.#waiting.splice(0)) done();
  }

  #drawPage(windows: ReadonlyMap<Element, Window>): void {
    this.#spaces.begin();
    const walk = new Walk(this.#spaces, windows);
    const entries = walk.run();
    this.#live.watch(walk.live);
    this.#order = [];
    const places = new Map<Space, number>();
    this.#layers = this.#tiles.layers(entries, new Map([...windows.values()].map((window) => [window.id, window])), (space) => {
      let place = places.get(space);
      if (place === undefined) {
        place = this.#order.push(space) - 1;
        places.set(space, place);
      }
      return place;
    });
  }
}

let engine: Engine | undefined;

/** The page's engine: there is one, from the first time it's asked for. Throws where the browser has no WebGL2 for it. */
export const theEngine = (): Engine => (engine ??= new Engine());

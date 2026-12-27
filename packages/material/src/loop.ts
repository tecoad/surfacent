/** The frame loop. It runs in step with the page while something moves, and sleeps otherwise. */

import { OURS } from "./styles.ts";

/**
 * It draws last in a frame, when the app has moved everything, drawn its canvases, and the browser
 * has laid it all out: what it reads is what is about to be on screen, and costs nothing to read.
 *
 * Browsers have no event for that moment, but they tell of changed sizes in it. So there is an
 * element whose size changes with every frame.
 */
export class Loop {
  readonly #draw: () => boolean;
  readonly #sized = document.createElement(OURS);
  #frame = 0;
  #ticked = false;

  /** `draw` says whether there is more to come. */
  constructor(draw: () => boolean) {
    this.#draw = draw;
    this.#sized.style.cssText = "display:block;position:fixed;contain:strict;visibility:hidden;width:1px";
    document.documentElement.append(this.#sized);
    new ResizeObserver(this.#laidOut).observe(this.#sized);
  }

  wake(): void {
    this.#frame ||= requestAnimationFrame(this.#tick);
  }

  readonly #tick = (): void => {
    // The page may not be laid out at all: then it goes on until it is.
    this.#frame = requestAnimationFrame(this.#tick);
    this.#sized.style.height = this.#sized.style.height === "1px" ? "2px" : "1px";
    this.#ticked = true;
  };

  readonly #laidOut = (): void => {
    if (!this.#ticked) return;
    this.#ticked = false;
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    if (this.#draw()) this.wake();
  };
}

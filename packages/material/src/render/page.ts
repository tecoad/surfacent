/** The page as the renderer gets it. */

import type { Look } from "../optics.ts";

/**
 * A space is one coordinate system of the page: the document, a scroller's
 * content, something fixed or animating. Content is drawn once in its space;
 * scrolling only moves the space. Five numbers each: x, y, scale across and
 * down, opacity, in viewport pixels.
 */
export type Spaces = Float32Array;
export const spaceSize = 5;

interface Clip {
  readonly space: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
}

export interface Placed {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Texels around it that only exist to blend with its neighbours. */
  readonly inset: number;
  /** Drawn for sheets of this density, or for any if it is 0. */
  readonly density: number;
}

/** An element that filters what is behind it. */
export interface Frost {
  readonly radius: number;
  /** Three rows of red, green, blue and bias. */
  readonly color: readonly number[];
}

/** The page in paint order: drawn tiles, live images (video, canvas) and other sheets. */
export type Layer =
  | {
      readonly kind: "images";
      readonly space: number;
      readonly opacity: number;
      readonly clips: readonly Clip[];
      /** With `frost`, the boxes of what blurs the layers under it. */
      readonly images: readonly Placed[];
      readonly frost?: Frost | undefined;
    }
  | { readonly kind: "sheet"; readonly sheet: number; readonly density: number };

/** One sheet as it should look now. */
export interface Frame {
  readonly id: number;
  /** The canvas in viewport pixels: its corner, and viewport pixels per pixel of its own. */
  readonly x: number;
  readonly y: number;
  readonly scaleX: number;
  readonly scaleY: number;
  /** The canvas's size, and where the element's corner is in it, in the sheet's own pixels. */
  readonly width: number;
  readonly height: number;
  readonly originX: number;
  readonly originY: number;
  readonly look: Look;
  /** It asks how light what's behind it is (`Renderer.measured`), being on a page that's light (1) or dark (0). */
  readonly asks: number | undefined;
}

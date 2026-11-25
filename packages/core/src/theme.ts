// The dimmer: a page doesn't switch between a light and a dark theme, it sits
// anywhere between its darkest ground and its lightest, like a light on a
// dimmer. Everything else is relative to the ground, so it follows.

/** The dimmer's CSS variable, on <html>: 0 is the darkest ground, 100 the lightest. */
export const DIMMER = "--surface-dimmer";

/** A dark theme set the usual way, a `dark` class or `data-theme="dark"` on <html>: the dimmer at 0. */
export const DARK_SELECTOR = ':root:where(.dark, [data-theme="dark"])';

/**
 * Ariakit Tailwind's DARK_THRESHOLD_L: above this OKLCH lightness a fill reads
 * as light and takes dark ink, below it takes light ink. A ground below it is
 * a dark page.
 */
export const LIGHT_FILL_L = 0.645;

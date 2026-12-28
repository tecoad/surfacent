/** What the drawing adds to a page, and the CSS that places it. */

import { layers, LINE, LIP, RIM, SHEET_EDGE } from "surfacent-core/edge";

/** The tag of everything it adds, which it never takes for the page's own. */
export const OURS = "surfacent-sheet";
/** On an element whose sheet is drawn: its CSS leaves the fill, the filter and the light to the drawing. */
export const DRAWN = "data-surfacent-drawn";

/** On a small one that is as light, or as dark, as what's behind it, on a page that is the other way round. */
export const TURNED = "data-surfacent-turned";

/** Whether a node is one this added. */
export const isOurs = (node: Node): boolean => node instanceof Element && node.closest(OURS) !== null;

/**
 * A sheet's layer lies under what its element's CSS still paints: a recess's
 * shade (`::before`). Its fill is its color, for the browser to work out. The
 * light and the line that the CSS gives a plain sheet's edge are `i`, over the
 * canvas, and fade as the edge bends and catches the light itself.
 */
export const layerCss = `
${OURS}, ${OURS} > * { all: initial; position: absolute; pointer-events: none; }
${OURS} { inset: 0; z-index: -2; contain: layout; border-radius: inherit; color: var(--_surface-fill); }
${OURS}[hidden] { display: none; }
${OURS} > canvas { transform-origin: 0 0; }
${OURS} > i { --_surface-edge: ${SHEET_EDGE}; inset: 0; border-radius: inherit; box-shadow: ${layers([RIM, LINE, LIP])}; }
@media (prefers-reduced-motion: no-preference) {
  ${OURS} > i { transition: var(--config-surface-motion); transition-property: box-shadow; }
}
@media print {
  ${OURS} { display: none; }
}
`;

/** From the darkest ground to the lightest. A sheet that turned has the ground of a page as light as this one is dark. */
const RANGE = "(var(--config-surface-ground-max) - var(--config-surface-ground-min))";

/** Outside any layer, so it wins over the plugin's, which is in `base`. On paper the CSS draws every sheet. */
export const pageCss = `
@media screen {
  [${DRAWN}] { --_material-fill: transparent; --_material-filter: none; }
  [${TURNED}]:not([${TURNED}] *) {
    --_surface-ground: calc(var(--config-surface-ground-max) - ${RANGE} * var(--config-surface-dimmer) / 100);
    --_surface-turn: calc(${RANGE} * (1 - var(--config-surface-dimmer) / 50));
  }
  [${DRAWN}]::before { --_surface-rim: transparent; --_surface-line: 0; --_surface-lip: transparent; }
}
${layerCss}`;

/** `css` as a stylesheet for the page or a shadow root. */
export function sheetOf(css: string): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  return sheet;
}

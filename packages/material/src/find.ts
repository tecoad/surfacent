/** Which of the page's sheets are drawn. On its own, so an app without one loads no more than this. */

/** A variable of an element that holds a number, or 0. */
export const numberOf = (style: CSSStyleDeclaration, name: string): number => Number.parseFloat(style.getPropertyValue(name)) || 0;

/**
 * Whether an element's sheet is one to draw: its material bends, or its edge
 * still does as it turns into another, and it has a layer of its own for it (a
 * field and what scrolls have none, and stay with their CSS).
 */
function bends(host: HTMLElement): boolean {
  const style = getComputedStyle(host);
  const bend = numberOf(style, "--_material-bend") * numberOf(style, "--_material-clarity");
  return (bend !== 0 || numberOf(style, "--_material-edge") !== 0) && getComputedStyle(host, "::before").content === '""';
}

/** The page's sheets to draw. */
export const bentSheets = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>("[data-surface][data-material]")].filter(bends);

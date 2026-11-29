// The page beside a docked drawer: <html> takes a margin as wide as the
// drawer on its side, so the page's content reflows into the room left instead
// of sitting under it. Only what flows moves: elements the page fixes to the
// window stay where they are. (A transform on <html> would carry them along,
// but it makes them scroll with the page.)

import { useEffect } from "react";

const ATTRIBUTE = "data-surfacent-push";

const rules = (width: number) => `
html { transition: margin 420ms cubic-bezier(0.19, 1, 0.22, 1); }
html[${ATTRIBUTE}="right"] { margin-right: ${width}px !important; }
html[${ATTRIBUTE}="left"] { margin-left: ${width}px !important; }
@media (prefers-reduced-motion: reduce) { html { transition: none; } }
`;

/** While `enabled` (the drawer docked), the page makes room for it when it's open, gliding with it. */
export function usePushPage(enabled: boolean, open: boolean, side: "left" | "right", width: number) {
  useEffect(() => {
    if (!enabled) return;
    const style = document.createElement("style");
    style.textContent = rules(width);
    document.head.append(style);
    return () => {
      style.remove();
      document.documentElement.removeAttribute(ATTRIBUTE);
    };
  }, [enabled, width]);

  useEffect(() => {
    if (!enabled) return;
    if (open) document.documentElement.setAttribute(ATTRIBUTE, side);
    else document.documentElement.removeAttribute(ATTRIBUTE);
  }, [enabled, open, side]);
}

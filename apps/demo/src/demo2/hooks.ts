import { useEffect, useLayoutEffect, useState } from "react";

/** Keeps the page from scrolling while something covers it. html has scrollbar-gutter: stable, so nothing shifts. */
export function useScrollLock(locked: boolean) {
  useLayoutEffect(() => {
    if (!locked) return;
    const root = document.documentElement;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = "";
    };
  }, [locked]);
}

const TOOLBAR = "surfacent-toolbar, [data-surfacent-root], [data-feedback-toolbar]";

/** The page's keys, by `event.key`, while `active`: none from the toolbar, and only Escape while typing. */
export function useKeys(active: boolean, keys: Record<string, () => void>) {
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const run = keys[event.key];
      if (!run || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(TOOLBAR)) return;
      if (event.key !== "Escape" && target?.closest("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
}

/** The window's width without its scrollbar (the root's clientWidth, whatever its margin), as it changes. */
export function useWindowWidth() {
  const [width, setWidth] = useState(() => document.documentElement.clientWidth);
  useEffect(() => {
    const onResize = () => setWidth(document.documentElement.clientWidth);
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);
  return width;
}

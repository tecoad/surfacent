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

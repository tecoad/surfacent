/**
 * Bends what shows through a sheet of glass along its edge, like a lens, for the materials that ask
 * for it (`material-<name>-bend` in the `@plugin` block):
 *
 *   import "surfacent/material"; // once, in the app's client entry
 *
 * CSS draws every other part of a material, and all of it wherever this can't: on the server, without
 * WebGL2, for whoever asks for less transparency, and until a sheet on the page bends. Only then does
 * it load what draws one.
 */

import { bentSheets } from "./find.ts";

function start(): void {
  let asked = false;
  const look = () => {
    asked = false;
    if (bentSheets().length === 0) return;
    observer.disconnect();
    import("./engine.ts")
      .then(({ theEngine }) => theEngine())
      .catch(() => console.warn("[surfacent] Glass can't be bent in this browser: its CSS draws it, unbent."));
  };
  const ask = () => {
    if (asked) return;
    asked = true;
    whenIdle(look);
  };
  const observer = new MutationObserver(ask);
  observer.observe(document, { subtree: true, childList: true, attributes: true });
  ask();
}

const whenIdle = (then: () => void) => (typeof requestIdleCallback === "function" ? requestIdleCallback(then, { timeout: 500 }) : setTimeout(then, 100));

if (typeof document !== "undefined" && "WebGL2RenderingContext" in globalThis) {
  // After the app has taken over what the server sent, which this adds to.
  if (document.readyState === "complete") start();
  else addEventListener("load", start, { once: true });
}

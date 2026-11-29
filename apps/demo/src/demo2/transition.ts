import { flushSync } from "react-dom";

/** An element to name for a transition. */
type Named = readonly [element: Element | null | undefined, name: string];

const named = new Set<HTMLElement>();
let latest = 0;

function clear() {
  for (const element of named) element.style.viewTransitionName = "";
  named.clear();
}

/** The names asked for, and the sidebar's: it slides in or out with the change. */
function apply(names: () => Iterable<Named>) {
  const sidebar: Named = [document.querySelector("[data-sidebar]"), "sidebar"];
  for (const [element, name] of [...names(), sidebar]) {
    if (!(element instanceof HTMLElement)) continue;
    element.style.viewTransitionName = name;
    named.add(element);
  }
}

/**
 * Runs a state update as a view transition. Names exist only while one runs:
 * `names` is read on the DOM before the update and again after it, so what
 * keeps a name moves from where it was to where it is. data-vt is on <html>
 * meanwhile, which holds off the push's own easing (demo2.css) for the
 * transition to animate it. Without view transitions, or with reduced motion,
 * the update just happens.
 */
export function transition(update: () => void, names: () => Iterable<Named>) {
  if (typeof document.startViewTransition !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    flushSync(update);
    return;
  }
  const root = document.documentElement;
  const token = ++latest;
  clear();
  apply(names);
  root.dataset.vt = "";
  const running = document.startViewTransition(() => {
    flushSync(update);
    clear();
    apply(names);
  });
  const done = () => {
    if (token !== latest) return;
    clear();
    delete root.dataset.vt;
  };
  running.ready.catch(() => {});
  running.finished.then(done, done);
}

/** The cell of a card in the grid. */
export const cellOf = (id: string) => document.querySelector(`[data-cell="${id}"]`);

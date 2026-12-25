// A setting moved live (a slider dragged in a design panel, the dimmer): the
// page takes the latest value at most once a frame, its transitions suspended
// until the hand stops, and what reads the page's computed style waits for
// that too. Each change restyles the whole page, every surface would ease its
// paint toward each step of the drag, and a read between steps forces the
// restyle at once: together they cost far more than the change itself.
//
// On a page that takes long to repaint a setting, the page takes it less
// often: after a frame that cost more than SMOOTH, as much time again goes to
// frames without a write, where the toolbar's own controls move freely, before
// the next one. A light page still takes every frame.

const ATTRIBUTE = "data-surfacent-live";
/** How long after the last change the setting counts as settled. */
const SETTLE = 200;
/** A frame this long or shorter keeps the page taking every one. */
const SMOOTH = 50;

/** The mark on <html> while a setting moves: observers of the page's root watch it too, to read once it goes. */
export const LIVE_ATTRIBUTE = ATTRIBUTE;

const pending = new Map<string, string>();
/** A write waiting for its frame, or its frame still being measured. */
let busy = false;
/** When the page can take the next write. */
let nextAt = 0;
let settle: ReturnType<typeof setTimeout> | undefined;

const html = () => document.documentElement;

/** Transitions off on the page (not in the toolbar's shadow root) while the mark is on. */
function suspendTransitions() {
  if (document.head.querySelector("style[data-surfacent-live]")) return;
  const style = document.createElement("style");
  style.setAttribute("data-surfacent-live", "");
  style.textContent = `html[${ATTRIBUTE}], html[${ATTRIBUTE}] *, html[${ATTRIBUTE}] *::before, html[${ATTRIBUTE}] *::after { transition: none !important; }`;
  document.head.append(style);
}

/** Writes what's pending in a frame, and measures that frame by when the next one starts. */
function flush() {
  const start = performance.now();
  for (const [name, next] of pending) html().style.setProperty(name, next);
  pending.clear();
  requestAnimationFrame(() => {
    const now = performance.now();
    const cost = now - start;
    nextAt = cost > SMOOTH ? now + cost : now;
    busy = false;
    if (pending.size) schedule();
  });
}

function schedule() {
  if (busy) return;
  busy = true;
  const wait = nextAt - performance.now();
  if (wait > 0) setTimeout(() => requestAnimationFrame(flush), wait);
  else requestAnimationFrame(flush);
}

function settleLater() {
  clearTimeout(settle);
  settle = setTimeout(() => {
    // A write still to land keeps the mark: its value lands without easing.
    if (busy || pending.size) settleLater();
    else html().removeAttribute(ATTRIBUTE);
  }, SETTLE);
}

/** Whether a setting is moving now. */
export function isLive(): boolean {
  return html().hasAttribute(ATTRIBUTE);
}

/** Writes a CSS variable on <html> as soon as the page can take it, keeping only the latest value for each. */
export function writeLive(property: string, value: string) {
  suspendTransitions();
  if (!isLive()) html().setAttribute(ATTRIBUTE, "");
  pending.set(property, value);
  schedule();
  settleLater();
}

/** Forgets a write still waiting for its frame: the variable is being cleared. */
export function dropLive(property: string) {
  pending.delete(property);
}

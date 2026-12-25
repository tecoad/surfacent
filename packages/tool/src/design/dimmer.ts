// The dimmer: where the page sits between its darkest ground (0) and its
// lightest (100). The drawer's slider previews the control a visitor would get:
// it writes `--config-surface-dimmer` on <html>, kept in this browser, never saved to
// the @plugin block. Light and dark follow from the ground: below the ink
// threshold the page gets the `dark` class and a dark color-scheme, so `dark:`
// utilities and native controls stay in step.

import { useEffect, useState } from "react";
import { DIMMER, GROUND, LIGHT_FILL_L } from "./aspects";
import { isLive, LIVE_ATTRIBUTE, writeLive } from "./live";

const STORAGE_KEY = "surfacent-dimmer";

const root = () => document.documentElement;

/** Where the page's dimmer is now: its value on <html>, or where the stylesheet puts it (0 on a dark system). */
function readDimmer(): number {
  return Math.round(Number.parseFloat(getComputedStyle(root()).getPropertyValue(DIMMER)) || 0);
}

/** Puts the `dark` class and color-scheme in step with the ground. Changes nothing that's already right. */
function syncPolarity() {
  const html = root();
  const ground = Number.parseFloat(getComputedStyle(html).getPropertyValue(GROUND));
  if (!Number.isFinite(ground)) return;
  const dark = ground < LIGHT_FILL_L;
  if (html.classList.contains("dark") !== dark) html.classList.toggle("dark", dark);
  // Only with a dimmer of its own: otherwise the stylesheet's color-scheme already follows the system.
  const scheme = html.style.getPropertyValue(DIMMER) ? (dark ? "dark" : "light") : "";
  if (html.style.colorScheme !== scheme) html.style.colorScheme = scheme;
}

function stored(): number | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === null ? null : Number(value);
  } catch {
    return null;
  }
}

function keep(value: number) {
  try {
    localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // Private mode: the value lasts until the page reloads.
  }
}

/**
 * Restores the value kept in this browser as soon as the toolbar loads, not
 * when its slider first shows: the page is at its dimmer before the drawer
 * opens, so opening it changes nothing.
 */
export function useKeptDimmer() {
  useEffect(() => {
    const kept = stored();
    if (kept !== null && Number.isFinite(kept)) root().style.setProperty(DIMMER, String(kept));
    syncPolarity();
  }, []);
}

/**
 * The dimmer as the drawer's slider sees it: the page's value, and a setter that
 * writes it. It follows the page when something else moves it (the design
 * panel's ground, a theme class, the system's scheme).
 */
export function useDimmer(): [number, (value: number) => void] {
  const [value, setValue] = useState(readDimmer);

  useEffect(() => {
    syncPolarity();
    setValue(readDimmer());

    // While the slider moves, reading the page's style would restyle it between
    // steps: the polarity and the value follow once it settles.
    const follow = () => {
      if (isLive()) return;
      syncPolarity();
      setValue(readDimmer());
    };
    const observer = new MutationObserver(follow);
    observer.observe(root(), { attributes: true, attributeFilter: ["class", "style", "data-theme", LIVE_ATTRIBUTE] });
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", follow);
    return () => {
      observer.disconnect();
      scheme.removeEventListener("change", follow);
    };
  }, []);

  return [
    value,
    (next) => {
      writeLive(DIMMER, String(next));
      keep(next);
      setValue(next);
    },
  ];
}

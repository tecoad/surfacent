// The corner the toolbar's button sits in, kept between visits: its drawer
// opens on that side of the window.

import type { Corner } from "surfacent-ui";

const KEY = "surfacent-corner";
const CORNERS: readonly string[] = ["top-left", "top-right", "bottom-left", "bottom-right"] satisfies Corner[];

/** Where the button was left; the bottom-right corner the first time. */
export function readCorner(): Corner {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && CORNERS.includes(saved)) return saved as Corner;
  } catch {
    // Storage is off: the default corner.
  }
  return "bottom-right";
}

export function writeCorner(corner: Corner) {
  try {
    localStorage.setItem(KEY, corner);
  } catch {
    // Private windows can refuse storage; the button still moves.
  }
}

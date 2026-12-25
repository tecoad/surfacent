/**
 * The page's three ways of showing the same cards, in the order A steps
 * through them: Wireframe, the parts without paint; Anatomy, the same with
 * each part named; Surfaced, the finished UI. The markup is one: the modes
 * only change what surfacent paints and what's outlined (demo.css, blank.css).
 */
const MODES = ["wireframe", "anatomy", "surfaced"] as const;
export type Mode = (typeof MODES)[number];

export const MODE_LABEL: Record<Mode, string> = { wireframe: "Wireframe", anatomy: "Anatomy", surfaced: "Surfaced" };

/** The mode in the URL (`?mode=wireframe`), so a link opens in it; Surfaced without one. */
export function readMode(): Mode {
  const mode = new URLSearchParams(location.search).get("mode");
  return MODES.find((entry) => entry === mode) ?? "surfaced";
}

/** Puts the mode in the URL, the open card's hash kept. Surfaced, the default, leaves no parameter. */
export function writeMode(mode: Mode) {
  const params = new URLSearchParams(location.search);
  if (mode === "surfaced") params.delete("mode");
  else params.set("mode", mode);
  const search = params.toString();
  history.replaceState(null, "", `${location.pathname}${search ? `?${search}` : ""}${location.hash}`);
}

/** The mode after this one, around the cycle. */
export const nextMode = (mode: Mode): Mode => MODES[(MODES.indexOf(mode) + 1) % MODES.length]!;

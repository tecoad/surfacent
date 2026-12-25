import { useShortcut } from "@ui-sdk/react/shortcuts";
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { DrawerPlacement } from "surfacent-tool";
import { DemoToolbar } from "../toolbar";
import { CARDS } from "./cards";
import { useWindowWidth } from "./hooks";
import { SIDEBAR } from "./layout";
import { MODE_LABEL, nextMode, readMode, writeMode } from "./mode";
import Zoom from "./Zoom";

/** The open card, in the hash: `#/<card>`. */
const read = () => location.hash.replace(/^#\/?/, "") || null;
/** The page's padding (Zoom's p-10), which the keys sit in. */
const PADDING = 40;
/** The toolbar is the dev server's: a build has none, nor its keys. */
const TOOLBAR = import.meta.env.DEV;

// The demo, the app's page at its root: the cards, one of each kind, in a
// masonry that's always full at any width (its columns end in cards
// that show more as they're given room), and a click on one zooms in on it. The
// toolbar drives the page: open on the grid it's optional (T, or its own
// button), and a card open needs it, so zooming in opens it and closing it
// zooms back out. It opens without picking, so the cards stay usable until
// its pick button or P starts picking (Esc stops). It opens on the side its
// button is on, docked beside the page, which it pushes, or floating over it
// in drawer mode. A steps through the page's modes (mode.ts), in the URL:
// Wireframe and Anatomy turn surfacent's paint off and outline the parts,
// Anatomy labeling each with the primitive it is and each cell with its card
// and where it came from (a print of the app, or a proposal); Surfaced, where
// the page opens, paints them. The keys are noted faintly at the bottom left,
// where the page fades out. The page is its main landmark, named by a heading
// only a screen reader sees, each card's heading under it; between the cards,
// the board (board.ts) has the keys.
export default function Demo() {
  const [openId, setOpenId] = useState(read);
  const [mode, setMode] = useState(readMode);
  // The toolbar open on the grid.
  const [sidebar, setSidebar] = useState(false);
  // Where its drawer opens: on the right, docked, until it says.
  const [placement, setPlacement] = useState<DrawerPlacement>({ side: "right", docked: true });
  const open = CARDS.find((card) => card.id === openId) ?? null;
  const viewport = useWindowWidth();
  const toolbarOpen = sidebar || open !== null;

  // On <html>, where the page's settings are: demo.css turns the paint off by it.
  useLayoutEffect(() => {
    document.documentElement.dataset.mode = mode;
    return () => {
      delete document.documentElement.dataset.mode;
    };
  }, [mode]);

  useEffect(() => {
    const onHash = () => setOpenId(read());
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);

  const setOpen = (id: string | null) => {
    history.replaceState(null, "", `#/${id ?? ""}`);
    setOpenId(id);
  };
  // The toolbar's own ways to open and close (its button, Esc, its ×, ⌘⇧F):
  // open, it stays open on the grid too; closed, an open card goes back to the
  // grid, since it needs the toolbar.
  const onToolbarChange = (next: boolean) => {
    setSidebar(next);
    if (!next && open) setOpen(null);
  };
  // T opens the toolbar and closes it, like its own button and ×: a key it
  // leaves alone open, where D, S, C, X and P are its own. Esc is its own too,
  // and closing it zooms out; a build, without it, zooms out on Esc here.
  useShortcut("a", () => {
    const next = nextMode(mode);
    writeMode(next);
    setMode(next);
  });
  useShortcut(TOOLBAR ? "t" : null, () => onToolbarChange(!toolbarOpen));
  useShortcut(TOOLBAR ? null : "escape", () => setOpen(null), { when: () => open !== null });

  const keys = [
    ...(open
      ? [
          ["←↑↓→", "move"],
          ["Esc", "zoom out"],
        ]
      : []),
    ...(TOOLBAR && toolbarOpen ? [["P", "pick"]] : []),
    ["A", `· ${MODE_LABEL[mode]}`],
    ...(TOOLBAR && !open ? [["T", "toolbar"]] : []),
  ];

  return (
    <main>
      <h1 className="sr-only">Board</h1>
      <Zoom cards={CARDS} pageWidth={viewport - (sidebar && placement.docked ? SIDEBAR : 0)} placement={placement} open={open} setOpen={setOpen} />
      {/* The page fades into its ground at the bottom edge, under the keys, as tall as the page's padding: <body>'s own fill, masked, so it shows in every mode, paint or not. */}
      {createPortal(
        <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-10 bg-inherit [mask-image:linear-gradient(to_top,rgb(0_0_0/0.9),transparent)]" />,
        document.body,
      )}
      <p
        data-text="caption-faint"
        className="pointer-events-none fixed bottom-5 z-40 flex gap-4 transition-[left] duration-[420ms] ease-(--snap)"
        // Clear of the drawer while it's open on the left.
        style={{ left: placement.side === "left" && toolbarOpen ? SIDEBAR + PADDING : PADDING }}
      >
        {keys.map(([key, label]) => (
          <span key={key}>
            <kbd data-text="muted">{key}</kbd> {label}
          </span>
        ))}
      </p>
      {TOOLBAR && <DemoToolbar appName="Demo" open={toolbarOpen} onOpenChange={onToolbarChange} pickOnOpen={false} onPlacementChange={setPlacement} />}
    </main>
  );
}

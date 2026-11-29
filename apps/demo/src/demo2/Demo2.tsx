import { useEffect, useLayoutEffect, useState } from "react";
import { CARDS } from "./cards";
import { useKeys, useWindowWidth } from "./hooks";
import { SIDEBAR } from "./layout";
import { Sidebar } from "./Sidebar";
import { cellOf, transition } from "./transition";
import Zoom from "./Zoom";

/** The open card, in the hash: `#/<card>`. */
const read = () => location.hash.replace(/^#\/?/, "") || null;

// The new demo's board (/demo2): the drafts of the cards, one of each kind, in
// a masonry that's always full at any width (its columns end in cards that
// show more as they're given room), and a click on one zooms in on it. The
// toolbar's sidebar (a slot) pushes the page: optional on the grid (S),
// required while a card is open. Anatomy (A) labels each part with the
// primitive it will be, and each cell with its card and where it came from: a
// print of the app, or a proposal. The keys are noted faintly at the bottom
// left, where the page fades out.
export default function Demo2() {
  const [openId, setOpenId] = useState(read);
  const [anatomy, setAnatomy] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const open = CARDS.find((card) => card.id === openId) ?? null;
  const viewport = useWindowWidth();
  const pushed = sidebar || open !== null;

  useEffect(() => {
    const onHash = () => setOpenId(read());
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);

  // Layout, so what measures the page beside the sidebar runs after it's pushed.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--sidebar", `${SIDEBAR}px`);
    root.toggleAttribute("data-push", pushed);
  }, [pushed]);
  useEffect(() => () => document.documentElement.removeAttribute("data-push"), []);

  const setOpen = (id: string | null) => {
    history.replaceState(null, "", `#/${id ?? ""}`);
    setOpenId(id);
  };
  // On the grid only: open, a card needs it. The cells glide to the columns left.
  const toggleSidebar = () => {
    if (open) return;
    transition(
      () => setSidebar(!sidebar),
      () => CARDS.map((card) => [cellOf(card.id), `cell-${card.id}`] as const),
    );
  };
  useKeys(true, { a: () => setAnatomy((on) => !on), s: toggleSidebar });

  // What the keys do now: S only on the grid, where the sidebar is optional.
  const keys = open
    ? [
        ["←↑↓→", "move"],
        ["Esc", "zoom out"],
        ["A", "anatomy"],
      ]
    : [
        ["A", "anatomy"],
        ["S", "sidebar"],
      ];

  return (
    <div data-anatomy={anatomy || undefined}>
      <Zoom cards={CARDS} pageWidth={viewport - (sidebar ? SIDEBAR : 0)} open={open} setOpen={setOpen} />
      {/* The page fades into its ground at the bottom edge, under the keys, as tall as the page's padding: the ground's own fill, masked. */}
      <div aria-hidden="true" data-surface="ground" className="pointer-events-none fixed right-(--push) bottom-0 left-0 z-40 h-10 [mask-image:linear-gradient(to_top,rgb(0_0_0/0.9),transparent)]" />
      <p data-text="caption-faint" className="pointer-events-none fixed bottom-5 left-10 z-40 flex gap-4">
        {keys.map(([key, label]) => (
          <span key={key}>
            <kbd data-text="muted">{key}</kbd> {label}
          </span>
        ))}
      </p>
      <Sidebar shown={pushed} required={open !== null} onHide={toggleSidebar} />
    </div>
  );
}

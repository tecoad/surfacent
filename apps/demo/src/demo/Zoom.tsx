import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { DrawerPlacement } from "surfacent-tool";
import { Grid } from "./Grid";
import { useScrollLock } from "./hooks";
import { SIDEBAR } from "./layout";
import type { CardSpec } from "./types";

/** Where the camera is: the board's transform, and how much it magnifies. */
type Camera = { transform: string; scale: number };
/** The camera on the whole board. */
const REST: Camera = { transform: "none", scale: 1 };

/** Room kept around the card on screen, and how far the camera magnifies at most. */
const ROOM = 96;
const MAX_SCALE = 2.2;

/** Where an element sits in the board, transforms aside. */
function within(element: HTMLElement, board: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let at: HTMLElement | null = element; at && at !== board; at = at.offsetParent as HTMLElement | null) {
    x += at.offsetLeft;
    y += at.offsetTop;
  }
  return { x, y };
}

/** How tall a cell's card is by its content: the cell stretches to its row, the ticket over two. */
function contentHeight(cell: HTMLElement) {
  const card = cell.querySelector("[data-slot='board-content']")?.firstElementChild;
  if (!(card instanceof HTMLElement)) return cell.offsetHeight;
  const parts = [...card.children] as HTMLElement[];
  const bottom = Math.max(...parts.map((part) => part.offsetTop + part.offsetHeight));
  return Math.min(cell.offsetHeight, bottom + parseFloat(getComputedStyle(card).paddingBottom));
}

/**
 * The camera that centers a cell's card in what the toolbar's drawer leaves of
 * the window (an open card brings it, on its side), as large as fits, worked
 * out in the window. The board's corner is measured off the page around it,
 * which the camera doesn't move: offsetLeft never sees the margin a docked
 * drawer gives <html>. Docked on the left, the drawer may still be pushing the
 * page there: the camera aims for where the board ends up. The root's
 * clientWidth is the window's, whatever its margin.
 */
function aim(page: HTMLElement, board: HTMLElement, id: string, { side, docked }: DrawerPlacement): Camera {
  const cell = board.querySelector<HTMLElement>(`[data-cell="${id}"]`);
  if (!cell) return REST;
  const height = contentHeight(cell);
  const width = document.documentElement.clientWidth - SIDEBAR;
  const left = side === "left" ? SIDEBAR : 0;
  const scale = Math.min((width - ROOM * 2) / cell.offsetWidth, (innerHeight - ROOM * 2) / height, MAX_SCALE);
  const box = page.getBoundingClientRect();
  const inset = getComputedStyle(page);
  const pushing = docked && side === "left" ? SIDEBAR - parseFloat(getComputedStyle(document.documentElement).marginLeft) : 0;
  const corner = { x: box.left + parseFloat(inset.paddingLeft) + pushing, y: box.top + parseFloat(inset.paddingTop) };
  const at = within(cell, board);
  const x = left + width / 2 - corner.x - scale * (at.x + cell.offsetWidth / 2);
  const y = innerHeight / 2 - corner.y - scale * (at.y + height / 2);
  return { transform: `translate(${x}px, ${y}px) scale(${scale})`, scale };
}

type ZoomProps = {
  cards: readonly CardSpec[];
  /** The page's width on the grid: the window's, less the toolbar's drawer when it's open there and docked. */
  pageWidth: number;
  /** Where the toolbar's drawer opens, which the camera keeps the card clear of. */
  placement: DrawerPlacement;
  open: CardSpec | null;
  setOpen: (id: string | null) => void;
};

// The board is a canvas and opening a card flies the camera to it, scaling the
// whole board so the card fills the page at its grid size, magnified, the rest
// dimmed around it, while the toolbar the card needs opens on its side,
// pushing the page or floating over it. The board is as wide as the page on
// the grid, not as the page is now, so it keeps its columns meanwhile: the
// camera frames the card in what the drawer leaves, and the drawer covers the
// rest. The camera moves on the page's curve (--snap, demo.css). Between the
// cards it's the board's (board.ts): the arrows zoom on to the nearest card
// that way and a click on another flies there. Esc (the toolbar's: closing it)
// or a click on a gap flies back out.
export default function Zoom({ cards, pageWidth, placement, open, setOpen }: ZoomProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [camera, setCamera] = useState(REST);
  // The page's side padding as laid out, which follows its density.
  const [padding, setPadding] = useState(80);
  useLayoutEffect(() => {
    const style = pageRef.current && getComputedStyle(pageRef.current);
    const measured = style ? parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) : padding;
    if (measured !== padding) setPadding(measured);
  });
  useLayoutEffect(() => {
    const frame = () => setCamera(open && pageRef.current && boardRef.current ? aim(pageRef.current, boardRef.current, open.id, placement) : REST);
    frame();
    if (!open) return;
    addEventListener("resize", frame);
    return () => removeEventListener("resize", frame);
  }, [open, placement]);

  useScrollLock(open !== null);

  return (
    <div
      ref={pageRef}
      className="overflow-clip p-10"
      onClick={(event) => {
        if (open && !(event.target as Element).closest("[data-cell]")) setOpen(null);
      }}
    >
      <div
        ref={boardRef}
        data-zoomed={open ? "" : undefined}
        // The camera's scale, for what renders above the page from inside a card (a list, a menu: demo.css), which no transform reaches.
        style={{ transform: camera.transform, "--camera-scale": camera.scale, width: pageWidth - padding } as CSSProperties}
        className="relative origin-top-left transition-transform duration-500 ease-(--snap) motion-reduce:transition-none [&_[data-cell]]:transition-opacity [&_[data-cell]]:duration-300 [&_[data-cell]]:ease-(--snap) [&[data-zoomed]_[data-cell]:not([data-open])]:opacity-25"
      >
        <Grid cards={cards} width={pageWidth - padding} open={open?.id ?? null} onOpenChange={setOpen} />
      </div>
    </div>
  );
}

import { useLayoutEffect, useRef, useState } from "react";
import { Grid } from "./Grid";
import { useKeys, useScrollLock } from "./hooks";
import { SIDEBAR } from "./layout";
import type { CardSpec } from "./types";

type Direction = "left" | "right" | "up" | "down";
const AXES = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const;
/** Room kept around the card on screen, and how far the camera magnifies at most. */
const ROOM = 96;
const MAX_SCALE = 2.2;

/** Where an element sits in the document, transforms aside. */
function offset(element: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let at: HTMLElement | null = element; at; at = at.offsetParent as HTMLElement | null) {
    x += at.offsetLeft;
    y += at.offsetTop;
  }
  return { x, y };
}

/** How tall a cell's card is by its content: the cell stretches to its row, the ticket over two. */
function contentHeight(cell: HTMLElement) {
  const card = cell.firstElementChild as HTMLElement | null;
  if (!card) return cell.offsetHeight;
  const parts = [...card.children] as HTMLElement[];
  const bottom = Math.max(...parts.map((part) => part.offsetTop + part.offsetHeight));
  return Math.min(cell.offsetHeight, bottom + parseFloat(getComputedStyle(card).paddingBottom));
}

/**
 * The camera that centers a cell's card in the page beside the sidebar (an open
 * card brings it), as large as fits. The root's clientWidth is the window's,
 * whatever its margin.
 */
function aim(board: HTMLElement, id: string) {
  const cell = board.querySelector<HTMLElement>(`[data-cell="${id}"]`);
  if (!cell) return "none";
  const height = contentHeight(cell);
  const width = document.documentElement.clientWidth - SIDEBAR;
  const scale = Math.min((width - ROOM * 2) / cell.offsetWidth, (innerHeight - ROOM * 2) / height, MAX_SCALE);
  const origin = offset(board);
  const at = offset(cell);
  const center = { x: at.x - origin.x + cell.offsetWidth / 2, y: at.y - origin.y + height / 2 };
  const x = scrollX + width / 2 - origin.x - scale * center.x;
  const y = scrollY + innerHeight / 2 - origin.y - scale * center.y;
  return `translate(${x}px, ${y}px) scale(${scale})`;
}

/** The nearest cell that way from one's center, closer along the way than across it. */
function neighbor(board: HTMLElement, id: string, direction: Direction) {
  const cells = [...board.querySelectorAll<HTMLElement>("[data-cell]")];
  const center = (cell: HTMLElement) => ({ x: cell.offsetLeft + cell.offsetWidth / 2, y: cell.offsetTop + cell.offsetHeight / 2 });
  const from = cells.find((cell) => cell.dataset.cell === id);
  if (!from) return null;
  const a = center(from);
  const [dx, dy] = AXES[direction];
  let best: string | null = null;
  let bestScore = Infinity;
  for (const cell of cells) {
    const b = center(cell);
    const along = (b.x - a.x) * dx + (b.y - a.y) * dy;
    const across = Math.abs((b.x - a.x) * dy + (b.y - a.y) * dx);
    const score = along + across * 2;
    if (cell !== from && along > 1 && score < bestScore) {
      bestScore = score;
      best = cell.dataset.cell ?? null;
    }
  }
  return best;
}

type ZoomProps = {
  cards: readonly CardSpec[];
  fillers: readonly CardSpec[];
  /** The page's width on the grid: the window's, less the sidebar when it's shown there. */
  pageWidth: number;
  open: CardSpec | null;
  setOpen: (id: string | null) => void;
};

// The board is a canvas and opening a card flies the camera to it, scaling the
// whole board so the card fills the page at its grid size, magnified, the rest
// dimmed around it, while the sidebar the card needs slides in and pushes the
// page. The board is as wide as the page on the grid, not as the page is now,
// so it keeps its columns meanwhile: the camera frames the card in what's
// left, and the sidebar covers the rest. The camera moves on the page's curve
// (--snap, demo2.css). The arrows pan to the nearest card that way and a click
// on another flies there; Esc or a click on a gap flies back out.
export default function Zoom({ cards, fillers, pageWidth, open, setOpen }: ZoomProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [camera, setCamera] = useState("none");
  // The page's side padding as laid out, which follows its density.
  const [padding, setPadding] = useState(80);
  useLayoutEffect(() => {
    const style = pageRef.current && getComputedStyle(pageRef.current);
    const measured = style ? parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) : padding;
    if (measured !== padding) setPadding(measured);
  });
  const show = (id: string, via: "pointer" | "keyboard" = "keyboard") => {
    // A click focuses the cell (or a part of it); without this, Esc would light its focus ring.
    if (via === "pointer" && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setOpen(id);
  };

  useLayoutEffect(() => {
    const frame = () => setCamera(open && boardRef.current ? aim(boardRef.current, open.id) : "none");
    frame();
    if (!open) return;
    addEventListener("resize", frame);
    return () => removeEventListener("resize", frame);
  }, [open]);

  const move = (direction: Direction) => {
    const next = open && boardRef.current ? neighbor(boardRef.current, open.id, direction) : null;
    if (next) show(next);
  };
  useScrollLock(open !== null);
  useKeys(open !== null, {
    Escape: () => setOpen(null),
    ArrowLeft: () => move("left"),
    ArrowRight: () => move("right"),
    ArrowUp: () => move("up"),
    ArrowDown: () => move("down"),
  });

  return (
    <div
      ref={pageRef}
      className="overflow-clip px-10 pt-10 pb-24"
      onClick={(event) => {
        if (open && !(event.target as Element).closest("[data-cell]")) setOpen(null);
      }}
    >
      <div
        ref={boardRef}
        data-zoomed={open ? "" : undefined}
        style={{ transform: camera, width: pageWidth - padding }}
        className="relative origin-top-left transition-transform duration-500 ease-(--snap) motion-reduce:transition-none [&_[data-cell]]:transition-opacity [&_[data-cell]]:duration-300 [&_[data-cell]]:ease-(--snap) [&[data-zoomed]_[data-cell]:not([data-focus])]:opacity-25"
      >
        <Grid cards={cards} fillers={fillers} width={pageWidth - padding} onOpen={show} focus={open?.id ?? null} />
      </div>
    </div>
  );
}

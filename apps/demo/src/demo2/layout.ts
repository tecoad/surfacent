import { DRAWER_WIDTH } from "surfacent-ui";
import type { CardSpec } from "./types";

/** The toolbar's sidebar, docked: as wide as its drawer, and what the page gives up beside it. */
export const SIDEBAR = DRAWER_WIDTH;
/** The grid's narrowest column: it fits as many as it can, then widens them. */
const MIN_COLUMN = 300;

/** How many columns of MIN_COLUMN or more fit in a width, `gap` apart: what auto-fill would give. One at least, also for a width not measured yet. */
export function columnsIn(width: number, gap: number) {
  return Math.max(1, Math.floor((width + gap) / (MIN_COLUMN + gap)) || 1);
}

/** A card where the grid puts it: its first column and row, and how many of each it takes. */
export type Placed = { card: CardSpec; column: number; row: number; span: number; rows: number };

/**
 * Lays the cards out on `columns` columns as CSS's dense auto-placement would,
 * each at the first place it fits from the top left (a card wider than the
 * grid takes all of it), then fills every cell they leave empty in the rows
 * they take, holes and the last row's end alike, with a filler each: the grid
 * ends on a full row at any width. Should the fillers run out, the card before
 * an empty cell widens into it. In reading order, for the DOM's.
 */
export function pack(cards: readonly CardSpec[], fillers: readonly CardSpec[], columns: number): Placed[] {
  const taken: boolean[][] = [];
  const free = (row: number, column: number, span: number, rows: number) => {
    for (let y = row; y < row + rows; y++) for (let x = column; x < column + span; x++) if (taken[y]?.[x]) return false;
    return true;
  };
  const take = ({ row, column, span, rows }: Omit<Placed, "card">) => {
    for (let y = row; y < row + rows; y++) for (let x = column; x < column + span; x++) (taken[y] ??= [])[x] = true;
  };

  const placed: Placed[] = [];
  for (const card of cards) {
    const span = Math.min(card.span, columns);
    let row = 0;
    let column = 0;
    find: for (; ; row++) for (column = 0; column + span <= columns; column++) if (free(row, column, span, card.rows)) break find;
    const spot = { card, row, column, span, rows: card.rows };
    take(spot);
    placed.push(spot);
  }

  const height = taken.length;
  let next = 0;
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < columns; column++) {
      if (taken[row]?.[column]) continue;
      const filler = fillers[next++];
      if (filler) placed.push({ card: filler, row, column, span: 1, rows: 1 });
      else {
        const before = placed.find((spot) => spot.row === row && spot.rows === 1 && spot.column + spot.span === column);
        if (before) before.span++;
      }
      take({ row, column, span: 1, rows: 1 });
    }
  }
  return placed.sort((a, b) => a.row - b.row || a.column - b.column);
}

import { DRAWER_WIDTH } from "surfacent-ui";
import type { CardSpec } from "./types";

/** The toolbar's sidebar, docked: as wide as its drawer, and what the page gives up beside it. */
export const SIDEBAR = DRAWER_WIDTH;
/** The narrowest column: as many fit as can, up to MAX_COLUMNS, then they widen. */
const MIN_COLUMN = 300;
const MAX_COLUMNS = 6;
/** A card's height until it's measured. */
const UNMEASURED = 280;
/** How uneven, at most, the columns under a wide card may be where it lands: more, and it waits for a flatter place. */
const LEDGE = 48;

/** How many columns of MIN_COLUMN or more fit in a width, `gap` apart, up to MAX_COLUMNS. One at least, also for a width not measured yet. */
export function columnsIn(width: number, gap: number) {
  return Math.min(MAX_COLUMNS, Math.max(1, Math.floor((width + gap) / (MIN_COLUMN + gap)) || 1));
}

/** The columns a card takes on a board of `columns`. */
export const spanOf = (card: CardSpec, columns: number) => Math.min(card.span, columns);

/** A card where the board puts it: its first column, how many it takes, its top and its height, in px. */
type Placed = { card: CardSpec; column: number; span: number; top: number; height: number };

/**
 * The masonry, every column ending on one line with no card stretched past
 * what it can show. The cards go in order, each where it lands highest (a
 * wide one on its columns' highest point, waiting while they're uneven there),
 * at its own height, `heights` as measured; a card left short above a wide one
 * grows into the room. Each column ends in a card that grows (the last ones in
 * order, the tallest on the shortest column), and those grow down to one line,
 * showing more of what they hold. Should there be fewer of them than columns,
 * the rest of the columns' last cards grow.
 */
export function masonry(cards: readonly CardSpec[], heights: Record<string, number>, columns: number, gap: number) {
  const natural = (card: CardSpec) => heights[card.id] ?? UNMEASURED;
  const growing = cards.filter((card) => card.grows && spanOf(card, columns) === 1);
  const ends = growing.slice(Math.max(0, growing.length - columns));
  const queue = cards.filter((card) => !ends.includes(card));

  const bottoms = Array<number>(columns).fill(0);
  const lasts: (Placed | undefined)[] = Array.from({ length: columns }, () => undefined);
  const placed: Placed[] = [];
  const topOf = (column: number) => (lasts[column] ? bottoms[column] + gap : 0);
  // Where a card of `span` columns lands: highest, then on the flattest place, then leftmost.
  const land = (span: number) => {
    let best = { column: 0, top: Infinity, slack: Infinity };
    for (let column = 0; column + span <= columns; column++) {
      const tops = Array.from({ length: span }, (_, k) => topOf(column + k));
      const top = Math.max(...tops);
      const slack = tops.reduce((sum, below) => sum + top - below, 0);
      if (top < best.top || (top === best.top && slack < best.slack)) best = { column, top, slack };
    }
    return best;
  };
  const put = (card: CardSpec, column: number, span: number, top: number, height: number) => {
    for (let k = column; k < column + span; k++) {
      const above = lasts[k];
      if (above?.span === 1) above.height += top - topOf(k);
    }
    const spot = { card, column, span, top, height };
    placed.push(spot);
    for (let k = column; k < column + span; k++) {
      bottoms[k] = top + height;
      lasts[k] = spot;
    }
  };

  while (queue.length) {
    const index = Math.max(0, queue.findIndex((card) => land(spanOf(card, columns)).slack <= LEDGE));
    const [card] = queue.splice(index, 1);
    const span = spanOf(card, columns);
    const { column, top } = land(span);
    put(card, column, span, top, natural(card));
  }

  const shortest = Array.from({ length: columns }, (_, column) => column).sort((a, b) => topOf(a) - topOf(b));
  const tallest = [...ends].sort((a, b) => natural(b) - natural(a));
  const line = Math.max(...shortest.map((column, k) => (tallest[k] ? topOf(column) + natural(tallest[k]) : bottoms[column])));
  shortest.forEach((column, k) => {
    const end = tallest[k];
    const last = lasts[column];
    if (end) put(end, column, 1, topOf(column), line - topOf(column));
    else if (last?.span === 1) last.height += line - bottoms[column];
  });
  return { placed: placed.sort((a, b) => a.top - b.top || a.column - b.column), height: line };
}

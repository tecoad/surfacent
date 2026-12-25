import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BoardCard, BoardContent, BoardHint, BoardRoot } from "./board";
import { columnsIn, masonry, spanOf } from "./layout";
import type { CardSpec } from "./types";

type GridProps = {
  cards: readonly CardSpec[];
  /** The width it lays out in. */
  width: number;
  /** The card the camera is on. */
  open: string | null;
  /** Zooms in on a card (a click, Enter, the arrows while zoomed in), or out. */
  onOpenChange: (id: string | null) => void;
};

/**
 * The board: a masonry of as many columns as fit the width (layout.ts), each
 * card placed where it lands, the wide ones on two columns, every column
 * ending on one line. The heights are measured off screen, each card drawn
 * once more at its width in a hidden rack, and again whenever one changes
 * size. Between the cards it's a board (board.ts): each cell a card to tab
 * to, arrow between and zoom in on.
 */
export function Grid({ cards, width, open, onOpenChange }: GridProps) {
  const ref = useRef<HTMLDivElement>(null);
  const rackRef = useRef<HTMLDivElement>(null);
  // The gap as laid out, which follows the page's density: the columns are worked out with it.
  const [gap, setGap] = useState(24);
  const [heights, setHeights] = useState<Record<string, number>>({});
  useLayoutEffect(() => {
    const measured = ref.current ? parseFloat(getComputedStyle(ref.current).columnGap) : gap;
    if (measured !== gap) setGap(measured);
  });
  const columns = columnsIn(width, gap);
  const column = (width - gap * (columns - 1)) / columns;
  const across = (span: number) => span * column + (span - 1) * gap;

  useLayoutEffect(() => {
    const rack = rackRef.current;
    if (!rack) return;
    const entries = [...rack.children] as HTMLElement[];
    const measure = () => {
      const next = Object.fromEntries(entries.map((entry) => [entry.dataset.measure, entry.offsetHeight]));
      setHeights((previous) => (entries.every((entry) => previous[entry.dataset.measure!] === next[entry.dataset.measure!]) ? previous : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const entry of entries) observer.observe(entry);
    return () => observer.disconnect();
  }, [column, columns, cards]);

  const board = useMemo(() => masonry(cards, heights, columns, gap), [cards, heights, columns, gap]);
  // Once measured, the cells ease to wherever the board moves them: a column more or less as the toolbar opens, a card that grew.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (settled || !Object.keys(heights).length) return;
    const frame = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(frame);
  }, [heights, settled]);

  return (
    <BoardRoot ref={ref} value={open} onValueChange={onOpenChange} className="relative gap-6" style={{ height: board.height }}>
      <BoardHint>{open ? "Arrow keys zoom on to the next card. Escape zooms out." : "Enter zooms in. Arrow keys move between cards."}</BoardHint>
      {board.placed.map(({ card, column: at, span, top, height }) => (
        <BoardCard
          key={card.id}
          value={card.id}
          label={card.label}
          data-cell={card.id}
          data-label={`${card.label} · ${card.origin}`}
          className={`absolute grid cursor-pointer grid-cols-1 focus-visible:outline-2 focus-visible:outline-offset-4 ${settled ? "transition-[left,top,width,height] duration-[420ms] ease-(--snap) motion-reduce:transition-none" : ""}`}
          style={{ left: at * (column + gap), top, width: across(span), height }}
        >
          <BoardContent className="grid grid-cols-1">{card.element}</BoardContent>
        </BoardCard>
      ))}
      {/* The rack: every card at its width and its own height, out of sight, to measure. */}
      <div ref={rackRef} aria-hidden="true" inert className="pointer-events-none invisible absolute top-0 left-0 h-0 overflow-hidden">
        {cards.map((card) => (
          <div key={card.id} data-measure={card.id} className="grid grid-cols-1" style={{ width: across(spanOf(card, columns)) }}>
            {card.element}
          </div>
        ))}
      </div>
    </BoardRoot>
  );
}

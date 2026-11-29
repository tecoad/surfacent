import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { columnsIn, masonry, spanOf } from "./layout";
import type { CardSpec } from "./types";

type GridProps = {
  cards: readonly CardSpec[];
  /** The width it lays out in. */
  width: number;
  /** Opens a card, saying how: a click, or Enter on a cell. */
  onOpen: (id: string, via: "pointer" | "keyboard") => void;
  /** The card the camera is on. */
  focus: string | null;
};

/**
 * The board: a masonry of as many columns as fit the width (layout.ts), each
 * card placed where it lands, the wide ones on two columns, every column
 * ending on one line. The heights are measured off screen, each card drawn
 * once more at its width in a hidden rack, and again whenever one changes
 * size. A cell opens with a click anywhere on it, or Enter once it has focus.
 */
export function Grid({ cards, width, onOpen, focus }: GridProps) {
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

  return (
    <div ref={ref} className="relative gap-6" style={{ height: board.height }}>
      {board.placed.map(({ card, column: at, span, top, height }) => (
        <div
          key={card.id}
          role="group"
          aria-label={card.label}
          tabIndex={0}
          data-cell={card.id}
          data-label={`${card.label} · ${card.origin}`}
          data-focus={focus === card.id || undefined}
          onClick={() => onOpen(card.id, "pointer")}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.target === event.currentTarget) onOpen(card.id, "keyboard");
          }}
          className="absolute grid cursor-pointer grid-cols-1 focus-visible:outline-2 focus-visible:outline-offset-4"
          style={{ left: at * (column + gap), top, width: across(span), height }}
        >
          {card.element}
        </div>
      ))}
      {/* The rack: every card at its width and its own height, out of sight, to measure. */}
      <div ref={rackRef} aria-hidden="true" inert className="pointer-events-none invisible absolute top-0 left-0 h-0 overflow-hidden">
        {cards.map((card) => (
          <div key={card.id} data-measure={card.id} className="grid grid-cols-1" style={{ width: across(spanOf(card, columns)) }}>
            {card.element}
          </div>
        ))}
      </div>
    </div>
  );
}

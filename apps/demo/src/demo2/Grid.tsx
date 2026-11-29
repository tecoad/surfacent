import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { columnsIn, pack } from "./layout";
import type { CardSpec } from "./types";

type GridProps = {
  cards: readonly CardSpec[];
  /** Feed cards for where a row would end short. */
  fillers: readonly CardSpec[];
  /** The width it lays out in. */
  width: number;
  /** Opens a card, saying how: a click, or Enter on a cell. */
  onOpen: (id: string, via: "pointer" | "keyboard") => void;
  /** The card the camera is on. */
  focus: string | null;
};

/**
 * The board: as many columns as fit the width, the cards packed on them
 * (layout.ts) and fillers where a row would end short, so it's always full,
 * every cell placed where pack put it. A cell opens with a click anywhere on
 * it, or Enter once it has focus.
 */
export function Grid({ cards, fillers, width, onOpen, focus }: GridProps) {
  const ref = useRef<HTMLDivElement>(null);
  // The gap as laid out, which follows the page's density: the columns are worked out with it.
  const [gap, setGap] = useState(24);
  useLayoutEffect(() => {
    const measured = ref.current ? parseFloat(getComputedStyle(ref.current).columnGap) : gap;
    if (measured !== gap) setGap(measured);
  });
  const columns = columnsIn(width, gap);
  const placed = useMemo(() => pack(cards, fillers, columns), [cards, fillers, columns]);

  return (
    <div ref={ref} className="relative grid gap-6" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {placed.map(({ card, column, row, span, rows }) => (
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
          className="relative grid min-w-0 cursor-pointer grid-cols-1 focus-visible:outline-2 focus-visible:outline-offset-4"
          style={{ gridColumn: `${column + 1} / span ${span}`, gridRow: `${row + 1} / span ${rows}` }}
        >
          {card.element}
        </div>
      ))}
    </div>
  );
}

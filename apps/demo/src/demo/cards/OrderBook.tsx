import { useState } from "react";
import { book } from "../data";
import { cents, count, usd } from "../format";
import { Card, Growing, Tabs } from "./parts";

const BOOKS = [
  { value: "Yes", label: "Trade Yes" },
  { value: "No", label: "Trade No" },
];

/** Polymarket's narrow book: a column for the depth bar, then the price centered, the shares and the total, in its proportions, each cell 8px in. */
const COLUMNS = "grid grid-cols-[28%_24%_24%_24%] items-center *:px-2";

// Polymarket's order book for the ticket's market, its rows as the
// production one: under its tabs (Trade Yes, Trade No: the No book is the Yes
// book turned over), the header, then the asks over the bids in 36px rows
// that touch, each level's depth a block the row's height in the first
// column, longer away from the spread, in its side's hue; its price in that
// hue and the shares and total muted, all in the strong caption; the last
// price and the spread between the sides. Four levels a side at the card's
// own height, more where it has room, both sides growing away from the
// spread. A row tints with its side's hue when pointed at.
export default function OrderBook() {
  const [side, setSide] = useState("Yes");
  // The No book: its asks are the Yes bids at 1 − the price, its bids the Yes asks.
  const flip = (levels: typeof book.asks) => levels.map((level) => ({ ...level, price: Math.round((1 - level.price) * 100) / 100 }));
  const asks = sum(side === "Yes" ? book.asks : flip(book.bids));
  const bids = sum(side === "Yes" ? book.bids : flip(book.asks));
  const whole = (asks[asks.length - 1]?.total ?? 0) + (bids[bids.length - 1]?.total ?? 0);
  const spread = (asks[0]?.price ?? 0) - (bids[0]?.price ?? 0);
  const rows = (levels: Level[], hue: string) => levels.map((level) => <LevelRow key={level.price} level={level} whole={whole} hue={hue} />);
  return (
    <Card className="flex flex-col">
      <h2 className="sr-only">Order book</h2>
      <header className="flex h-11.5 items-stretch border-b px-3">
        <Tabs items={BOOKS} label="Book" defaultValue="Yes" onValueChange={setSide} />
      </header>
      <div role="table" aria-label={`Order book, ${side}`} data-text="caption" className="flex min-h-0 flex-1 flex-col px-3 pb-3 font-medium tabular-nums">
        <div role="row" data-text="muted" className={`${COLUMNS} h-9 border-b`}>
          <span role="columnheader" className="sr-only">
            Depth
          </span>
          <span role="columnheader" className="text-center">
            Price
          </span>
          <span role="columnheader" className="text-right">
            Shares
          </span>
          <span role="columnheader" className="text-right">
            Total
          </span>
        </div>
        {/* The asks read upward from the spread: the highest at the top, the best last. */}
        <Growing label="Asks" from="bottom" least={4} role="rowgroup">
          {rows([...asks].reverse(), "red")}
        </Growing>
        <div role="row" data-text="muted" className={`${COLUMNS} h-8.5 border-y`}>
          <span role="cell">Last: {cents(book.lastPrice)}</span>
          <span role="cell" className="text-center whitespace-nowrap">
            Spread: {cents(spread)}
          </span>
        </div>
        <Growing label="Bids" least={4} role="rowgroup">
          {rows(bids, "green")}
        </Growing>
      </div>
    </Card>
  );
}

type Level = { price: number; size: number; shares: number; total: number };

/** Sums a side from the spread out: the shares and dollars to reach each level. */
function sum(levels: { price: number; size: number }[]): Level[] {
  let shares = 0;
  let total = 0;
  return levels.map((level) => {
    shares += level.size;
    total += level.size * level.price;
    return { ...level, shares, total };
  });
}

/** A level: its depth, the square root of its share of the whole book's dollars (never under 8%), a block the row's height; its price in its side's hue, its shares and the total to reach it, muted. */
function LevelRow({ level, whole, hue }: { level: Level; whole: number; hue: string }) {
  const depth = Math.max(0.08, Math.sqrt(level.total / whole));
  return (
    <div role="row" className={`${COLUMNS} group relative h-9 shrink-0`}>
      <span aria-hidden="true" data-color={hue} className="pointer-events-none absolute inset-0 bg-current opacity-0 transition-opacity group-hover:opacity-8" />
      <span role="cell" className="h-full !px-0">
        <span data-part="Depth" data-blank aria-hidden="true" data-color={hue} className="block h-full origin-left bg-current opacity-20" style={{ transform: `scaleX(${depth})` }} />
        <span className="sr-only">{Math.round(depth * 100)}% deep</span>
      </span>
      <span role="cell" data-color={hue} className="text-center">
        {cents(level.price)}
      </span>
      <span role="cell" data-text="muted" className="text-right">
        {count(level.size)}
      </span>
      <span role="cell" data-text="muted" className="text-right">
        {usd(level.total)}
      </span>
    </div>
  );
}

import { book } from "../data";
import { cents, count, usd } from "../format";
import { Segmented } from "./parts";

// Proposal: the book behind the ticket's market. Asks over bids, each level a row
// with its depth as a bar behind it (a mark), the last price and the spread
// between them.
export default function OrderBook() {
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-3 p-4">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 data-text="heading">Order book</h3>
          <p data-text="caption-muted" className="truncate">
            {book.outcome}
          </p>
        </div>
        <Segmented items={["Yes", "No"]} label="Book" />
      </header>
      <BookLevels />
    </article>
  );
}

type Level = { price: number; size: number; shares: number; total: number };

/** Sums each side from the spread out: the shares and dollars to reach that level. */
function sum(rows: { price: number; size: number }[]): Level[] {
  let shares = 0;
  let total = 0;
  return rows.map((row) => {
    shares += row.size;
    total += row.size * row.price;
    return { ...row, shares, total };
  });
}

/** The book's levels as a table. */
function BookLevels() {
  const asks = sum([...book.asks].sort((a, b) => a.price - b.price)).reverse();
  const bids = sum([...book.bids].sort((a, b) => b.price - a.price));
  const deepest = Math.max(asks[0].shares, bids[bids.length - 1].shares);
  const spread = asks[asks.length - 1].price - bids[0].price;
  return (
    <div role="table" aria-label="Order book" className="flex flex-col tabular-nums">
      <div role="row" data-text="caption-muted" className="grid grid-cols-3 px-2 pb-1">
        <span role="columnheader">Price</span>
        <span role="columnheader" className="text-right">
          Shares
        </span>
        <span role="columnheader" className="text-right">
          Total
        </span>
      </div>
      {asks.map((level) => (
        <LevelRow key={level.price} level={level} deepest={deepest} />
      ))}
      <div role="row" data-text="caption-muted" className="flex justify-between border-y px-2 py-1.5">
        <span role="cell">Last {cents(book.lastPrice)}</span>
        <span role="cell">Spread {cents(spread)}</span>
      </div>
      {bids.map((level) => (
        <LevelRow key={level.price} level={level} deepest={deepest} />
      ))}
    </div>
  );
}

function LevelRow({ level, deepest }: { level: Level; deepest: number }) {
  return (
    <div role="row" className="relative grid grid-cols-3 px-2 py-1">
      <span data-part="Depth" data-blank aria-hidden="true" className="absolute inset-y-0.5 left-0" style={{ width: `${(level.shares / deepest) * 100}%` }} />
      <span role="cell" className="relative">
        {cents(level.price)}
      </span>
      <span role="cell" className="relative text-right">
        {count(level.size)}
      </span>
      <span role="cell" className="relative text-right">
        {usd(level.total)}
      </span>
    </div>
  );
}

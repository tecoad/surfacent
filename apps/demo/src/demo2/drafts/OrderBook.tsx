import { book } from "../data";
import { cents, count, usd } from "../format";
import { Growing, Segmented } from "./parts";

// Proposal: the book behind the ticket's market. Asks over bids, each level a
// row with its depth as a bar behind it (a mark), the last price and the
// spread between them; four levels a side at the card's own height, more
// where it has room, both sides growing away from the spread.
export default function OrderBook() {
  const asks = sum(book.asks);
  const bids = sum(book.bids);
  const deepest = Math.max(asks[asks.length - 1].shares, bids[bids.length - 1].shares);
  const spread = asks[0].price - bids[0].price;
  const rows = (levels: Level[]) => levels.map((level) => <LevelRow key={level.price} level={level} deepest={deepest} />);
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
      <div role="table" aria-label="Order book" className="flex min-h-0 flex-1 flex-col tabular-nums">
        <div role="row" data-text="caption-muted" className="grid grid-cols-3 px-2 pb-1">
          <span role="columnheader">Price</span>
          <span role="columnheader" className="text-right">
            Shares
          </span>
          <span role="columnheader" className="text-right">
            Total
          </span>
        </div>
        <Growing label="Asks" from="bottom" least={rows(asks.slice(0, 4))} all={rows(asks)} />
        <div role="row" data-text="caption-muted" className="flex justify-between border-y px-2 py-1.5">
          <span role="cell">Last {cents(book.lastPrice)}</span>
          <span role="cell">Spread {cents(spread)}</span>
        </div>
        <Growing label="Bids" least={rows(bids.slice(0, 4))} all={rows(bids)} />
      </div>
    </article>
  );
}

type Level = { price: number; size: number; shares: number; total: number };

/** Sums a side from the spread out: the shares and dollars to reach each level. */
function sum(rows: { price: number; size: number }[]): Level[] {
  let shares = 0;
  let total = 0;
  return rows.map((row) => {
    shares += row.size;
    total += row.size * row.price;
    return { ...row, shares, total };
  });
}

function LevelRow({ level, deepest }: { level: Level; deepest: number }) {
  return (
    <div role="row" className="relative grid shrink-0 grid-cols-3 px-2 py-1">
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

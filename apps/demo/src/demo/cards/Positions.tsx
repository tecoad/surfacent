import { ArrowDownUp, Triangle } from "lucide-react";
import { positionSorts, positions } from "../data";
import { cents, usd } from "../format";
import { Card, Growing, Select } from "./parts";

/** The side's hue, as Polymarket paints it after the choice: Yes green, No red. */
const SIDE: Record<string, string> = { Yes: "green", No: "red" };

const rows = positions.map((row) => ({
  ...row,
  cost: row.contracts * row.entry,
  value: row.contracts * row.current,
}));
type Row = (typeof rows)[number];

/** A row's columns: the market and what it's worth now in a narrow card, every column of Polymarket's table once it's wide. */
const COLUMNS = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 @xl:grid-cols-[minmax(0,1fr)_3rem_3rem_4.5rem_4.5rem_8.5rem]";

const SORTS = positionSorts.map((sort) => ({
  ...sort,
  icon: <ArrowDownUp aria-hidden="true" className="size-4 shrink-0" />,
}));

// Polymarket's portfolio, two columns wide: its value in the condensed face
// and the sort; then the positions as its table (the market's art and title
// over the choice and its side in green or red, the price paid and now, the
// cost, what it pays if it wins, and what it's worth with its change, a caret
// and the amount in green or red). Three rows at the card's own height, more
// where it has room; narrow (a column on a phone), a row keeps the market and
// what it's worth.
export default function Positions() {
  const value = rows.reduce((total, row) => total + row.value, 0);
  return (
    <Card className="@container flex flex-col gap-4 p-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 data-text="muted">Portfolio</h2>
          <p data-text="display" className="tabular-nums">
            <span className="condensed">{usd(value)}</span>
          </p>
        </div>
        <Select items={SORTS} label="Sort by" className="w-44" />
      </header>
      <div role="table" aria-label={`${rows.length} positions`} className="flex min-h-0 flex-1 flex-col tabular-nums">
        <div role="row" data-text="faint" className={`${COLUMNS} hidden border-b pb-2 @xl:grid`}>
          <span role="columnheader">Market</span>
          <span role="columnheader" className="text-right">
            Entry
          </span>
          <span role="columnheader" className="text-right">
            Now
          </span>
          <span role="columnheader" className="text-right">
            Cost
          </span>
          <span role="columnheader" className="text-right">
            To win
          </span>
          <span role="columnheader" className="text-right">
            Current
          </span>
        </div>
        <Growing label="Positions" least={3} role="rowgroup" className="divide-y">
          {rows.map(line)}
        </Growing>
      </div>
    </Card>
  );
}

function line(row: Row) {
  const change = row.value - row.cost;
  return (
    <div role="row" key={row.id} className={`${COLUMNS} min-h-15 shrink-0 py-2.5`}>
      <div role="cell" className="flex min-w-0 items-center gap-3">
        <span data-blank data-surface="sunken" data-color={row.hue} data-corner="concentric" className="grid size-9 shrink-0 place-items-center overflow-hidden">
          {row.image ? (
            <img src={row.image} alt="" className="size-full object-cover" />
          ) : (
            <span data-text="caption-faint" className="font-medium">
              {row.market[0]}
            </span>
          )}
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium">{row.market}</p>
          <p data-text="caption-muted" className="flex min-w-0 items-center gap-1.5">
            <span className="truncate">{row.choice}</span>
            <span aria-hidden="true" data-corner="pill" className="size-0.75 shrink-0 bg-current" />
            <span data-color={SIDE[row.side]} className="shrink-0">
              {row.side}
            </span>
          </p>
        </div>
      </div>
      <span role="cell" className="hidden text-right @xl:block">
        {cents(row.entry)}
      </span>
      <span role="cell" className="hidden text-right @xl:block">
        {cents(row.current)}
      </span>
      <span role="cell" className="hidden text-right @xl:block">
        {usd(row.cost)}
      </span>
      <span role="cell" className="hidden text-right @xl:block">
        {usd(row.contracts)}
      </span>
      <span role="cell" className="flex flex-col items-end @xl:flex-row @xl:items-center @xl:justify-end @xl:gap-2">
        {usd(row.value)}
        <Change amount={change} share={change / row.cost} />
      </span>
    </div>
  );
}

/** A change in what a position is worth: a caret up in green or down in red, the amount, and its share of the cost where the table has room (800px, as Polymarket's). */
function Change({ amount, share }: { amount: number; share: number }) {
  const up = amount >= 0;
  return (
    <span data-down={!up || undefined} data-text="caption" data-color="green data-down:red" className="flex items-center gap-1 whitespace-nowrap">
      <Triangle aria-hidden="true" className={`size-2.5 fill-current ${up ? "" : "rotate-180"}`} />
      <span className="sr-only">{up ? "Up" : "Down"}</span>
      {usd(Math.abs(amount))}
      <span className="@max-[800px]:hidden">({Math.abs(share * 100).toFixed(1)}%)</span>
    </span>
  );
}

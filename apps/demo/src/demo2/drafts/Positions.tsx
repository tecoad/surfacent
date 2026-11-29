import { positions } from "../data";
import { cents, count, signedUsd, usd } from "../format";
import { Avatar, Growing, SelectTrigger } from "./parts";

/** The price's change since it was paid: "+11.3%". */
const change = (from: number, to: number) => {
  const share = ((to - from) / from) * 100;
  return `${share > 0 ? "+" : ""}${share.toFixed(1)}%`;
};

const rows = positions.map((row) => ({ ...row, value: row.contracts * row.current, paid: row.contracts * row.entry }));
type Row = (typeof rows)[number];

/** A row's columns: the market and the return in a narrow card, every column of the table once it's wide. */
const COLUMNS = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 @xl:grid-cols-[minmax(0,1fr)_6rem_4rem_5.5rem_7rem]";

// Proposal: the open positions as a table, two columns wide: the market and
// side, the price paid and now, the shares, what they're worth and what they
// made, its sign the only cue until it's painted. Three rows at the card's own
// height, more where it has room; narrow (a column on a phone), a row keeps
// the market and the return and folds the rest under the market.
export default function Positions() {
  const value = rows.reduce((total, row) => total + row.value, 0);
  return (
    <article data-part="Card" data-blank className="@container flex flex-col gap-4 p-5">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 data-text="heading">Positions</h3>
          <p data-text="caption-muted">
            {rows.length} open · {usd(value)}
          </p>
        </div>
        <SelectTrigger>Current value</SelectTrigger>
      </header>
      <div role="table" aria-label="Positions" className="flex min-h-0 flex-1 flex-col tabular-nums">
        <div role="row" data-text="caption-muted" className={`${COLUMNS} hidden pb-2 @xl:grid`}>
          <span role="columnheader">Market</span>
          <span role="columnheader" className="text-right">
            Avg → Now
          </span>
          <span role="columnheader" className="text-right">
            Shares
          </span>
          <span role="columnheader" className="text-right">
            Value
          </span>
          <span role="columnheader" className="text-right">
            Return
          </span>
        </div>
        <Growing label="Positions" least={rows.slice(0, 3).map(line)} all={rows.map(line)} />
      </div>
    </article>
  );
}

function line(row: Row) {
  return (
    <div role="row" key={row.id} className={`${COLUMNS} shrink-0 border-t py-2.5`}>
      <div role="cell" className="flex min-w-0 items-center gap-3">
        <Avatar>{row.marketTitle[0]}</Avatar>
        <div className="min-w-0">
          <p className="truncate">{row.marketTitle}</p>
          <p data-text="caption-muted" className="truncate">
            {row.sideLabel}
            <span className="@xl:hidden">
              {" "}
              · {count(row.contracts)} · {cents(row.entry)} → {cents(row.current)}
            </span>
          </p>
        </div>
      </div>
      <span role="cell" className="hidden text-right @xl:block">
        {cents(row.entry)} → {cents(row.current)}
      </span>
      <span role="cell" className="hidden text-right @xl:block">
        {count(row.contracts)}
      </span>
      <span role="cell" className="hidden text-right @xl:block">
        {usd(row.value)}
      </span>
      <span role="cell" className="flex flex-col items-end">
        {signedUsd(row.value - row.paid)} <span data-text="caption-muted">{change(row.entry, row.current)}</span>
      </span>
    </div>
  );
}

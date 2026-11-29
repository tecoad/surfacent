import { positions } from "../data";
import { cents, count, signedUsd, usd } from "../format";
import { Avatar, SelectTrigger } from "./parts";

/** The price's change since it was paid: "+11.3%". */
const change = (from: number, to: number) => {
  const share = ((to - from) / from) * 100;
  return `${share > 0 ? "+" : ""}${share.toFixed(1)}%`;
};

const COLUMNS = "grid grid-cols-[minmax(0,1fr)_6rem_4rem_5.5rem_7rem] items-center gap-3";

// Proposal: the open positions, a row each: the market and side, the price paid
// and now, the shares, what they're worth and what they made, its sign the only
// cue until it's painted.
export default function Positions() {
  const rows = positions.map((row) => ({ ...row, value: row.contracts * row.current, paid: row.contracts * row.entry }));
  const value = rows.reduce((total, row) => total + row.value, 0);
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-4 p-5">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h3 data-text="heading">Positions</h3>
          <p data-text="caption-muted">
            {rows.length} open · {usd(value)}
          </p>
        </div>
        <SelectTrigger>Current value</SelectTrigger>
      </header>
      <div role="table" aria-label="Positions" className="flex flex-col tabular-nums">
        <div role="row" data-text="caption-muted" className={`${COLUMNS} pb-2`}>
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
        {rows.map((row) => (
          <div role="row" key={row.id} className={`${COLUMNS} border-t py-2.5`}>
            <div role="cell" className="flex min-w-0 items-center gap-3">
              <Avatar>{row.marketTitle[0]}</Avatar>
              <div className="min-w-0">
                <p className="truncate">{row.marketTitle}</p>
                <p data-text="caption-muted" className="truncate">
                  {row.sideLabel}
                </p>
              </div>
            </div>
            <span role="cell" className="text-right">
              {cents(row.entry)} → {cents(row.current)}
            </span>
            <span role="cell" className="text-right">
              {count(row.contracts)}
            </span>
            <span role="cell" className="text-right">
              {usd(row.value)}
            </span>
            <span role="cell" className="text-right">
              {signedUsd(row.value - row.paid)} <span data-text="caption-muted">{change(row.entry, row.current)}</span>
            </span>
          </div>
        ))}
      </div>
    </article>
  );
}

import { BookOpen } from "lucide-react";
import { ticket } from "../data";
import { cents } from "../format";
import { Avatar, Button, IconButton, Rule, SelectTrigger, Segmented, Stepper } from "./parts";

// Print 3, a limit order: the order type in the header, the market and its side,
// the price and the shares as steppers (the shares with steps to add), the expiry
// and the submit, in sections split by lines.
export default function TradeTicket() {
  return (
    <article data-part="Card" data-blank className="flex min-w-0 flex-col">
      <header className="flex items-center justify-between gap-3 py-2 pr-2 pl-4">
        <h3 data-text="heading">Trade</h3>
        <SelectTrigger>{ticket.orderTypes[0].label}</SelectTrigger>
      </header>
      <Rule />
      <section className="flex items-center gap-3 p-4">
        <Avatar className="size-10">NE</Avatar>
        <div className="min-w-0 flex-1">
          <p data-text="caption-muted" className="truncate">
            {ticket.market.title}
          </p>
          <p data-text="heading" className="truncate">
            {ticket.market.outcome}
          </p>
        </div>
        <Segmented items={ticket.sides} label="Side" />
      </section>
      <Rule dashed />
      <section className="flex items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p>Limit price</p>
          <p data-text="caption-muted" className="tabular-nums">
            Bid {cents(ticket.bestBid, 1)} • Ask {cents(ticket.bestAsk, 1)}
          </p>
        </div>
        <Stepper value={cents(ticket.limitPrice)} label="Limit price" />
      </section>
      <Rule />
      <section className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <p>Shares</p>
          <Stepper value={String(ticket.shares)} label="Shares" />
        </div>
        <div className="flex justify-end gap-2">
          {ticket.shareSteps.map((step) => (
            <Button key={step}>{step > 0 ? `+${step}` : step}</Button>
          ))}
        </div>
      </section>
      <Rule />
      <section className="flex items-center justify-between gap-3 py-2 pr-2 pl-4">
        <span data-text="muted">Expires</span>
        <SelectTrigger>{ticket.expiries[0].label}</SelectTrigger>
      </section>
      <footer className="flex gap-2 px-4 pt-2 pb-4">
        <IconButton label="Rules">
          <BookOpen aria-hidden="true" className="size-4" />
        </IconButton>
        <Button className="flex-1">Log in to trade</Button>
      </footer>
    </article>
  );
}

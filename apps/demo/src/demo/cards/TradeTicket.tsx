import { BookOpen } from "lucide-react";
import { useState } from "react";
import { ticket } from "../data";
import { cents } from "../format";
import { Button, Card, IconButton, Logo, PrimaryButton, Rule, Segmented, Select, Stepper, Tabs } from "./parts";

/** The sides, neutral as Polymarket's: only the title says No, in red. */
const SIDES = ticket.sides.map((side) => ({ value: side, label: side }));
const ORDER_TYPES = ticket.orderTypes.map(({ id, label }) => ({ value: id, label }));
const EXPIRIES = ticket.expiries.map(({ id, label }) => ({ value: id, label }));
const TABS = [
  { value: "trade", label: "Trade" },
  { value: "positions", label: "Positions" },
];

// Print 3, Polymarket's trade widget for a limit order, its sizes as the
// production one: a 46px bar of tabs over the card's hairline, with the
// order type as strong text at its end; the market (its art, the event over
// the outcome) and its side as a pill, tight; then sections split by lines,
// tighter than its own (12px across and 14px down): the limit price and the
// shares as 148px steppers, the shares with steps to add, tight, that can't
// take it under zero; the expiry; and the submit, loose like
// Polymarket's large buttons and in the side's color (green for Yes, red for
// No, as on a market whose Yes and No trade apart), beside the book, which is
// raised and made of glass.
export default function TradeTicket() {
  const [side, setSide] = useState(ticket.sides[0]);
  const [shares, setShares] = useState<number | null>(ticket.shares);
  const held = shares ?? 0;
  return (
    <Card corner="1.5" className="flex min-w-0 flex-col">
      <h2 className="sr-only">Trade</h2>
      <header className="flex h-11.5 items-stretch justify-between gap-3 border-b px-3.5">
        <Tabs items={TABS} label="Ticket" defaultValue="trade" />
        <Select items={ORDER_TYPES} label="Order type" variant="text" className="self-center" />
      </header>
      <section data-corner="concentric" className="flex items-center gap-3 p-3">
        <Logo src={ticket.market.logo} className="size-11" />
        <div className="min-w-0 flex-1">
          <p data-text="muted" className="truncate">
            {ticket.market.title}
          </p>
          <p data-text="heading" className="truncate">
            {side === "No" && (
              <>
                <span data-color="red" className="font-normal">
                  No
                </span>{" "}
                •{" "}
              </>
            )}
            {ticket.market.outcome}
          </p>
        </div>
        <div data-density="tight">
          <Segmented items={SIDES} label="Side" defaultValue={ticket.sides[0]} onValueChange={setSide} corner="pill" />
        </div>
      </section>
      <Rule dashed />
      <section data-corner="concentric" className="flex items-center justify-between gap-3 px-3 py-3.5">
        <div className="min-w-0">
          <p>Limit price</p>
          <p data-text="caption-muted" className="tabular-nums">
            Bid {cents(ticket.bestBid, 1)} • Ask {cents(ticket.bestAsk, 1)}
          </p>
        </div>
        <Stepper defaultValue={Math.round(ticket.limitPrice * 100)} min={1} max={99} unit="¢" label="Limit price" />
      </section>
      <Rule />
      <section data-corner="concentric" className="flex flex-col gap-4 px-3 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <p>Shares</p>
          <Stepper value={shares} onValueChange={setShares} label="Shares" />
        </div>
        <div data-density="tight" className="flex justify-end gap-2">
          {ticket.shareSteps.map((step) => (
            <Button key={step} disabled={held + step < 0} onClick={() => setShares(Math.max(0, held + step))} className="font-medium">
              {step > 0 ? `+${step}` : step}
            </Button>
          ))}
        </div>
      </section>
      <Rule />
      <div data-corner="concentric" className="flex items-center justify-between gap-3 px-3 py-3.5">
        <span data-text="caption-muted">Expires</span>
        <Select items={EXPIRIES} label="Expires" variant="muted" />
      </div>
      <footer data-side={side} data-density="loose" data-corner="concentric" className="group/side flex gap-2 px-3 pb-3">
        <IconButton label="Order book" variant="raised" material="glass">
          <BookOpen aria-hidden="true" className="size-4" />
        </IconButton>
        <PrimaryButton color="green-tint group-data-[side=No]/side:red" material="glass" className="flex-1">
          Log in to trade
        </PrimaryButton>
      </footer>
    </Card>
  );
}

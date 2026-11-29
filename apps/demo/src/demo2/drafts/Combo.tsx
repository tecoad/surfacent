import { Layers } from "lucide-react";
import { combo } from "../data";
import { percent, usd } from "../format";
import { Avatar, Button } from "./parts";

// Proposal from the feed's premade combos: the combo's mark and how many
// markets it joins, its title, a row per leg (a pending mark, the pick, its
// price), and the payout button: what the stake pays if every leg wins.
export default function Combo() {
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-4 p-5">
      <header className="flex items-center gap-2">
        <Avatar className="size-6">
          <Layers aria-hidden="true" className="size-3.5" />
        </Avatar>
        <span data-text="caption-muted">{combo.legs.length} markets</span>
      </header>
      <h3 data-text="heading">{combo.title}</h3>
      <ul className="flex flex-col gap-2 tabular-nums">
        {combo.legs.map((leg) => (
          <li key={leg.title} className="flex items-center gap-3">
            <span data-part="Indicator" data-blank aria-label="Pending" className="size-3 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{leg.title}</span>
            <span data-text="muted">{percent(leg.price)}</span>
          </li>
        ))}
      </ul>
      <Button className="mt-auto w-full">
        {usd(combo.stake)} <span data-text="muted">→</span> {usd(combo.payout)}
      </Button>
    </article>
  );
}

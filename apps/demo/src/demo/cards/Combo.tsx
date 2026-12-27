import { ChartColumn, Layers, Users } from "lucide-react";
import { combo } from "../data";
import { count, percent, usd, volume } from "../format";
import { Button, Card, Rule } from "./parts";

// Polymarket's premade combo, 16px in as its market cards: its title in the
// strong face, with the combo's mark and how many legs it joins; a 24px row
// per leg on a rail of dots (the pick, its price); under a line, the payout
// button in the combo's violet, rounded like Polymarket's on its own: what
// the stake pays if every leg wins; and, tight like Polymarket's 13px
// stats, how many trade it and their volume.
export default function Combo() {
  return (
    <Card className="flex flex-col gap-3 p-4">
      <header className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate font-medium">{combo.title}</h2>
        <span data-text="caption-muted" className="flex shrink-0 items-center gap-1.5">
          <Layers aria-hidden="true" className="size-4" />
          {combo.legs.length} legs
        </span>
      </header>
      <ul data-text="faint" className="relative flex flex-col tabular-nums before:absolute before:top-3 before:bottom-3 before:left-0.75 before:w-0.5 before:bg-current">
        {combo.legs.map((leg) => (
          <li key={leg.title} className="flex h-6 items-center gap-3">
            <span aria-hidden="true" data-corner="pill" className="relative size-2 shrink-0 bg-current" />
            <span data-text="muted" className="min-w-0 flex-1 truncate">
              {leg.title}
            </span>
            {percent(leg.price)}
          </li>
        ))}
      </ul>
      <Rule />
      <Button variant="raised" color="violet-tint" material="glass" corner="0.5" className="mt-auto w-full">
        <span data-text="muted">{usd(combo.stake)} pays</span>
        {usd(combo.payout)}
      </Button>
      <footer data-density="tight" data-text="muted" className="flex items-center gap-4 tabular-nums">
        <span className="flex items-center gap-1">
          <Users aria-hidden="true" className="size-3.5" />
          {count(combo.traders)}
        </span>
        <span className="flex items-center gap-1">
          <ChartColumn aria-hidden="true" className="size-3.5" />
          {volume(combo.volume)}
        </span>
      </footer>
    </Card>
  );
}

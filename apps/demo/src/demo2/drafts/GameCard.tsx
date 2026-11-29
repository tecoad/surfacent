import { LayoutGrid } from "lucide-react";
import { game } from "../data";
import { multiplier, percent, time } from "../format";
import { Avatar, Button, Meter } from "./parts";

// Print 1. The card is the box; each side of the game is a row of marks (its
// logo, the odds bar under its name) ending in its price button.
export default function GameCard() {
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-4 p-5">
      <header className="min-w-0">
        <h3 data-text="heading" className="truncate">
          {game.title}
        </h3>
        <p data-text="caption-muted">
          {time(game.startTime)} · {game.contextLabel}
        </p>
      </header>
      <ul className="flex flex-col gap-3">
        {game.outcomes.map(({ label, price, team }) => (
          <li key={label} className="flex items-center gap-3">
            <Avatar>{team.abbreviation}</Avatar>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="truncate">{label}</span>
              <Meter value={price ?? 0} label={`${label} chance`} className="w-full max-w-40" />
            </div>
            <span data-text="muted" className="tabular-nums">
              {price !== null && multiplier(price)}
            </span>
            <Button className="w-18">{percent(price)}</Button>
          </li>
        ))}
      </ul>
      <footer className="mt-auto flex items-center gap-2">
        <Avatar className="size-6">
          <LayoutGrid aria-hidden="true" className="size-3.5" />
        </Avatar>
        <span data-text="caption-muted">{game.displayMarketCount} markets</span>
      </footer>
    </article>
  );
}

import { Layers, Video } from "lucide-react";
import { game } from "../data";
import { count, multiplier, percent, time, volume } from "../format";
import { Badge, Card, Logo, Meter, Price, Prices } from "./parts";

// Print 1, Polymarket's game card, 16px in as its market cards: the title
// and kickoff, then each side of the game, a 40px row of marks 4px from the
// next (its helmet, the odds bar under its name in its hue) ending in the
// payout and its price to buy, raised and made of glass, one chosen at most; at
// the foot, the way into a combo, how many markets and their volume, and WATCH.
export default function GameCard() {
  return (
    <Card className="flex flex-col gap-3 p-4">
      <header className="min-w-0">
        <h2 data-text="heading" className="truncate">
          {game.title}
        </h2>
        <p data-text="muted" className="tabular-nums">
          {time(game.startTime)} · {game.contextLabel}
        </p>
      </header>
      <Prices label="Prices">
        <ul className="flex flex-col gap-1">
          {game.outcomes.map(({ label, price, team }) => (
            <li key={label} className="flex min-h-10 items-center gap-3">
              <Logo src={team.logo.left} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate">{label}</span>
                <Meter value={price ?? 0} label={`${label} chance`} color={team.hue} />
              </div>
              <span data-text="muted" className="tabular-nums">
                {price !== null && multiplier(price)}
              </span>
              <Price value={team.abbreviation} label={`${label}, ${percent(price)}`} hue={team.hue} surface="raised hover:up active:down" material="glass" corner="1" className="w-15">
                {percent(price)}
              </Price>
            </li>
          ))}
        </ul>
      </Prices>
      <footer className="mt-auto flex items-center gap-2">
        <button type="button" aria-label="Build a combo" data-blank data-surface="flat hover:up active:down" data-color="violet" data-corner="concentric" className="grid size-7 shrink-0 place-items-center">
          <Layers aria-hidden="true" className="size-4" />
        </button>
        <span data-text="faint" className="min-w-0 flex-1 truncate tabular-nums">
          {count(game.displayMarketCount)} markets · {volume(game.volume)} Vol
        </span>
        <Badge surface="sunken" className="condensed">
          <Video aria-hidden="true" className="size-3" />
          Watch
        </Badge>
      </footer>
    </Card>
  );
}

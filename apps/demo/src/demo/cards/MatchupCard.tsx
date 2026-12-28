import { game } from "../data";
import { day, percent, time } from "../format";
import { Card, Logo, Price, Prices } from "./parts";

// Print 2, Polymarket's top game, sunk into the board: the two helmets (62px;
// 56px, then 48px, as the card narrows) face each other with their records
// under them and the title between, two condensed lines at a figure's size, over
// the kickoff; a price to buy per side, loose like Polymarket's 52px buttons and
// made of liquid, raised, one chosen at most, which takes its side's hue. Each
// side's hue glows faintly at its edge of the card.
export default function MatchupCard() {
  const [home, away] = game.outcomes;
  return (
    <Card surface="sunken" corner="2" className="@container relative isolate flex flex-col gap-4 overflow-hidden p-4">
      <Glow hue={home.team.hue} side="left" />
      <Glow hue={away.team.hue} side="right" />
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 @sm:gap-3">
        <Side logo={home.team.logo.left} record={home.team.record} />
        <div className="flex flex-col items-center gap-1 pt-2 text-center">
          <h2 data-text="figure">
            <span className="condensed block">{home.label} vs</span>
            <span className="condensed block">{away.label}</span>
          </h2>
          <p data-text="muted" className="text-balance tabular-nums @[20rem]:whitespace-nowrap">
            {day(game.startTime)} · {time(game.startTime)}
          </p>
        </div>
        <Side logo={away.team.logo.right} record={away.team.record} />
      </div>
      <Prices label="Prices" orientation="horizontal" className="mt-auto">
        <div data-density="loose" className="grid grid-cols-2 gap-1.5">
          {game.outcomes.map(({ label, team, price }) => (
            <Price key={team.abbreviation} value={team.abbreviation} label={`${label}, ${percent(price)}`} hue={team.hue} surface="raised hover:up active:down" material="liquid">
              <span data-text="muted" className="font-normal">
                {team.abbreviation}
              </span>
              {percent(price)}
            </Price>
          ))}
        </div>
      </Prices>
    </Card>
  );
}

/** A side of the game: its helmet, facing the other, and its record, sunk into the card. */
function Side({ logo, record }: { logo: string; record: string }) {
  return (
    <div className="flex flex-col items-center gap-2.5">
      <Logo src={logo} className="size-12 @[20rem]:size-14 @sm:size-15.5" />
      <span data-blank data-surface="sunken" data-corner="concentric" data-text="muted" className="flex h-6 items-center px-1.75 whitespace-nowrap tabular-nums">
        {record}
      </span>
    </div>
  );
}

/** A side's glow: a wide circle of its hue, faint and fading out, at its edge of the card. A gradient, since a blurred circle shows its box through the liquid of the prices. It's paint, so it goes with the paint (Wireframe, Anatomy). */
function Glow({ hue, side }: { hue: string; side: "left" | "right" }) {
  return (
    <span
      aria-hidden="true"
      data-color={hue}
      className={`pointer-events-none absolute top-1/2 -z-1 size-70 -translate-y-1/2 bg-radial-[closest-side] from-current from-50% to-transparent opacity-[calc(var(--config-paint,1)*0.1)] ${side === "left" ? "-left-44" : "-right-44"}`}
    />
  );
}

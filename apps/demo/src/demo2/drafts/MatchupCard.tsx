import { game } from "../data";
import { day, percent, time } from "../format";
import { Avatar, Badge, Button } from "./parts";

// Print 2, the featured game: the two helmets face each other with their
// records under them, the title between, and a button per side.
export default function MatchupCard() {
  const [home, away] = game.outcomes;
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-5 p-5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Side abbreviation={home.team.abbreviation} record={home.team.record} />
        <div className="flex flex-col items-center gap-1 text-center">
          <h3 data-text="title" className="text-balance uppercase">
            {home.label} vs {away.label}
          </h3>
          <p data-text="caption-muted">
            {day(game.startTime)} · {time(game.startTime)}
          </p>
        </div>
        <Side abbreviation={away.team.abbreviation} record={away.team.record} />
      </div>
      <div className="mt-auto grid grid-cols-2 gap-3">
        {game.outcomes.map(({ team, price }) => (
          <Button key={team.abbreviation}>
            <span data-text="muted">{team.abbreviation}</span>
            {percent(price)}
          </Button>
        ))}
      </div>
    </article>
  );
}

function Side({ abbreviation, record }: { abbreviation: string; record: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <Avatar className="size-14">{abbreviation}</Avatar>
      <Badge>{record}</Badge>
    </div>
  );
}

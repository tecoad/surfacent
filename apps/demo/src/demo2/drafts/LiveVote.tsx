import { race } from "../data";
import { count, percent } from "../format";
import { Avatar, Badge, Button } from "./parts";

// Proposal from the feed's race card: the race and its rating, how much is
// counted and who leads, the live vote as a split bar (each side grows from its
// end, a mark at 50%) with each side's votes and share under it, the others,
// and a row per candidate with their price.
export default function LiveVote() {
  const [left, right] = race.candidates;
  const others = race.totalVotes - left.votes - right.votes;
  const lead = left.votes - right.votes;
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-4 p-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 data-text="heading">{race.title}</h3>
          <p data-text="caption-muted" className="tabular-nums">
            {Math.round(race.percentCounted)}% counted · {left.name.split(" ")[1]} leads by {count(lead)} votes
          </p>
        </div>
        <Badge>{race.rating}</Badge>
      </header>
      <div className="flex flex-col gap-1.5 tabular-nums">
        <div role="img" aria-label={`${left.share}% to ${right.share}%`} data-part="Meter" data-blank className="relative flex h-3 justify-between">
          <span data-blank className="h-full" style={{ width: `${left.share}%` }} />
          <span aria-hidden="true" className="absolute inset-y-[-3px] left-1/2 border-l border-dashed" />
          <span data-blank className="h-full" style={{ width: `${right.share}%` }} />
        </div>
        <div data-text="caption-muted" className="flex justify-between">
          <span>
            {count(left.votes)} · {left.share}%
          </span>
          <span>
            {count(right.votes)} · {right.share}%
          </span>
        </div>
        <p data-text="caption-faint">
          Others {count(others)} · {(100 - left.share - right.share).toFixed(2)}%
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {race.candidates.map((candidate) => (
          <li key={candidate.name} className="flex items-center gap-3">
            <Avatar>{candidate.party}</Avatar>
            <span className="min-w-0 flex-1 truncate">
              {candidate.name} <span data-text="muted">({candidate.party})</span>
            </span>
            <Button className="w-18">{percent(candidate.price)}</Button>
          </li>
        ))}
      </ul>
    </article>
  );
}

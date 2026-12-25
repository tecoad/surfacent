import { race } from "../data";
import { count, multiplier, percent } from "../format";
import { Avatar, Badge, Card, LiveDot, Meter, Price, Prices } from "./parts";

/** Each party's hue. */
const PARTY: Record<string, string> = { D: "blue", R: "red" };
/** A rating's badge, dyed with the tint of the party it leans to, each token whole; and the party it names. */
const RATING: Record<string, { tint: string; party: string }> = {
  D: { tint: "blue-tint", party: "Democrat" },
  R: { tint: "red-tint", party: "Republican" },
};

/** A share of the vote: "48.2%". */
const share = (value: number) => `${value.toFixed(1)}%`;

/** "M. Peltola", as Polymarket shortens a candidate. */
const short = (name: string) => {
  const [first = "", ...rest] = name.split(" ");
  return `${first[0]}. ${rest.join(" ")}`;
};

// Polymarket's race card while votes come in: the race and its rating, how
// safe the seat is for a party (Safe, Likely, Lean, Tossup), as a badge in
// that party's tint that spells itself out when pointed at; a row
// per candidate (their portrait on their party's hue, their name over their
// chance, the payout and their price to buy, one chosen at most); and, under
// a line, the live vote: how much is counted and who leads, then the split
// bar, each side filling from its end by its share of the counted vote times
// the part counted, so the hatched middle is the vote still to count, with a
// dashed mark at half; each side's votes and share under it and the others
// under them.
export default function LiveVote() {
  const [left, right] = race.candidates;
  const counted = Math.round(race.percentCounted);
  const others = race.totalVotes - left.votes - right.votes;
  const fill = (votes: number) => `${(votes / race.totalVotes) * race.percentCounted}%`;
  const rating = RATING[race.rating.slice(-1)];
  return (
    <Card className="flex flex-col gap-3 p-4">
      <header className="flex items-start justify-between gap-3">
        <h2 data-text="heading" className="min-w-0">
          {race.title}
        </h2>
        <Badge color={rating?.tint} className="mt-0.5">
          <abbr title={`${race.rating.slice(0, -2)} ${rating?.party}`} className="no-underline">
            {race.rating}
          </abbr>
        </Badge>
      </header>
      <Prices label="Prices">
        <ul className="flex flex-col gap-2">
          {race.candidates.map((candidate) => (
            <li key={candidate.name} className="flex min-h-10 items-center gap-3">
              <Avatar src={candidate.photo} color={PARTY[candidate.party]} corner="concentric" className="size-7">
                {candidate.party}
              </Avatar>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate">
                  {short(candidate.name)} <span data-text="muted">({candidate.party})</span>
                </span>
                <Meter value={candidate.price} label={`${candidate.name} chance`} color={PARTY[candidate.party]} className="w-full max-w-30.5" />
              </div>
              <span data-text="muted" className="tabular-nums">
                {multiplier(candidate.price)}
              </span>
              <Price value={candidate.name} label={`${candidate.name}, ${percent(candidate.price)}`} hue={PARTY[candidate.party] ?? "accent"} className="w-15">
                {percent(candidate.price)}
              </Price>
            </li>
          ))}
        </ul>
      </Prices>
      {/* Bleeds to the card's edges at the card's density, then goes tight inside: its 16px are 5 tight steps. */}
      <section aria-label="Live vote" className="-mx-4 -mb-4 border-t">
        <div data-density="tight" data-corner="concentric" className="flex flex-col gap-2.5 p-5 tabular-nums">
          <p className="flex items-center gap-1.5">
            <LiveDot />
            <span className="font-medium">{counted}% counted</span>
            <span data-text="muted">
              • {left.name.split(" ")[1]} leads by {count(left.votes - right.votes)} votes
            </span>
          </p>
          <div role="img" aria-label={`${left.name} ${share(left.share)}, ${right.name} ${share(right.share)}, ${counted}% counted`} data-part="Meter" data-blank className="relative">
            <div data-surface="sunken" data-corner="concentric" className="relative h-1.5 overflow-hidden">
              <span data-text="faint" className="absolute inset-0 bg-[repeating-linear-gradient(-45deg,currentColor_0_2px,transparent_2px_4px)] opacity-60" />
              <span data-blank data-surface="raised-2" data-color={PARTY[left.party]} className="absolute inset-y-0 left-0" style={{ width: fill(left.votes) }} />
              <span data-blank data-surface="raised-2" data-color={PARTY[right.party]} className="absolute inset-y-0 right-0" style={{ width: fill(right.votes) }} />
            </div>
            <span aria-hidden="true" data-text="faint" className="absolute top-1/2 left-1/2 flex h-3.5 -translate-x-1/2 -translate-y-1/2 flex-col gap-0.5">
              <span data-corner="pill" className="h-[3px] w-0.5 bg-current" />
              <span data-corner="pill" className="h-1 w-0.5 bg-current" />
              <span data-corner="pill" className="h-[3px] w-0.5 bg-current" />
            </span>
          </div>
          <div data-text="caption" className="flex justify-between gap-2">
            {[left, right].map((candidate) => (
              <span key={candidate.name}>
                <span className="font-medium">{count(candidate.votes)} votes</span> <span data-text="faint">{share(candidate.share)}</span>
              </span>
            ))}
          </div>
          <p data-text="caption-faint" className="text-center">
            Others {share(100 - left.share - right.share)} · {count(others)} votes
          </p>
        </div>
      </section>
    </Card>
  );
}

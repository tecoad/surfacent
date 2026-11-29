import { BadgeCheck } from "lucide-react";
import { profile } from "../data";
import { count, monthDay, signedUsd, volume } from "../format";
import { Avatar, Button, Sparkline } from "./parts";

// Proposal from the profile page: the trader (avatar, name with the verified
// mark, handle and since when, bio), their numbers (return, volume, followers,
// following), the mutuals you share, shown as a stack of faces, and Follow (a
// toggle); then their last seven days in a card of its own: the P&L, its trend
// (which takes the room the card is given) and the best day.
export default function Profile() {
  const stats = [
    ["Return", signedUsd(profile.pnl)],
    ["Volume", volume(profile.volume)],
    ["Followers", count(profile.followers)],
    ["Following", count(profile.following)],
  ];
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-4 p-5">
      <header className="flex items-center gap-3">
        <Avatar className="size-14">{profile.displayName[0]}</Avatar>
        <div className="min-w-0">
          <h3 data-text="heading" className="flex items-center gap-1.5">
            {profile.displayName}
            {profile.verified && <BadgeCheck aria-label="Verified" className="size-4" />}
          </h3>
          <p data-text="caption-muted">
            @{profile.username} · Joined {profile.joined}
          </p>
        </div>
      </header>
      <p data-text="muted">{profile.bio}</p>
      <dl className="grid grid-cols-4 gap-2 tabular-nums">
        {stats.map(([term, value]) => (
          <div key={term} className="min-w-0">
            <dd className="truncate font-medium">{value}</dd>
            <dt data-text="caption-muted">{term}</dt>
          </div>
        ))}
      </dl>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          <span className="flex -space-x-2">
            {profile.mutuals.previews.map((name) => (
              <Avatar key={name} className="size-6">
                {name[0]}
              </Avatar>
            ))}
          </span>
          <span data-text="caption-muted">{profile.mutuals.count} mutuals</span>
        </span>
        <Button>Follow</Button>
      </div>
      <section aria-label="Last 7 days" data-part="Card" data-blank className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <span data-text="caption-muted">Last 7 days</span>
          <span className="font-medium tabular-nums">{signedUsd(profile.week.pnl)}</span>
        </div>
        <Sparkline values={profile.week.trend} className="min-h-10 flex-1" />
        <p data-text="caption-muted" className="tabular-nums">
          Best day {monthDay(profile.week.bestDay.date)} · {signedUsd(profile.week.bestDay.pnl)}
        </p>
      </section>
    </article>
  );
}

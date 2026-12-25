import { Ban, BadgeCheck, Share } from "lucide-react";
import { useState } from "react";
import { profile } from "../data";
import { count, monthDay, signedUsd, signedVolume, volume } from "../format";
import { Avatar, Card, MoreMenu, PressButton, Sparkline } from "./parts";

/** The hues a face without a photo takes, picked from its name the way Polymarket seeds its gradients from an ID. */
const HUES = ["violet", "teal", "amber", "rose", "cyan", "lime"];
const hueOf = (name: string) => HUES[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % HUES.length];

const ACTIONS = [
  { value: "share", label: "Share profile", icon: <Share aria-hidden="true" className="size-4" /> },
  {
    value: "block",
    label: "Block",
    icon: <Ban aria-hidden="true" className="size-4" />,
    color: "red-tint",
    apart: true,
  },
];

// Polymarket's profile: the trader's face in their hue, Follow (Following
// once pressed, one more follower) and a ⋯ menu; the name in the condensed
// face, as written, with the verified mark in yellow; the handle and since
// when; the bio; their figures (the return in green, up); the mutuals you
// share as a stack of faces; and their last seven days in a card of its own:
// the P&L and its stepped line, in green while up, and the best day.
export default function Profile() {
  const [following, setFollowing] = useState(false);
  const up = profile.pnl > 0 ? "green" : undefined;
  const weekUp = profile.week.pnl > 0 ? "green" : undefined;
  const figures = [
    { term: "Return", value: signedVolume(profile.pnl), color: up },
    { term: "Volume", value: volume(profile.volume) },
    { term: "Followers", value: count(profile.followers + (following ? 1 : 0)) },
    { term: "Following", value: count(profile.following) },
  ];
  return (
    <Card className="flex flex-col gap-4 p-5">
      <header className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <Avatar color={hueOf(profile.username)} className="size-14">
            {profile.displayName[0]}
          </Avatar>
          <div className="flex gap-2">
            <PressButton pressed={following} onPressedChange={setFollowing}>
              {following ? "Following" : "Follow"}
            </PressButton>
            <MoreMenu label="More" items={ACTIONS} />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <h2 data-text="figure" className="flex items-center gap-1.5">
            <span className="condensed normal-case!">{profile.displayName}</span>
            {profile.verified && <BadgeCheck aria-label="Verified" role="img" data-color="yellow" className="size-6 shrink-0" />}
          </h2>
          <p data-text="caption-muted">
            @{profile.username} ∙ Joined {profile.joined}
          </p>
        </div>
        <p>{profile.bio}</p>
      </header>
      <dl className="flex flex-wrap gap-x-5 gap-y-3 tabular-nums">
        {figures.map((figure) => (
          <div key={figure.term} className="flex flex-col gap-0.5">
            <dt data-text="caption-muted">{figure.term}</dt>
            <dd data-text="heading" data-color={figure.color}>
              {figure.value}
            </dd>
          </div>
        ))}
      </dl>
      <div data-part="Badge" data-blank data-surface="flat" data-corner="concentric" className="flex items-center gap-2 self-start py-1.5 pr-2.5 pl-1.5">
        <span className="flex -space-x-1">
          {profile.mutuals.previews.map((name) => (
            <Avatar key={name} color={hueOf(name)} className="size-4" />
          ))}
        </span>
        <span data-text="caption-muted">{profile.mutuals.count} mutuals</span>
      </div>
      <section aria-label="Last 7 days" data-part="Card" data-blank data-surface="flat" data-corner="concentric" className="flex flex-1 flex-col">
        <div data-corner="concentric" className="flex flex-1 items-stretch gap-10 px-5 py-4">
          <div className="flex shrink-0 flex-col justify-end">
            <p data-text="caption-muted">Last 7 days</p>
            <p data-text="title" data-color={weekUp} className="tabular-nums">
              <span className="condensed">{signedUsd(profile.week.pnl)}</span>
            </p>
          </div>
          <Sparkline values={profile.week.trend} stepped color={weekUp} className="min-h-9 min-w-0 flex-1" />
        </div>
        <p data-corner="concentric" data-text="caption" className="flex items-center gap-1.5 border-t px-5 py-2 tabular-nums">
          <span data-text="muted">Best day</span>
          <span data-text="faint">{monthDay(profile.week.bestDay.date)}</span>
          <span data-color="green" className="ml-auto font-medium">
            {signedUsd(profile.week.bestDay.pnl)}
          </span>
        </p>
      </section>
    </Card>
  );
}

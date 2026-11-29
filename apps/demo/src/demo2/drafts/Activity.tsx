import { ArrowDownToLine, Plus, Trophy } from "lucide-react";
import { activity } from "../data";
import { ago, signedUsd } from "../format";
import { Avatar, Badge } from "./parts";

const ICONS = { Bought: Plus, Won: Trophy, Deposit: ArrowDownToLine };

// Proposal: the account's latest activity, a trade, a resolution and a
// transfer, a row each with its signed value and when; an unread one has a dot
// (a mark).
export default function Activity() {
  const unread = activity.filter((item) => item.unread).length;
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-3 p-5">
      <header className="flex items-center justify-between gap-3">
        <h3 data-text="heading">Activity</h3>
        <Badge>{unread} new</Badge>
      </header>
      <ul className="flex flex-col">
        {activity.map((item) => {
          const Icon = ICONS[item.activityLabel];
          return (
            <li key={item.id} className="flex items-center gap-3 py-2.5 not-first:border-t">
              <Avatar>
                <Icon aria-hidden="true" className="size-4" />
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  {item.activityLabel}
                  {item.badge && <Badge>{item.badge}</Badge>}
                </p>
                <p data-text="caption-muted" className="truncate">
                  {item.title}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end">
                <span className="tabular-nums">{signedUsd(item.value)}</span>
                <span data-text="caption-muted">{ago(item.at)}</span>
              </div>
              <span data-part="Indicator" data-blank={item.unread || undefined} aria-label={item.unread ? "Unread" : undefined} className="size-2 shrink-0" />
            </li>
          );
        })}
      </ul>
    </article>
  );
}

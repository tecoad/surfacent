import { Bookmark } from "lucide-react";
import type { Market } from "../data";
import { cents, date, percent, volume } from "../format";
import { Avatar, Button, IconButton } from "./parts";

// The feed's binary market (MarketCardVM): its image and question, the chance
// of Yes beside them, a button per side with its price, and the volume, the
// end date and a bookmark under them. The board fills what a row would leave
// empty with these, one market each.
export default function MarketCard({ market }: { market: Market }) {
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-4 p-5">
      <header className="flex items-start gap-3">
        <Avatar className="size-10">{market.title[0]}</Avatar>
        <h3 data-text="heading" className="line-clamp-2 min-w-0 flex-1">
          {market.title}
        </h3>
        <p className="flex shrink-0 flex-col items-end">
          <span data-text="title" className="tabular-nums">
            {percent(market.price)}
          </span>
          <span data-text="caption-muted">chance</span>
        </p>
      </header>
      <div className="mt-auto grid grid-cols-2 gap-2">
        <Button>
          Yes <span data-text="muted">{cents(market.price)}</span>
        </Button>
        <Button>
          No <span data-text="muted">{cents(1 - market.price)}</span>
        </Button>
      </div>
      <footer className="flex items-center justify-between gap-3">
        <span data-text="caption-muted" className="tabular-nums">
          {volume(market.volume)} Vol. · {date(market.endDate)}
        </span>
        <IconButton label="Save">
          <Bookmark aria-hidden="true" className="size-4" />
        </IconButton>
      </footer>
    </article>
  );
}

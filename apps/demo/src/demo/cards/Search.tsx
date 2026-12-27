import { Bitcoin, ChevronRight, CloudSun, Cpu, Film, Landmark, Search as SearchIcon, TrendingUp, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { search } from "../data";
import { Button, Card, Chips, Growing, Input } from "./parts";

const CHIP_ICONS: Record<string, ReactNode> = {
  Politics: <Landmark aria-hidden="true" className="size-4" />,
  Crypto: <Bitcoin aria-hidden="true" className="size-4" />,
  Sports: <Trophy aria-hidden="true" className="size-4" />,
  Culture: <Film aria-hidden="true" className="size-4" />,
  Tech: <Cpu aria-hidden="true" className="size-4" />,
  Weather: <CloudSun aria-hidden="true" className="size-4" />,
  Econ: <TrendingUp aria-hidden="true" className="size-4" />,
};
const CHIPS = search.chips.map((chip) => ({ label: chip, icon: CHIP_ICONS[chip] }));

// Polymarket's search, under a heading only a screen reader sees: the field
// with its query and a clear button inside it; the browse capsules, sunk
// into the card, in a row that scrolls; the results, each a row that rises
// when pointed at (the market's art on its hue, the title, when it closes
// and its topic, a chevron while pointed at; the live ones with a red dot and
// their clock), three at the card's own height and more where it has room,
// the ended ones last under their label; and See all results.
export default function Search() {
  return (
    <Card className="flex flex-col gap-4 p-4.5">
      <h2 className="sr-only">Search</h2>
      <Input label="Search" defaultValue={search.query} icon={<SearchIcon aria-hidden="true" data-text="muted" className="size-5 shrink-0" />} clearable />
      <Chips items={CHIPS} label="Browse" />
      <Growing label="Results" least={3}>
        {search.results.map((result) => (
          <Result key={result.id} {...result} />
        ))}
        <p data-text="muted" className="shrink-0 pt-3 pb-1 font-medium">
          Ended
        </p>
        {search.ended.map((result) => (
          <Result key={result.id} {...result} />
        ))}
      </Growing>
      <Button variant="ghost" color="accent-tint" className="w-full font-medium">
        See all results
        <ChevronRight aria-hidden="true" className="size-4" />
      </Button>
    </Card>
  );
}

/** A result: the market's art (its picture on a raised tile of its hue), its title, and when it closes (or, live, its clock in red) and its topic. It reaches past the column by its padding, so at rest its art lines up with the field above. */
function Result({ title, when, live }: { title: string; when: string; live?: string }) {
  return (
    <button type="button" data-surface="hover:up active:down" data-corner="0.75" className="group -mx-2.5 flex min-h-15.5 shrink-0 items-center gap-2 px-2.5 text-left">
      <span data-blank data-surface="raised" data-color="orange" data-corner="0.5" className="grid size-10.5 shrink-0 overflow-hidden">
        <img src={search.image} alt="" className="size-full" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        <span data-text="caption-muted" className="flex items-center gap-1.5 tabular-nums">
          {live ? (
            <span data-color="red" className="flex items-center gap-1.5">
              <span aria-hidden="true" className="relative flex size-1.5">
                <span data-corner="pill" className="absolute inset-0 bg-current opacity-75 motion-safe:animate-ping" />
                <span data-corner="pill" className="relative size-1.5 bg-current" />
              </span>
              <span>Live {live}</span>
            </span>
          ) : (
            when
          )}
          <span aria-hidden="true">•</span>
          {search.topic}
        </span>
      </span>
      <ChevronRight aria-hidden="true" data-text="faint" className="size-4 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
    </button>
  );
}

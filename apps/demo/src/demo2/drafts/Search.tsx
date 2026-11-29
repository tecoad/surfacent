import { Search as SearchIcon, X } from "lucide-react";
import { search } from "../data";
import { Avatar, Badge, Chips, Growing, Input } from "./parts";

type Result = (typeof search.results)[number];

// Proposal from search: the field with its query and a clear button (a mark
// inside it), the browse chips in a row that scrolls, and the results, each
// with its image, title and window, and how it resolved: three at the card's
// own height, more where it has room.
export default function Search() {
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-4 p-5">
      <Input label="Search" defaultValue={search.query} icon={<SearchIcon aria-hidden="true" className="size-4 shrink-0" />}>
        <button type="button" aria-label="Clear" data-blank className="grid size-5 shrink-0 place-items-center">
          <X aria-hidden="true" className="size-3.5" />
        </button>
      </Input>
      <Chips items={search.chips} label="Browse" />
      <Growing label="Results" least={search.results.slice(0, 3).map(row)} all={search.results.map(row)} />
    </article>
  );
}

function row(result: Result, index: number) {
  return (
    <div key={result.id} className={`flex shrink-0 items-center gap-3 py-2.5 ${index > 0 ? "border-t" : ""}`}>
      <Avatar>₿</Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate">{result.title}</p>
        <p data-text="caption-muted" className="truncate">
          {result.meta}
        </p>
      </div>
      <Badge>{result.outcome}</Badge>
    </div>
  );
}

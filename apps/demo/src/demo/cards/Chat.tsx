import { ArrowDown, Plus, Send, Smile } from "lucide-react";
import { useState } from "react";
import { chat } from "../data";
import { compactCount, volume } from "../format";
import { Avatar, Button, Card, Growing, IconButton, Input } from "./parts";

type Message = (typeof chat.messages)[number];

/** The hues a face without a photo takes, picked from its name the way Polymarket seeds its gradients from an ID. */
const HUES = ["violet", "teal", "amber", "rose", "cyan", "lime"];
const hueOf = (name: string) => HUES[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % HUES.length];

/** A position's pill by its team's hue, each token whole: tinted, solid from $1,000 (`data-solid`). */
const PILLS: Record<string, string> = {
  amber: "amber-tint data-solid:amber",
  cyan: "cyan-tint data-solid:cyan",
  green: "green-tint data-solid:green",
};

// Polymarket's event chat, as its rail: how many are chatting, in the strong
// face, with Open chat as a tight ghost, over a line; the feed, tight like
// Polymarket's 13px chat (the poster's face in their hue, ringed if they rank,
// their name, the position they hold as a pill in their team's hue rounded on
// its own, the text under them with its mentions in the accent), read upward,
// more where the card has room, with a Latest pill floating over its foot;
// and, under a line, the composer, bare like Polymarket's: share, the field,
// its emoji, and send, which comes in once there's something to send.
export default function Chat() {
  const [draft, setDraft] = useState("");
  return (
    <Card className="flex flex-col">
      <header className="flex h-12 items-center justify-between gap-3 border-b pr-2 pl-4">
        <h2 className="font-medium tabular-nums">{compactCount(chat.chatting)} chatting</h2>
        <div data-density="tight">
          <Button variant="ghost" material="glass" corner="pill" className="font-medium">
            Open chat
          </Button>
        </div>
      </header>
      <div data-density="tight" className="relative flex min-h-0 flex-1 flex-col px-5 py-1">
        {/* Room under the last message for the Latest pill, which floats over the feed's foot. */}
        <Growing label="Messages" from="bottom" least={4} className="pb-12">
          {chat.messages.map(row)}
        </Growing>
        <button type="button" data-blank data-surface="raised hover:up active:down" data-corner="pill" className="absolute bottom-2 left-1/2 flex h-8.75 -translate-x-1/2 items-center gap-1.5 pr-1.5 pl-3">
          <ArrowDown aria-hidden="true" data-text="muted" className="size-3.5" />
          <span data-text="caption" className="font-medium">
            Latest
          </span>
          <span data-surface="raised" data-color="red" data-corner="pill" data-text="caption" className="condensed grid h-5 min-w-6 place-items-center px-1.25 tabular-nums">
            {chat.unseen}
          </span>
        </button>
      </div>
      <div className="flex h-12.25 items-center gap-1 border-t p-2">
        <span data-density="tight">
          <IconButton label="Share" variant="ghost" corner="pill">
            <Plus aria-hidden="true" className="size-5" />
          </IconButton>
        </span>
        <Input label="Message" placeholder={chat.placeholder} variant="bare" onValueChange={setDraft} className="flex-1 px-1" />
        <span data-density="tight">
          <IconButton label="Emoji" variant="ghost" corner="pill">
            <Smile aria-hidden="true" data-text="muted" className="size-5" />
          </IconButton>
        </span>
        <span data-density="tight" className={`transition-[scale,opacity] duration-200 ${draft ? "" : "pointer-events-none scale-50 opacity-0"}`}>
          <button type="button" aria-label="Send" disabled={!draft} data-blank data-surface="raised hover:up active:down" data-color="accent" data-corner="pill" className="grid size-(--density-control) place-items-center">
            <Send aria-hidden="true" className="size-4" />
          </button>
        </span>
      </div>
    </Card>
  );
}

/** A message, Polymarket's: the face beside the name line (the name, the position pill, Recently Traded), the text under the name. In the tight feed, its 24px face and name line are `7.5` steps. */
function row(message: Message) {
  const pill = message.position ? PILLS[message.position.hue] : undefined;
  return (
    <div key={message.id} className="grid shrink-0 grid-cols-[--spacing(7.5)_minmax(0,1fr)] gap-x-2.5 py-1.5">
      <Avatar color={hueOf(message.user)} className={message.ranked ? "size-7.5 outline-2 outline-offset-1" : "size-7.5"}>
        {message.user[0]}
      </Avatar>
      <div className="min-w-0">
        <p className="flex h-7.5 min-w-0 items-center gap-1.5">
          <span className="max-w-[60%] shrink-0 truncate font-medium">{message.user}</span>
          {message.position && (
            <span
              data-part="Badge"
              data-blank
              data-solid={message.position.cost >= 1_000 || undefined}
              data-surface="sunken data-solid:raised"
              data-color={pill}
              data-corner="0.25"
              data-text="caption"
              className="flex h-5.5 shrink-0 items-center gap-0.5 pr-1.25 pl-1 tabular-nums"
            >
              <span className="condensed">{message.position.label}</span>
              {volume(message.position.cost)}
            </span>
          )}
          {message.traded && (
            <span data-text="caption-faint" className="truncate font-medium">
              Recently Traded
            </span>
          )}
        </p>
        <p>
          {message.segments.map((segment, index) =>
            segment.kind === "mention" ? (
              <span key={index} data-part="Mention" data-color="accent" data-corner="0.25" className="bg-current/10 px-0.5 font-medium">
                {segment.text}
              </span>
            ) : (
              <span key={index}>{segment.text}</span>
            ),
          )}
        </p>
      </div>
    </div>
  );
}

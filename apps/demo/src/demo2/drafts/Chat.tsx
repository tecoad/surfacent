import { ArrowDown, Send, Share2, Smile } from "lucide-react";
import { chat } from "../data";
import { Avatar, Badge, Button, Growing, IconButton, Input } from "./parts";

type Message = (typeof chat.messages)[number];

// Proposal from the event's chat: the latest messages, read upward (the poster
// in their rank's ring, their name, the position they hold as a pill, the text
// with its mentions), more of them where the card has room; a pill for the
// ones not seen yet; and the composer: share, the message field with its emoji
// button, send.
export default function Chat() {
  const newest = [...chat.messages].reverse();
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-4 p-5">
      <h3 data-text="heading">Chat</h3>
      <Growing label="Messages" from="bottom" least={newest.slice(0, 3).map(row)} all={newest.map(row)} />
      <Button className="self-center">
        <ArrowDown aria-hidden="true" className="size-4" />
        {chat.unseen} new
      </Button>
      <div className="flex gap-2">
        <IconButton label="Share">
          <Share2 aria-hidden="true" className="size-4" />
        </IconButton>
        <Input label="Message" placeholder={chat.placeholder} className="flex-1">
          <button type="button" aria-label="Emoji" data-blank className="grid size-5 shrink-0 place-items-center">
            <Smile aria-hidden="true" className="size-4" />
          </button>
        </Input>
        <IconButton label="Send">
          <Send aria-hidden="true" className="size-4" />
        </IconButton>
      </div>
    </article>
  );
}

function row(message: Message) {
  return (
    <div key={message.id} className="flex shrink-0 gap-3 py-1.5">
      <Avatar>{message.user[0]}</Avatar>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1.5">
          <span data-text="caption" className="font-medium">
            {message.user}
          </span>
          {message.rank && <Badge>Top {message.rank}</Badge>}
          {message.position && (
            <Badge>
              {message.position.label} {message.position.cost}
            </Badge>
          )}
        </p>
        <p>
          {message.segments.map((segment, index) =>
            segment.kind === "mention" ? (
              <span key={index} data-part="Mention" className="font-medium">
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

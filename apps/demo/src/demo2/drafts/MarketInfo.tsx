import { marketInfo } from "../data";
import { Disclosure, Growing } from "./parts";

// Proposal from the event page: its info as an accordion. The rules are open,
// their first lines at the card's own height and more where it has room, with
// a way to read on; closed, the timeline to payout shows its progress as a
// track of a segment per step, and the FAQ how many questions it holds.
export default function MarketInfo() {
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-3 p-5">
      <h3 data-text="heading">Market info</h3>
      <div data-part="Accordion" className="flex min-h-0 flex-1 flex-col gap-2">
        <Disclosure title="Market rules" open grows>
          <Growing
            label="Rules"
            least={
              <p data-text="muted" className="line-clamp-3">
                {marketInfo.rules[0]}
              </p>
            }
            all={marketInfo.rules.map((rule) => (
              <p key={rule} data-text="muted" className="shrink-0 pb-2">
                {rule}
              </p>
            ))}
          />
          <button type="button" className="self-start underline underline-offset-2">
            Show more
          </button>
        </Disclosure>
        <Disclosure
          title="Timeline & payout"
          summary={
            <span data-part="Progress" aria-label="Timeline" className="flex w-16 gap-1">
              {marketInfo.steps.map((step) => (
                <span key={step.title} data-blank className={`h-1 flex-1 ${step.done ? "" : "opacity-40"}`} />
              ))}
            </span>
          }
        />
        <Disclosure title="FAQ" summary={<span data-text="caption-muted">{marketInfo.faq.length} questions</span>} />
      </div>
    </article>
  );
}

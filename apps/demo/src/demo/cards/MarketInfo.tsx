import { Check } from "lucide-react";
import { Fragment } from "react";
import { marketInfo } from "../data";
import { Card, Disclosure, Disclosures, Growing } from "./parts";

const done = marketInfo.steps.filter((step) => step.done).length;

// Polymarket's event info: its sections split by lines, each a row that
// opens, one at a time, into the card's room, scrolling past it. The rules
// are open, the first at the card's own height and more where it has room.
// Closed, the timeline to payout shows its steps as a track of rings, the
// done ones filled green with a check; open, the same rings down a rail, each
// with its step and what it means. The FAQ shows how many questions it holds,
// then all of them.
export default function MarketInfo() {
  return (
    <Card className="flex flex-col p-1">
      <div data-density="loose" className="flex h-(--density-control) shrink-0 items-center px-(--density-inset)">
        <h2 data-density="tight" data-text="heading">
          Market info
        </h2>
      </div>
      <Disclosures defaultValue={["rules"]} className="flex min-h-0 flex-1 flex-col">
        <Disclosure value="rules" title="Market rules" grows>
          <Growing label="Rules" least={1}>
            {marketInfo.rules.map((rule) => (
              <p key={rule} data-text="muted" className="shrink-0 pb-2">
                {rule}
              </p>
            ))}
          </Growing>
        </Disclosure>
        <Disclosure
          value="timeline"
          title="Timeline & payout"
          grows
          summary={
            <span role="img" aria-label={`${done} of ${marketInfo.steps.length} steps done`} className="flex items-center">
              {marketInfo.steps.map((step, index) => (
                <Fragment key={step.title}>
                  {index > 0 && <span data-done={marketInfo.steps[index - 1]?.done || undefined} data-color="data-done:green" className="h-[1.5px] w-5 bg-current opacity-30 data-done:opacity-100" />}
                  <Ring done={step.done} />
                </Fragment>
              ))}
            </span>
          }
        >
          <Growing label="Timeline" least={1}>
            {marketInfo.steps.map((step, index) => (
              <div key={step.title} className="relative flex shrink-0 gap-4">
                <span className="flex w-4 shrink-0 justify-center pt-2.75">
                  <Ring done={step.done} />
                </span>
                {index < marketInfo.steps.length - 1 && (
                  <span aria-hidden="true" data-done={step.done || undefined} data-color="data-done:green" className="absolute top-7 -bottom-2.25 left-[7.25px] w-[1.5px] bg-current opacity-30 data-done:opacity-100" />
                )}
                <span className="flex min-w-0 flex-col gap-0.5 py-2">
                  <span>{step.title}</span>
                  <span data-text="muted">{step.description}</span>
                </span>
              </div>
            ))}
          </Growing>
        </Disclosure>
        <Disclosure value="faq" title="FAQ" grows summary={<span data-text="caption-muted">{marketInfo.faq.length} questions</span>}>
          <Growing label="Questions" least={1} className="gap-5">
            {marketInfo.faq.map(({ question, answer }) => (
              <div key={question} className="flex shrink-0 flex-col gap-2">
                <h3 className="font-medium">{question}</h3>
                <p data-text="muted">{answer}</p>
              </div>
            ))}
          </Growing>
        </Disclosure>
      </Disclosures>
    </Card>
  );
}

/** A step's ring: outlined while it waits, filled green with a check once done. */
function Ring({ done: complete }: { done: boolean }) {
  return complete ? (
    <span data-blank data-surface="raised" data-color="green" data-corner="pill" className="grid size-3.5 shrink-0 place-items-center">
      <Check aria-hidden="true" strokeWidth={3.5} className="size-2.5" />
    </span>
  ) : (
    <span data-blank data-surface="flat" data-corner="pill" className="size-3.5 shrink-0" />
  );
}

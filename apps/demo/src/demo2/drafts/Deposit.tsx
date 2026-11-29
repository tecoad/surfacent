import { deposit } from "../data";
import { usd } from "../format";
import { Button, Growing, Segmented } from "./parts";

type Method = (typeof deposit.methods)[number];

// Proposal: a deposit. The amount as a figure you type into, the presets as a
// toggle group, the methods as a radio group (two at the card's own height,
// more where it has room) and the submit.
export default function Deposit() {
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-4 p-5">
      <header>
        <h3 data-text="heading">Deposit</h3>
        <p data-text="caption-muted">{deposit.limit}</p>
      </header>
      <label data-part="NumberField" className="flex flex-col items-center py-2">
        <span className="sr-only">Amount</span>
        <input defaultValue={usd(deposit.amount).replace(".00", "")} inputMode="decimal" data-text="display" className="w-full min-w-0 bg-transparent text-center tabular-nums outline-none" />
      </label>
      <Segmented items={deposit.presets.map((preset) => `$${preset}`)} pressed={deposit.presets.indexOf(deposit.amount)} label="Amount" className="w-full" />
      <div role="radiogroup" aria-label="Method" data-part="RadioGroup" className="flex min-h-0 flex-1 flex-col">
        <Growing label="Methods" least={deposit.methods.slice(0, 2).map(option)} all={deposit.methods.map(option)} />
      </div>
      <Button className="w-full">Continue</Button>
    </article>
  );
}

function option(method: Method, index: number) {
  return (
    <label key={method.id} data-part="Radio" data-blank className="mb-2 flex shrink-0 items-center gap-3 p-3">
      <input type="radio" name="method" defaultChecked={index === 0} className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block">{method.label}</span>
        <span data-text="caption-muted" className="block">
          {method.detail}
        </span>
      </span>
    </label>
  );
}

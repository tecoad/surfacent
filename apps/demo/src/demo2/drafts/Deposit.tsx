import { deposit } from "../data";
import { usd } from "../format";
import { Button, SelectTrigger, Segmented } from "./parts";

// Proposal: a deposit. The amount as a figure you type into, the presets as a
// toggle group, the method in a select (the deposit flow's methods are its
// list) and the submit.
export default function Deposit() {
  const [method] = deposit.methods;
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
      <div className="flex items-center justify-between gap-3">
        <span data-text="muted">Pay with</span>
        <SelectTrigger>{method.label}</SelectTrigger>
      </div>
      <Button className="mt-auto w-full">Continue</Button>
    </article>
  );
}

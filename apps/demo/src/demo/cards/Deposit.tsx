import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/react/number-input";
import { Banknote, Coins, CreditCard, Info, Landmark } from "lucide-react";
import { useState, type ReactNode } from "react";
import { deposit } from "../data";
import { AppleMark } from "./marks";
import { Button, Card, PrimaryButton, RadioMenu } from "./parts";

const ICONS: Record<string, ReactNode> = {
  "apple-pay": <AppleMark />,
  card: <CreditCard aria-hidden="true" />,
  bank: <Landmark aria-hidden="true" />,
  wire: <Banknote aria-hidden="true" />,
  usdc: <Coins aria-hidden="true" />,
};

/** A method's icon, in the middle of a control's room. */
function Tile({ id }: { id: string }) {
  return (
    <span data-blank data-corner="pill" className="grid size-10 shrink-0 place-items-center [&>svg]:size-5">
      {ICONS[id]}
    </span>
  );
}

const METHODS = deposit.methods.map((method) => ({
  value: method.id,
  label: method.label,
  detail: method.detail,
  icon: <Tile id={method.id} />,
}));

// Polymarket's deposit: the amount as a figure you type into, in its
// condensed face at twice the display size (Polymarket's 80px) with a
// smaller dollar sign, the limit under it; presets that add to it; the
// method it goes through, its icon, name and detail, with Change opening a
// menu of the others; then Continue, loose like Polymarket's 48px button and
// rounded on its own, and the terms it agrees to.
export default function Deposit() {
  const [amount, setAmount] = useState<number | null>(deposit.amount);
  const [method, setMethod] = useState(deposit.method);
  const chosen = METHODS.find((item) => item.value === method) ?? METHODS[0];
  return (
    <Card material="glass" corner="1.5" className="flex flex-col gap-4 p-5">
      <h2 data-text="heading">Deposit</h2>
      <div className="flex flex-1 flex-col items-center justify-center gap-1 py-2">
        <NumberInput value={amount} onValueChange={setAmount} min={0} format={{ maximumFractionDigits: 2 }} data-part="NumberField">
          <NumberInputGroup data-text="display" className="flex items-baseline justify-center">
            <span className="condensed text-[1.55em] leading-none">$</span>
            <NumberInputControl aria-label="Amount" placeholder="0" className="condensed field-sizing-content min-w-[1ch] bg-transparent text-center text-[2em] leading-none tabular-nums outline-none" />
          </NumberInputGroup>
        </NumberInput>
        <p data-text="caption-faint" className="flex items-center gap-1 tabular-nums">
          {deposit.limit}
          <Info aria-hidden="true" className="size-3.5" />
        </p>
      </div>
      <div className="flex gap-2">
        {deposit.presets.map((preset) => (
          <Button key={preset} variant="raised" material="glass" corner="0.75" onClick={() => setAmount((current) => (current ?? 0) + preset)} className="min-w-0 flex-1">
            +${preset}
          </Button>
        ))}
      </div>
      {chosen && (
        <div className="flex items-center gap-3">
          {chosen.icon}
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{chosen.label}</p>
            {chosen.detail && (
              <p data-text="caption-muted" className="truncate">
                {chosen.detail}
              </p>
            )}
          </div>
          <RadioMenu label="Change method" items={METHODS} value={method} onValueChange={setMethod}>
            Change
          </RadioMenu>
        </div>
      )}
      <div data-density="loose">
        <PrimaryButton material="glass" corner="1" className="w-full">
          Continue
        </PrimaryButton>
      </div>
      <p data-text="caption-muted" className="text-center text-balance">
        By continuing you agree to the{" "}
        <a href="#" data-text="caption" className="font-medium underline underline-offset-2">
          transaction terms
        </a>
      </p>
    </Card>
  );
}

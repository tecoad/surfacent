// The drawer's dimmer, in its footer: 0 is the darkest ground, 100 the lightest.

import { SunDim } from "lucide-react";
import { AdjustSlider } from "surfacent-ui";
import { useDimmer } from "./dimmer";

export function DimmerControl() {
  const [value, setValue] = useDimmer();
  return (
    <div title="Dimmer: 0 is the darkest ground, 100 the lightest" className="flex w-full items-center gap-2">
      <SunDim aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="size-4 shrink-0 text-white/55" />
      <div className="min-w-0 flex-1">
        <AdjustSlider ariaLabel="Dimmer" value={value} min={0} max={100} step={1} stops={5} onValueChange={setValue} />
      </div>
    </div>
  );
}

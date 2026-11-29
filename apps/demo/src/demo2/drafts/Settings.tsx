import { ChevronRight } from "lucide-react";
import { settings } from "../data";
import { Rule, SelectTrigger, Segmented, Switch } from "./parts";

// Proposal from the settings page: the preferences (the theme as a segmented
// control, the odds format as a select previewing it) and privacy and safety
// (a switch per purpose, the essential one locked on), then a link on to
// responsible trading.
export default function Settings() {
  return (
    <article data-part="Card" data-blank className="flex flex-col gap-3 p-5">
      <h3 data-text="heading">Preferences</h3>
      <div className="flex flex-col gap-2">
        <span data-text="muted">Theme</span>
        <Segmented items={settings.themes} label="Theme" className="w-full" />
      </div>
      <div className="flex items-center justify-between gap-3">
        <span data-text="muted">Odds format</span>
        <SelectTrigger>
          {settings.oddsFormat.label} <span data-text="muted">{settings.oddsFormat.preview}</span>
        </SelectTrigger>
      </div>
      <Rule />
      <h3 data-text="heading">Privacy & safety</h3>
      <div className="flex flex-col">
        {settings.purposes.map((purpose) => (
          <Switch key={purpose.name} label={purpose.name} checked={purpose.checked} disabled={purpose.alwaysActive} />
        ))}
      </div>
      <Rule />
      <button type="button" data-part="Button" data-blank className="flex h-(--density-control) items-center justify-between gap-3 px-(--density-inset)">
        Responsible trading
        <ChevronRight aria-hidden="true" className="size-4" />
      </button>
    </article>
  );
}

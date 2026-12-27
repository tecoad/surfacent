import { ArrowUpRight, BadgeCent, ChartPie, ChevronRight, DecimalsArrowRight, Hourglass, LifeBuoy, Mail, Megaphone, Monitor, Moon, MoonStar, Percent, ShieldCheck, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { settings } from "../data";
import { Segmented, Select, Switch } from "./parts";

/** A row's icon: Polymarket's 20px, muted. */
const icon = (glyph: ReactNode) => (
  <span data-text="muted" className="grid shrink-0 place-items-center [&>svg]:size-5">
    {glyph}
  </span>
);

const THEME_ICONS: Record<string, ReactNode> = {
  System: <Monitor aria-hidden="true" className="size-4" />,
  Light: <Sun aria-hidden="true" className="size-4" />,
  Dark: <Moon aria-hidden="true" className="size-4" />,
};
const THEMES = settings.themes.map((theme) => ({
  value: theme,
  label: theme,
  icon: THEME_ICONS[theme],
}));

const ODDS_ICONS: Record<string, ReactNode> = {
  percent: <Percent aria-hidden="true" className="size-4 shrink-0" />,
  price: <BadgeCent aria-hidden="true" className="size-4 shrink-0" />,
  decimal: <DecimalsArrowRight aria-hidden="true" className="size-4 shrink-0" />,
};
const ODDS = settings.oddsFormats.map((format) => ({ ...format, icon: ODDS_ICONS[format.value] }));

const PURPOSE_ICONS: Record<string, ReactNode> = {
  "Data Analytics": <ChartPie aria-hidden="true" />,
  "Targeted Advertising": <Megaphone aria-hidden="true" />,
  "Essential Services": <ShieldCheck aria-hidden="true" />,
};

// Polymarket's settings, straight on the board: each section a heading over a
// raised group of rows, each row an icon, its name and its control. Preferences: the
// theme as a segmented control of icons, the odds format as a select as wide,
// that previews each in its menu, where their icons are (the row has its own).
// Privacy & safety: a switch per purpose of your privacy
// choices (the essential one locked on), and the way on to responsible
// trading. Support, at the card's foot: the help center and contact, which
// open outside. Each link is a row that rises when pointed at.
export default function Settings() {
  return (
    <article data-part="Card" data-blank data-corner="1" className="flex flex-col gap-4">
      <h2 data-text="heading">Settings</h2>
      <Section title="Preferences">
        <Row icon={<MoonStar aria-hidden="true" />} label="Theme">
          <Segmented items={THEMES} label="Theme" defaultValue={settings.themes[0]} />
        </Row>
        <Row icon={<Percent aria-hidden="true" />} label="Odds format">
          <Select items={ODDS} label="Odds format" className="w-28 [&>svg:first-child]:hidden" />
        </Row>
      </Section>
      <Section title="Privacy & safety">
        {settings.purposes.map((purpose) => (
          <Switch key={purpose.name} icon={icon(PURPOSE_ICONS[purpose.name])} label={purpose.name} defaultChecked={purpose.checked} disabled={purpose.alwaysActive} className="px-3 py-2.5" />
        ))}
        <LinkRow icon={<Hourglass aria-hidden="true" />} label="Responsible trading" />
      </Section>
      <Section title="Support" className="mt-auto">
        <LinkRow icon={<LifeBuoy aria-hidden="true" />} label="Help center" external />
        <LinkRow icon={<Mail aria-hidden="true" />} label="Contact support" external />
      </Section>
    </article>
  );
}

/** A section: its heading over its group, raised. `className` places it. */
function Section({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`flex flex-col gap-2 ${className}`}>
      <h3 className="font-medium">{title}</h3>
      <div data-part="List" data-blank data-surface="raised" data-corner="concentric" className="flex flex-col">
        {children}
      </div>
    </section>
  );
}

/** A link in a group: a row as tall as one with a control, rising when pointed at, ending in a chevron, or an arrow out where it opens outside. */
function LinkRow({ icon: glyph, label, external = false }: { icon: ReactNode; label: string; external?: boolean }) {
  return (
    <button type="button" data-surface="hover:up active:down" data-corner="concentric" className="box-content flex min-h-(--density-control) items-center gap-3 px-3 py-2.5 text-left">
      {icon(glyph)}
      <span className="min-w-0 flex-1">{label}</span>
      {external ? <ArrowUpRight aria-hidden="true" data-text="faint" className="size-4 shrink-0" /> : <ChevronRight aria-hidden="true" data-text="faint" className="size-4 shrink-0" />}
    </button>
  );
}

/** A row of a group: its icon, its name and its control at its end. It pads around the control, so it's concentric too. */
function Row({ icon: glyph, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div data-corner="concentric" className="flex items-center gap-3 px-3 py-2.5">
      {icon(glyph)}
      <span className="min-w-0 flex-1 whitespace-nowrap">{label}</span>
      {children}
    </div>
  );
}

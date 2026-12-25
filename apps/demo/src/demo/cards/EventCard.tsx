import { Fragment } from "react";
import { chat, event } from "../data";
import { clock, multiplier, percent, volume } from "../format";
import { Avatar, Card, Meter, Price, Prices } from "./parts";

/** Each date's hue, by its place, as Polymarket picks them (brand, purple, teal): its odds bar's, its legend dot's, its line's and end dot's in the chart, and its price's once chosen. */
const COLORS = ["accent", "purple", "teal"];

/** The hues a face without a photo takes, as in the chat. */
const HUES = ["violet", "teal", "amber", "rose", "cyan", "lime"];
const hueOf = (name: string) => HUES[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % HUES.length];

// Print 6, Polymarket's featured event, two columns wide, as its hero: 24px
// in, the breadcrumb over the title (a figure's size, 24px); on the left a
// 40px row per date, 4px apart (its odds bar under its name, the payout and
// its price to buy, one chosen at most) and the event's chat, tight like
// Polymarket's 13px chat; on the right a legend of the dates with their
// prices over their history: a line each in its date's hue ending in a dot,
// over a dotted grid with its scale on the right and the hours under it.
// Narrow (a column on a phone), the chart goes under the dates.
export default function EventCard() {
  return (
    <Card className="@container flex flex-col gap-5 p-6">
      <header className="flex min-w-0 flex-col gap-1">
        <p data-text="muted" className="flex items-center gap-1.5">
          {event.breadcrumb.map((crumb, index) => (
            <Fragment key={crumb}>
              {index > 0 && <span aria-hidden="true" data-corner="pill" className="size-0.75 bg-current opacity-60" />}
              {crumb}
            </Fragment>
          ))}
        </p>
        <h2 data-text="figure" className="line-clamp-2 text-balance">
          {event.title}
        </h2>
      </header>
      <div className="grid flex-1 gap-6 @xl:grid-cols-2 @xl:gap-10">
        <div className="flex min-w-0 flex-col gap-5">
          <Prices label="Prices" className="min-w-0">
            <ul className="flex flex-col gap-1">
              {event.legs.map((leg, index) => (
                <li key={leg.id} className="flex min-h-10 items-center gap-3">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate">{leg.label}</span>
                    <Meter value={leg.price} label={`${leg.label} chance`} color={COLORS[index]} />
                  </div>
                  <span data-text="muted" className="tabular-nums">
                    {multiplier(leg.price)}
                  </span>
                  <Price value={leg.id} label={`${leg.label}, ${percent(leg.price)}`} hue={COLORS[index] ?? "accent"} className="w-15">
                    {percent(leg.price)}
                  </Price>
                </li>
              ))}
            </ul>
          </Prices>
          <ul aria-label="Chat" data-density="tight" className="hidden flex-col gap-3 @xl:flex">
            {chat.messages.slice(-3).map((message) => (
              <li key={message.id} className="grid grid-cols-[--spacing(7.5)_minmax(0,1fr)] gap-x-2.5">
                <Avatar color={hueOf(message.user)} className="size-7.5">
                  {message.user[0]}
                </Avatar>
                <div className="min-w-0">
                  <p className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-medium">{message.user}</span>
                    {message.position && (
                      <span data-text="caption-muted" className="shrink-0 tabular-nums">
                        <span className="condensed">{message.position.label}</span> {volume(message.position.cost)}
                      </span>
                    )}
                  </p>
                  <p className="truncate">{message.segments.map((segment) => segment.text).join("")}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <Chart />
      </div>
    </Card>
  );
}

const WIDTH = 400;
const HEIGHT = 200;
/** The axis tops out at 40%, as in the print, with a line every 10%. */
const TOP = 0.4;
const TICKS = [0, 0.1, 0.2, 0.3, 0.4];

/** The legs' history: a legend of the dates and their prices, then a line each in its date's hue, in the SVG's units stretched to the box, over a dotted grid; its last value a dot; the scale on the right and two hours under it. */
function Chart() {
  const points = event.legs[0].history;
  const start = points[0].time;
  const span = points[points.length - 1].time - start;
  const x = (time: number) => ((time - start) / span) * WIDTH;
  const y = (value: number) => HEIGHT - (value / TOP) * HEIGHT;
  // Two hours a half-day apart, the first on the hour 5 hours in, as Polymarket's 8:00pm and 8:00am.
  const hours = [start + 5 * 3600, start + 17 * 3600];
  return (
    <figure data-part="Chart" className="flex min-h-48 min-w-0 flex-col gap-3">
      <figcaption data-text="caption-muted" className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
        {event.legs.map((leg, index) => (
          <span key={leg.id} className="flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden="true" data-color={COLORS[index]} data-corner="pill" className="size-1.5 bg-current" />
            {leg.label}
            <span data-text="body" className="font-medium">
              {percent(leg.price)}
            </span>
          </span>
        ))}
      </figcaption>
      <div className="flex min-h-0 flex-1 gap-2">
        <div className="relative min-w-0 flex-1">
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
            {TICKS.map((tick) => (
              <line key={tick} x1={0} x2={WIDTH} y1={y(tick)} y2={y(tick)} data-text="faint" stroke="currentColor" strokeDasharray="1 3" vectorEffect="non-scaling-stroke" />
            ))}
            {event.legs.map((leg, index) => (
              <polyline key={leg.id} points={leg.history.map((point) => `${x(point.time)},${y(point.value)}`).join(" ")} data-color={COLORS[index]} fill="none" stroke="currentColor" strokeWidth={1.75} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          {event.legs.map((leg, index) => (
            <span
              key={leg.id}
              aria-hidden="true"
              data-color={COLORS[index]}
              className="absolute left-full grid size-3 -translate-1/2 place-items-center"
              style={{
                top: `${(y(leg.history[leg.history.length - 1]?.value ?? 0) / HEIGHT) * 100}%`,
              }}
            >
              <span data-corner="pill" className="absolute inset-0 bg-current opacity-40 motion-safe:animate-ping" />
              <span data-corner="pill" className="relative size-1.5 bg-current" />
            </span>
          ))}
          <div data-text="caption-muted" aria-hidden="true" className="absolute inset-x-0 top-full mt-1.5 tabular-nums">
            {hours.map((hour) => (
              <span key={hour} className="absolute -translate-x-1/2" style={{ left: `${(x(hour) / WIDTH) * 100}%` }}>
                {clock(hour)}
              </span>
            ))}
          </div>
        </div>
        <div data-text="caption-muted" aria-hidden="true" className="relative w-8 shrink-0 tabular-nums">
          {TICKS.map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: `${(y(tick) / HEIGHT) * 100}%` }}>
              {Math.round(tick * 100)}%
            </span>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="h-4" />
    </figure>
  );
}

import { event } from "../data";
import { multiplier, percent } from "../format";
import { Button, Meter } from "./parts";

// Print 6: an event with several dates, two columns wide. Breadcrumbs, the
// title, a row per date (its odds bar, the payout and its price button) and
// their history as a chart beside them, one line each, unpainted: the lines get
// their colors with the toolbar. The chart takes the room the card is given;
// narrow (a column on a phone), it goes under the dates.
export default function EventCard() {
  return (
    <article data-part="Card" data-blank className="@container flex flex-col gap-5 p-5">
      <header className="min-w-0">
        <p data-text="caption-muted">{event.contextLabel}</p>
        <h3 data-text="title" className="text-balance">
          {event.title}
        </h3>
      </header>
      <div className="grid flex-1 gap-6 @xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ul className="flex min-w-0 flex-col gap-3">
          {event.legs.map((leg) => (
            <li key={leg.id} className="flex items-center gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="truncate">{leg.label}</span>
                <Meter value={leg.price} label={`${leg.label} chance`} className="w-full max-w-48" />
              </div>
              <span data-text="muted" className="tabular-nums">
                {multiplier(leg.price)}
              </span>
              <Button className="w-18">{percent(leg.price)}</Button>
            </li>
          ))}
        </ul>
        <Chart />
      </div>
    </article>
  );
}

const WIDTH = 400;
const HEIGHT = 200;
/** The axis tops out at 40%, as in the print. */
const TOP = 0.4;

/** The legs' history: a line each, in the SVG's units, stretched to the box. */
function Chart() {
  const points = event.legs[0].history;
  const start = points[0].time;
  const span = points[points.length - 1].time - start;
  const x = (time: number) => ((time - start) / span) * WIDTH;
  const y = (value: number) => HEIGHT - (value / TOP) * HEIGHT;
  return (
    <figure data-part="Chart" className="relative min-h-36 min-w-0">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
        {event.legs.map((leg, index) => (
          <polyline
            key={leg.id}
            points={leg.history.map((point) => `${x(point.time)},${y(point.value)}`).join(" ")}
            fill="none"
            stroke="currentColor"
            strokeOpacity={[1, 0.7, 0.45][index]}
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    </figure>
  );
}

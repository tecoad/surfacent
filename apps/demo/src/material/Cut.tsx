import { useId } from "react";
import { raysOver, trace, type Placed, type Ray, type Section, type Slab } from "./section";

/** The drawing's scale up, in pixels: a level, and how thick a surface is. Across, it's the page's own. */
const LEVEL = 18;
const THICK = 7;
/** Room above the highest surface, where the light comes down, and under the page's line, which fades. */
const SKY = 22;
const GROUND = 30;
/** The room a recess leaves around the surface in it. */
const GAP = 3;

/** The levels a drawing has room for: the highest and the lowest at rest, and what a move adds. */
export type Levels = readonly [highest: number, lowest: number];
const MOVE = 0.6;

const pageAt = ([highest]: Levels) => SKY + (highest + MOVE) * LEVEL + THICK;

/** How tall a drawing of these levels is, and where each level is in it. */
export const heightOf = (levels: Levels) => pageAt(levels) + (levels[1] < 0 ? (MOVE - levels[1]) * LEVEL : 0) + GROUND;
export const levelAt = (levels: Levels, level: number) => pageAt(levels) - level * LEVEL;

const round = (value: number) => Math.round(value * 100) / 100;
const points = (list: readonly (readonly [number, number])[]) => list.map(([x, y]) => `${round(x)} ${round(y)}`).join("L");

/** A ray as a line, and as the haze around it, which widens as its light softens. */
const line = (ray: Ray) => `M${points(ray.map(({ x, y }) => [x, y]))}`;
const haze = (ray: Ray) => `M${points([...ray.map(({ x, y, spread }) => [x - spread, y] as const), ...ray.toReversed().map(({ x, y, spread }) => [x + spread, y] as const)])}Z`;

/** The page from the side: a line that dips where a surface is sunk into it. */
function groundLine(width: number, page: number, recesses: readonly Placed[]) {
  let path = `M0 ${page}`;
  for (const { from, to, top } of recesses) {
    const floor = round(top + THICK);
    const turn = round(Math.min(4, (floor - page) / 2));
    const [left, right] = [round(from - GAP), round(to + GAP)];
    path += `H${left - turn}q${turn} 0 ${turn} ${turn}V${floor - turn}q0 ${turn} ${turn} ${turn}H${right - turn}q${turn} 0 ${turn} ${-turn}V${page + turn}q0 ${-turn} ${turn} ${-turn}`;
  }
  return `${path}H${width}`;
}

/** A piece from the side, its recesses cut into its top. */
function outline({ from, to, top }: Placed, recesses: readonly Slab[]) {
  const [left, right, upper, lower] = [from + 0.5, to - 0.5, top + 0.5, top + THICK - 0.5].map(round) as [number, number, number, number];
  const turn = (lower - upper) / 2;
  const cuts = recesses.map((recess) => {
    const deep = round(Math.min(1, -recess.rise) * (THICK - 3));
    return `H${round(recess.from)}v${deep}H${round(recess.to)}v${-deep}`;
  });
  return `M${left + turn} ${upper}${cuts.join("")}H${right - turn}a${turn} ${turn} 0 0 1 0 ${2 * turn}H${left + turn}a${turn} ${turn} 0 0 1 0 ${-2 * turn}Z`;
}

/**
 * A stage's surfaces from the side: the page's line, hatched under, with each
 * surface at its level and its shadow as denser hatching; and the light that
 * comes down through them, in the accent. A ray says what's seen at the point
 * it comes down to: where it lands is what shows there, and how far its haze
 * spreads, how soft that looks.
 */
export default function Cut({ section: { width, slabs }, levels }: { section: Section; levels: Levels }) {
  const id = useId();
  const page = pageAt(levels);
  const height = heightOf(levels);
  const placed = slabs.map((slab): Placed => ({ ...slab, top: page - slab.level * LEVEL - THICK }));
  const pieces = placed.filter(({ part }) => !part).toSorted((a, b) => a.top - b.top);
  const parts = placed.filter(({ part }) => part);
  const recesses = pieces.filter(({ level }) => level < -0.02).toSorted((a, b) => a.from - b.from);
  // Only what sits on the page casts its shadow there.
  const shadows = pieces.filter(({ level, rise, shadow }) => shadow > 0 && Math.abs(level - rise) < 0.02);
  const rays = raysOver(width, pieces).map(({ x, added }) => {
    const recess = recesses.find(({ from, to }) => x >= from - GAP && x <= to + GAP);
    const floor = recess ? recess.top + THICK : page;
    const traced = trace(x, pieces, floor);
    const end = traced.ray.at(-1);
    // Sent out of its recess, a ray lands on the page around it.
    if (recess && end && (end.x < recess.from - GAP || end.x > recess.to + GAP)) end.y = page;
    return { x, added, floor, ...traced };
  });
  const straight = rays.filter(({ added }) => !added).map(({ x, entry, floor }) => `M${round(x)} 0V${round(entry ?? floor)}`).join("");
  // The rays with the same way in are drawn at once.
  const beams = new Map<string, { entry: number; floor: number; through: number; rays: Ray[] }>();
  for (const { entry, floor, through, ray } of rays) {
    if (entry === null || through <= 0) continue;
    const key = [entry, floor, through].map(round).join("-");
    const beam = beams.get(key) ?? { entry, floor, through, rays: [] };
    beam.rays.push(ray);
    beams.set(key, beam);
  }
  const surface = groundLine(width, page, recesses);

  return (
    <svg aria-hidden="true" width={width} height={height} viewBox={`0 0 ${width || 1} ${height}`} fill="none" className="block max-w-none">
      <defs>
        <pattern id={`${id}hatch`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V4" stroke="currentColor" />
        </pattern>
        <linearGradient id={`${id}deep`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={page} y2={height}>
          <stop stopColor="white" stopOpacity="0.2" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}shadow`}>
          <stop stopColor="white" />
          <stop offset="0.6" stopColor="white" stopOpacity="0.6" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id={`${id}ground`} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
          <rect width={width} height={height} fill={`url(#${id}deep)`} />
          {shadows.map(({ from, to, level, shadow, aside, through }, index) => (
            <ellipse key={index} cx={(from + to) / 2 + aside / 2} cy={page} rx={(to - from) / 2 + shadow / 4} ry={10 + 4 * level} fill={`url(#${id}shadow)`} fillOpacity={1 - through} />
          ))}
        </mask>
        <linearGradient id={`${id}fall`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2={page}>
          <stop stopColor="currentColor" stopOpacity="0" />
          <stop offset="0.6" stopColor="currentColor" stopOpacity="0.28" />
        </linearGradient>
      </defs>

      {/* The levels, as faint as a map's lines. */}
      {Array.from({ length: levels[0] - levels[1] + 1 }, (_, index) => levels[0] - index).map(
        (level) => level !== 0 && <path key={level} d={`M0 ${levelAt(levels, level) + 0.5}H${width}`} stroke="currentColor" strokeOpacity="0.2" strokeDasharray="1 5" />,
      )}

      {/* The page. */}
      <path d={`${surface}V${height}H0Z`} fill={`url(#${id}hatch)`} mask={`url(#${id}ground)`} />
      <path d={surface} transform="translate(0 .5)" stroke="currentColor" strokeOpacity="0.45" />

      {/* The light, in ink on its way in and in the accent once it's through. */}
      <path d={straight} stroke={`url(#${id}fall)`} strokeWidth="0.75" />
      <g data-color="accent">
        {[...beams].map(([key, { entry, floor, through, rays: sent }]) => {
          const spread = Math.max(...sent.map((ray) => ray.at(-1)!.spread));
          const beam = `${id}${key}`;
          return (
            <g key={key}>
              <linearGradient id={beam} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={entry} y2={floor}>
                <stop stopColor="currentColor" />
                {/* What's soft has no line left where it lands, only its haze. */}
                <stop offset="1" stopColor="currentColor" stopOpacity={1 / (1 + spread / 2)} />
              </linearGradient>
              <path d={sent.map(haze).join("")} fill="currentColor" fillOpacity={0.15 + 0.3 * through} />
              <path d={sent.map(line).join("")} stroke={`url(#${beam})`} strokeWidth="0.9" strokeOpacity={0.5 + 0.5 * through} />
            </g>
          );
        })}
      </g>

      {/* The surfaces, over the light that goes through them. */}
      {pieces.toReversed().map((piece, index) => {
        const inside = parts.filter(({ from, to }) => from >= piece.from && to <= piece.to);
        return (
          <g key={index} data-color={piece.color}>
            <path d={outline(piece, inside.filter(({ rise }) => rise < -0.02))} fill="currentColor" fillOpacity={piece.through > 0 ? 0.3 * (1 - piece.through) : 0.8} stroke="currentColor" strokeOpacity="0.7" />
            {inside.map(({ from, to, rise }, at) => rise >= -0.02 && <path key={at} d={`M${round(from)} ${piece.top - 0.5}H${round(to)}`} stroke="currentColor" strokeWidth="2" strokeOpacity="0.7" />)}
          </g>
        );
      })}
    </svg>
  );
}

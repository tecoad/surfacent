import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { cx } from "../../lib/cx"
import type { MaterialPaint } from "../controls/MaterialTiles"

/** The drawing's box, in its own units: it scales to the pad's width. */
const W = 248
const H = 176
/** Where the element's slab stands on what it sits on at the least, the pad's whole area. */
const FLOOR = { x: 92, y: 146 }
/** The element, a 2:1 isometric slab: half its width and height, its thickness. */
const SLAB = { a: 30, b: 15, e: 6 }
/** How far the slab travels from the least to the most. */
const TRAVEL = 100
/** Where the ruler stands, and its labels. */
const RULER = 200
const LABEL = RULER + 13
/** A label by the ruler gives way to the value's within this much. */
const CLEAR = 9

const clamp = (number: number, low: number, high: number) => Math.min(high, Math.max(low, number))
const point = (x: number, y: number) => `${x.toFixed(1)},${y.toFixed(1)}`
/** The top of an isometric slab centered at x, y. */
const face = (x: number, y: number, a: number, b: number) => [point(x, y - b), point(x + a, y), point(x, y + b), point(x - a, y)].join(" ")
/** Its two sides, toward the viewer, `e` deep. */
const sideLeft = (x: number, y: number, a: number, b: number, e: number) =>
  [point(x - a, y), point(x, y + b), point(x, y + b + e), point(x - a, y + e)].join(" ")
const sideRight = (x: number, y: number, a: number, b: number, e: number) =>
  [point(x, y + b), point(x + a, y), point(x + a, y + e), point(x, y + b + e)].join(" ")
const shade = (color: string, black: number) => `color-mix(in oklab, ${color}, black ${black}%)`
/** Black on a light plane, white on a dark one, at `alpha`: the ruler's ink and the outlines'. */
const inkOn = (plane: string, alpha: number) => `oklch(from ${plane} clamp(0, (0.6 - l) * 1000, 1) 0 0 / ${alpha})`
const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0")

/**
 * How far an element moves from where it rests, as the element itself: its
 * slab stands over what it sits on, which fills the pad, and dragging it (or
 * anywhere on the pad) up or down moves it, a step at a time, along the ruler
 * beside it. The dashed outline is where it rests (0). The pad and the slab
 * are painted the way the page paints them at each value, the slab's shadow
 * showing on the pad while it casts one. Keys: ↑ and ↓ step, Home and End go
 * to the ends. No value (Same: it moves as something else says) is apart from
 * 0 (it stays where it rests, whatever else would move it): the button in the
 * corner clears it, and the slab shows faded at rest until it's moved.
 */
export function LiftPad({
  label,
  value,
  plane,
  paintAt,
  min = -100,
  max = 100,
  step = 10,
  restLabel = "At rest",
  noneLabel = "Same",
  display = signed,
  describe = display,
  onValueChange,
  onValueBrowse,
}: {
  label: string
  /** How far it moves: + toward the viewer, − away, 0 where it rests; null for none. */
  value: number | null
  /** What it sits on, as a CSS color: the pad's fill. */
  plane: string
  /** How it paints at a value, read from the page. */
  paintAt: (value: number) => MaterialPaint
  min?: number
  max?: number
  step?: number
  /** The ruler's label at 0. */
  restLabel?: string
  /** The button that clears it: no value. */
  noneLabel?: string
  /** A value as the ruler shows it. */
  display?: (value: number) => string
  /** A value as assistive tech reads it out. */
  describe?: (value: number) => string
  /** A value picked: let go after a drag, or a key; null with the button in the corner. */
  onValueChange: (value: number | null) => void
  /** While it's dragged, the value it's at, on each step; null once it's let go. */
  onValueBrowse?: (value: number | null) => void
}) {
  const blur = useId()
  const [drag, setDrag] = useState<number | null>(null)
  const grab = useRef({ y: 0, value: 0, scale: 1, moved: false })
  const resting = value ?? 0
  const shown = drag ?? resting
  const none = value === null && drag === null
  const travel = (number: number) => ((clamp(number, min, max) - min) / (max - min)) * TRAVEL
  /** The top of the slab, standing `number` off the plane. */
  const topAt = (number: number) => FLOOR.y - SLAB.e - travel(number)
  const fit = (number: number) => clamp(Math.round(number / step) * step, min, max)

  const paint = paintAt(shown)
  const base = topAt(min)
  const lift = travel(shown)
  const reach = (lift / TRAVEL) * 14

  const end = (keep: boolean) => {
    if (drag === null) return
    setDrag(null)
    onValueBrowse?.(null)
    // A press that didn't move it picks nothing, so pressing the pad with no value doesn't set 0.
    if (keep && grab.current.moved && drag !== value) onValueChange(drag)
  }

  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = {
      ArrowUp: step,
      ArrowRight: step,
      ArrowDown: -step,
      ArrowLeft: -step,
      PageUp: step * 5,
      PageDown: -step * 5,
    }
    let next: number | null = null
    if (event.key in moves) next = fit(resting + moves[event.key]!)
    else if (event.key === "Home") next = min
    else if (event.key === "End") next = max
    else if (event.key === "Escape" && drag !== null) return end(false)
    if (next === null) return
    event.preventDefault()
    if (next !== value) onValueChange(next)
  }

  let minor = ""
  let major = ""
  for (let mark = min; mark <= max; mark += step) {
    const y = topAt(mark).toFixed(1)
    if (mark % (step * 5) === 0) major += `M${RULER} ${y}h${mark === 0 ? 9 : 7}`
    else minor += `M${RULER} ${y}h4`
  }
  const near = (mark: number) => Math.abs(travel(mark) - lift) < CLEAR && !(mark === 0 && shown === 0)
  const ink = (alpha: number) => inkOn(plane, alpha)
  const fixed = [
    { mark: max, text: display(max), rest: false },
    { mark: 0, text: restLabel, rest: true },
    { mark: min, text: display(min), rest: false },
  ]

  return (
    <div className="relative">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={shown}
        aria-valuetext={none ? noneLabel : describe(shown)}
        data-dragging={drag !== null ? "" : undefined}
        // Its drags are its own: a drawer it sits in doesn't take them for a swipe (and the pointer with them).
        data-base-ui-swipe-ignore
        onKeyDown={keys}
        onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          const box = event.currentTarget.getBoundingClientRect()
          grab.current = {
            y: event.clientY,
            value: resting,
            scale: box.width / W || 1,
            moved: false,
          }
          setDrag(resting)
        }}
        onPointerMove={(event) => {
          if (drag === null) return
          const moved = (grab.current.y - event.clientY) / grab.current.scale
          const next = fit(grab.current.value + (moved / TRAVEL) * (max - min))
          if (next === drag) return
          grab.current.moved = true
          setDrag(next)
          onValueBrowse?.(next)
        }}
        onPointerUp={() => end(true)}
        onPointerCancel={() => end(false)}
        style={{ background: plane }}
        className={cx(
          "group relative w-full touch-none overflow-hidden rounded-lg border border-chrome-border select-none",
          "outline-chrome-focus fv:outline-2 fv:outline-offset-2",
          drag !== null ? "cursor-grabbing" : "cursor-ns-resize",
        )}
      >
        <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible">
          <defs>
            <filter id={blur} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation={1 + (lift / TRAVEL) * 3} />
            </filter>
          </defs>
          {/* Its shadow on what it sits on, further and softer the higher it is, while it casts one. */}
          {paint.lifted && (
            <polygon
              points={face(FLOOR.x + reach * 0.9, FLOOR.y + reach * 0.45, SLAB.a, SLAB.b)}
              filter={`url(#${CSS.escape(blur)})`}
              className="fill-black transition-opacity duration-150"
              style={{ opacity: 0.32 - (lift / TRAVEL) * 0.14 }}
            />
          )}
          {/* Where it rests, under the slab while it's above. */}
          {shown > 0 && (
            <polygon points={face(FLOOR.x, topAt(0), SLAB.a, SLAB.b)} className="fill-none stroke-chrome-accent" strokeWidth={1.4} strokeDasharray="3 3" />
          )}
          {/* The ruler: a step a tick, every fifth longer. */}
          <g className="opacity-70 transition-opacity duration-150 group-hov:opacity-100 group-data-dragging:opacity-100">
            <path d={`M${RULER} ${topAt(max).toFixed(1)}V${topAt(min).toFixed(1)}`} fill="none" style={{ stroke: ink(0.15) }} />
            <path d={minor} fill="none" style={{ stroke: ink(0.3) }} />
            <path d={major} fill="none" style={{ stroke: ink(0.5) }} />
            {fixed.map(({ mark, text, rest }) => (
              <text
                key={text}
                x={LABEL}
                y={topAt(mark)}
                dy="3.5"
                className={cx("font-chrome text-[10px]", rest ? "fill-chrome-accent font-medium" : undefined)}
                style={{
                  opacity: near(mark) ? 0 : 1,
                  fill: rest ? undefined : ink(0.5),
                }}
              >
                {text}
              </text>
            ))}
          </g>
          {/* The slab, its line to the ruler and its value: drawn on the floor, raised by how far it moves. */}
          <g
            className="transition-[transform,opacity] duration-[120ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
            style={{
              transform: `translateY(${-lift}px)`,
              opacity: none ? 0.45 : 1,
            }}
          >
            <path
              d={`M${FLOOR.x + SLAB.a + 6} ${base.toFixed(1)}H${RULER - 4}`}
              strokeDasharray="2 3"
              fill="none"
              className="opacity-40 transition-opacity duration-150 group-hov:opacity-100 group-data-dragging:opacity-100"
              style={{ stroke: ink(0.6) }}
            />
            <path d={`M${RULER} ${base.toFixed(1)}h11`} strokeWidth={1.5} fill="none" style={{ stroke: ink(1) }} />
            {shown !== 0 && (
              <text x={LABEL} y={base} dy="3.5" className="font-chrome text-[10.5px] font-semibold tabular-nums" style={{ fill: ink(1) }}>
                {display(shown)}
              </text>
            )}
            {paint.fill === null ? (
              <polygon points={face(FLOOR.x, base, SLAB.a, SLAB.b)} strokeDasharray="3 2" fill="none" style={{ stroke: ink(0.55) }} />
            ) : (
              <>
                <polygon points={sideLeft(FLOOR.x, base, SLAB.a, SLAB.b, SLAB.e)} style={{ fill: shade(paint.fill, 16) }} />
                <polygon points={sideRight(FLOOR.x, base, SLAB.a, SLAB.b, SLAB.e)} style={{ fill: shade(paint.fill, 30) }} />
                <polygon points={face(FLOOR.x, base, SLAB.a, SLAB.b)} style={{ fill: paint.fill }} />
              </>
            )}
            <polygon
              points={face(FLOOR.x, base, SLAB.a, SLAB.b)}
              fill="none"
              className="opacity-0 transition-opacity duration-150 group-hov:opacity-100 group-data-dragging:opacity-100"
              style={{ stroke: ink(0.85) }}
            />
          </g>
          {/* Where it rests, over the slab while it's below. */}
          {shown < 0 && (
            <polygon points={face(FLOOR.x, topAt(0), SLAB.a, SLAB.b)} className="fill-none stroke-chrome-accent" strokeWidth={1.4} strokeDasharray="3 3" />
          )}
        </svg>
      </div>
      {/* Clears it: no value, apart from 0. Beside the slider, not in it, so pressing it drags nothing. */}
      <button
        type="button"
        aria-pressed={value === null}
        onClick={() => value !== null && onValueChange(null)}
        style={value === null ? undefined : { color: ink(0.7), background: ink(0.08) }}
        className={cx(
          "absolute top-1.5 left-1.5 h-5 rounded-md px-1.5 font-chrome text-ag-2xs font-medium outline-chrome-focus fv:outline-2",
          value === null ? "bg-chrome-accent text-white" : "hov:opacity-80",
        )}
      >
        {noneLabel}
      </button>
    </div>
  )
}

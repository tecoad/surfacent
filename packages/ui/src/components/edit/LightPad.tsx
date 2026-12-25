import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { cx } from "../../lib/cx"

/** A light: where it comes from (degrees, counterclockwise from the right, 90 above), how far it is and how strong. */
export type LightValue = { direction: number; distance: number; strength: number }

/** The pad's height, and how far the light gets from its center: clear of the edge. */
const HEIGHT = 128
const REACH = HEIGHT / 2 - 10
/** The strength handle's stem, from none to the most: how far it sits from the light. */
const STEM = { min: 7, span: 20 }
/** Directions snap to the nearest 45° within this much, while dragged. */
const SNAP = 3
/** The preview's farthest layer at the most distance, in pixels. */
const PREVIEW_REACH = 36

/**
 * The surface's cast shadow, as Beautiful Shadows layers it (surface.ts in
 * surfacent-core casts the same): each layer falls further (by the square of its
 * place), blurs more (fast, then leveling off) and fades (in an S). Shares of
 * the farthest layer's distance, and of the light's strength.
 */
const LAYERS = [1, 2, 3, 4, 5].map((place) => {
  const t = place / 6
  const farthest = 5 * (5 / 6) ** 2
  return { reach: (5 * t ** 2) / farthest, blur: (t * (2 - t)) / farthest, strength: 1 - (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2) }
})

const clamp = (number: number, low: number, high: number) => Math.min(high, Math.max(low, number))
const toStep = (number: number, step: number) => Math.round(number / step) * step
const round = (degrees: number, step: number) => ((toStep(degrees, step) % 360) + 360) % 360
/** Cleans a stepped number's float noise (0.1 + 0.2). */
const tidy = (number: number) => Math.round(number * 1e6) / 1e6

/**
 * A light around a surface, as one control: drag the light around the
 * surface in the middle to set where it comes from and how far it is, and the
 * handle on its stem for its strength. The surface shows what it does: the
 * edge facing the light lit, its shadow falling away, longer and softer the
 * further the light, darker the stronger. Keys on the light: ← and → turn it
 * (Shift: 15°), ↑ and ↓ move it further and closer; on the handle, ↑ and ↓.
 */
export function LightPad({
  label,
  value,
  max,
  step = {},
  display = {},
  onValueChange,
}: {
  label: string
  value: LightValue
  /** The most distance and strength, where the light reaches the pad's edge and the handle the end of its stem. Both start at 0. */
  max: { distance: number; strength: number }
  step?: Partial<LightValue>
  /** Each part as assistive tech reads it out; the strength's also shows by the handle while it's dragged. */
  display?: { [part in keyof LightValue]?: (value: number) => string }
  onValueChange: (value: LightValue) => void
}) {
  const steps = { direction: step.direction ?? 1, distance: step.distance ?? 1, strength: step.strength ?? 0.05 }
  const show = {
    direction: display.direction ?? ((degrees: number) => `${degrees}°`),
    distance: display.distance ?? String,
    strength: display.strength ?? String,
  }
  const [dragging, setDragging] = useState<null | "light" | "strength">(null)
  const grab = useRef({ y: 0, strength: 0, side: -1 })

  const radians = (value.direction * Math.PI) / 180
  const toward = { x: Math.cos(radians), y: -Math.sin(radians) }
  const share = clamp(value.distance / max.distance, 0, 1)
  const power = clamp(value.strength / max.strength, 0, 1)
  const light = { x: toward.x * share * REACH, y: toward.y * share * REACH }
  const stem = STEM.min + power * STEM.span
  // The handle sits above the light, or under it where the pad ends first; it stays put while it's dragged.
  const side = dragging === "strength" ? grab.current.side : HEIGHT / 2 + light.y - STEM.min - STEM.span - 8 < 0 ? 1 : -1

  const change = (next: Partial<LightValue>) => onValueChange({ ...value, ...next })

  /** The light where the pointer is, from the pad's center. */
  const place = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - (box.left + box.width / 2)
    const y = box.top + box.height / 2 - event.clientY
    const distance = tidy(clamp(toStep((Math.hypot(x, y) / REACH) * max.distance, steps.distance), 0, max.distance))
    if (Math.hypot(x, y) < 2) return change({ distance })
    let degrees = (Math.atan2(y, x) * 180) / Math.PI
    const axis = Math.round(degrees / 45) * 45
    if (Math.abs(degrees - axis) <= SNAP) degrees = axis
    change({ direction: round(degrees, steps.direction), distance })
  }

  const strengthAt = (event: PointerEvent<HTMLDivElement>) => {
    const moved = (grab.current.y - event.clientY) * -side
    const next = grab.current.strength + (moved / STEM.span) * max.strength
    change({ strength: tidy(clamp(toStep(next, steps.strength), 0, max.strength)) })
  }

  const lightKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const turn = event.shiftKey ? 15 : steps.direction
    const move = event.shiftKey ? steps.distance * 10 : steps.distance
    const turns: Record<string, number> = { ArrowLeft: turn, ArrowRight: -turn, PageUp: 45, PageDown: -45 }
    const moves: Record<string, number> = { ArrowUp: move, ArrowDown: -move }
    if (event.key in turns) change({ direction: round(value.direction + turns[event.key]!, steps.direction) })
    else if (event.key in moves) change({ distance: tidy(clamp(value.distance + moves[event.key]!, 0, max.distance)) })
    else return
    event.preventDefault()
  }

  const strengthKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const by = event.shiftKey ? steps.strength * 5 : steps.strength
    const keys: Record<string, number> = { ArrowUp: by, ArrowRight: by, ArrowDown: -by, ArrowLeft: -by }
    let next: number | null = null
    if (event.key in keys) next = value.strength + keys[event.key]!
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = max.strength
    if (next === null) return
    event.preventDefault()
    change({ strength: tidy(clamp(next, 0, max.strength)) })
  }

  const reach = share * PREVIEW_REACH
  const shadow = [
    `inset ${-toward.x}px ${-toward.y}px 0 rgb(255 255 255 / 0.9)`,
    ...LAYERS.map(
      (layer) =>
        `${-toward.x * reach * layer.reach}px ${-toward.y * reach * layer.reach}px ${reach * layer.blur}px rgb(0 0 0 / ${Math.min(1, 0.55 * value.strength) * layer.strength})`,
    ),
  ].join(", ")

  return (
    <div
      role="group"
      aria-label={label}
      // Its drags are its own: a drawer it sits in doesn't take them for a swipe, which moved the drawer and took the
      // pointer, so the pad never saw the release and the light kept following it.
      data-base-ui-swipe-ignore
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        if ((event.target as Element).closest("[data-strength]")) {
          grab.current = { y: event.clientY, strength: value.strength, side }
          setDragging("strength")
        } else {
          setDragging("light")
          place(event)
        }
      }}
      onPointerMove={(event) => {
        if (dragging === "light") place(event)
        else if (dragging === "strength") strengthAt(event)
      }}
      onPointerUp={() => setDragging(null)}
      onPointerCancel={() => setDragging(null)}
      style={{ height: HEIGHT }}
      className={cx(
        "relative w-full touch-none overflow-hidden rounded-lg border border-chrome-border bg-chrome-track select-none",
        "bg-[radial-gradient(rgb(255_255_255/0.1)_1px,transparent_1px)] bg-size-[12px_12px] bg-center",
        dragging === "light" ? "cursor-grabbing" : "cursor-crosshair",
      )}
    >
      {/* How far the light reaches. */}
      <span
        aria-hidden="true"
        style={{ width: REACH * 2, height: REACH * 2 }}
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-chrome-divider"
      />
      {/* The surface: lit on the edge facing the light, its shadow falling away. */}
      <span
        aria-hidden="true"
        style={{ boxShadow: shadow }}
        className="pointer-events-none absolute top-1/2 left-1/2 h-5.5 w-10 -translate-x-1/2 -translate-y-1/2 rounded-[5px] bg-[#e4e4e4] transition-shadow duration-75"
      />
      <div className="absolute top-1/2 left-1/2" style={{ transform: `translate(${light.x}px, ${light.y}px)` }}>
        {/* The strength handle, on its stem. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 w-px -translate-x-1/2 border-l border-dashed border-chrome-strong"
          style={side < 0 ? { bottom: 0, height: stem } : { top: 0, height: stem }}
        />
        <div
          data-strength
          role="slider"
          tabIndex={0}
          aria-label={`${label}: strength`}
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={max.strength}
          aria-valuenow={value.strength}
          aria-valuetext={show.strength(value.strength)}
          onKeyDown={strengthKeys}
          style={{ transform: `translate(-50%, -50%) translateY(${side * stem}px)` }}
          className="group absolute top-0 left-0 grid size-4 cursor-ns-resize place-items-center rounded-full outline-chrome-focus fv:outline-2"
        >
          <span className="size-1.5 rounded-full bg-chrome-soft transition-transform duration-100 group-hov:scale-150" />
          <span
            className={cx(
              "pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-sm bg-chrome-accent px-1 font-chrome text-[10px]/4 whitespace-nowrap text-white tabular-nums opacity-0 transition-opacity duration-100 group-hov:opacity-100 group-fv:opacity-100",
              side < 0 ? "bottom-full mb-0.5" : "top-full mt-0.5",
              dragging === "strength" && "opacity-100",
            )}
          >
            {show.strength(value.strength)}
          </span>
        </div>
        {/* The light: its glow grows with its strength. */}
        <div
          role="slider"
          tabIndex={0}
          aria-label={`${label}: direction and distance`}
          aria-valuemin={0}
          aria-valuemax={round(360 - steps.direction, steps.direction)}
          aria-valuenow={value.direction}
          aria-valuetext={`${show.direction(value.direction)}, ${show.distance(value.distance)}`}
          onKeyDown={lightKeys}
          style={{ boxShadow: `0 0 ${6 + power * 12}px ${1 + power * 4}px rgb(255 255 255 / ${0.12 + power * 0.3})` }}
          className="absolute top-0 left-0 size-3 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full bg-white outline-chrome-focus fv:outline-2 fv:outline-offset-2"
        />
      </div>
      <span className="pointer-events-none absolute bottom-1.5 left-2 font-chrome text-ag-xs text-chrome-faint tabular-nums">
        {show.direction(value.direction)} · {show.distance(value.distance)} · {show.strength(value.strength)}
      </span>
    </div>
  )
}

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type Ref } from "react"
import { createPortal } from "react-dom"
import { cx } from "../../lib/cx"
import { Badge, Glyph, StatusDot, type Indicator } from "../dock/marks"

/** A corner of the window. */
export type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right"

const CORNERS: Corner[] = ["top-left", "top-right", "bottom-left", "bottom-right"]

/** The button's size, and how far it keeps from the window's edges. */
const SIZE = 44
const EDGE = 20
/** A press must travel this far before it drags. */
const THRESHOLD = 6

/** The side of the window a corner is on: where its drawer opens. */
export const cornerSide = (corner: Corner): "left" | "right" => (corner.endsWith("left") ? "left" : "right")

/** The corner nearest a point in the window. */
function nearest(x: number, y: number): Corner {
  const top = y < window.innerHeight / 2
  const left = x < window.innerWidth / 2
  return `${top ? "top" : "bottom"}-${left ? "left" : "right"}` as Corner
}

/** A corner's spot, as fixed offsets from its two edges. */
function spot(corner: Corner) {
  const [vertical, horizontal] = corner.split("-") as ["top" | "bottom", "left" | "right"]
  return { [vertical]: EDGE, [horizontal]: EDGE }
}

/**
 * The round button that opens a drawer, in one of the window's four corners.
 * Dragging it shows the four corners and drops it in the nearest one when let
 * go; a press without a drag presses it. It steps aside while what it opens is
 * open (`hidden`). A badge counts something, and a dot shows a connection's
 * state.
 */
export function CornerButton({
  label,
  corner,
  onCornerChange,
  onPress,
  hidden = false,
  badge,
  indicator,
  container,
  layer,
  rootProps,
  buttonRef,
}: {
  label: string
  corner: Corner
  onCornerChange: (corner: Corner) => void
  onPress: () => void
  hidden?: boolean
  badge?: number
  indicator?: Indicator
  /** Where it renders: document.body, or an element in a shadow root that keeps its styles apart. */
  container?: Element | DocumentFragment | null
  /** Its z-index. */
  layer?: number
  /** Attributes for its root: markers a host app looks for. */
  rootProps?: { [attribute: `data-${string}`]: string | boolean | undefined }
  buttonRef?: Ref<HTMLButtonElement>
}) {
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const grab = useRef<{ id: number; x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null)
  const justDragged = useRef(false)

  // Listeners stay on the window so a quick release is never missed.
  useEffect(() => {
    const move = (event: PointerEvent) => {
      const current = grab.current
      if (!current || event.pointerId !== current.id) return
      if (!current.moved && Math.hypot(event.clientX - current.x, event.clientY - current.y) <= THRESHOLD) return
      current.moved = true
      setDrag({ x: event.clientX - current.dx, y: event.clientY - current.dy })
    }
    const end = (event: PointerEvent) => {
      const current = grab.current
      if (!current || event.pointerId !== current.id) return
      grab.current = null
      if (!current.moved) return
      justDragged.current = true
      setDrag(null)
      onCornerChange(nearest(event.clientX, event.clientY))
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", end)
    window.addEventListener("pointercancel", end)
    return () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", end)
      window.removeEventListener("pointercancel", end)
    }
  }, [onCornerChange])

  const start = (event: ReactPointerEvent<HTMLButtonElement>) => {
    justDragged.current = false
    if (event.button !== 0) return
    const box = event.currentTarget.getBoundingClientRect()
    grab.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: event.clientX - box.left, dy: event.clientY - box.top, moved: false }
  }

  const target = drag ? nearest(drag.x + SIZE / 2, drag.y + SIZE / 2) : null

  return createPortal(
    <div {...rootProps} style={{ zIndex: layer }} className="pointer-events-none fixed inset-0">
      {/* While it's dragged, the four corners it can go to, the nearest lit. */}
      {drag &&
        CORNERS.map((each) => (
          <span
            key={each}
            aria-hidden="true"
            style={{ ...spot(each), width: SIZE, height: SIZE }}
            className={cx(
              "absolute rounded-full border-2 border-dashed transition-colors duration-150",
              each === target ? "border-chrome-accent bg-chrome-accent/15" : "border-black/25 bg-white/20"
            )}
          />
        ))}
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        inert={hidden}
        onPointerDown={start}
        onClick={() => {
          if (justDragged.current) {
            justDragged.current = false
            return
          }
          onPress()
        }}
        style={drag ? { left: drag.x, top: drag.y, width: SIZE, height: SIZE } : { ...spot(corner), width: SIZE, height: SIZE }}
        className={cx(
          "pointer-events-auto absolute grid touch-none place-items-center rounded-full bg-chrome-surface text-white",
          "shadow-[0_0_0_1px_rgb(255_255_255/0.1),0_6px_18px_rgb(0_0_0/0.25)]",
          "transition-[opacity,scale] duration-200 ease-glide act:scale-[0.94]",
          "outline-chrome-focus fv:outline-2 fv:outline-offset-3",
          drag ? "cursor-grabbing" : "cursor-grab",
          hidden && "pointer-events-none scale-90 opacity-0"
        )}
      >
        <Glyph open={false} />
        {!!badge && <Badge count={badge} />}
        {indicator && <StatusDot state={indicator} className="right-0.5 bottom-0.5" />}
      </button>
    </div>,
    container ?? document.body
  )
}

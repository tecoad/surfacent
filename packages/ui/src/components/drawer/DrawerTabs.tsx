import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { cx } from "../../lib/cx"
import { Badge } from "../dock/marks"

export type SectionTab = {
  value: string
  /** Its name: the tooltip and what assistive tech reads. */
  label: string
  icon: ReactNode
  /** The words shown beside the icon while it's picked; its label when not set. */
  text?: string
  /** A count on the icon, as a badge. */
  count?: number
}

/** A marker's place in its row; `clip` hides what's outside a scrolling part, left and right. */
type Spot = { x: number; w: number; clip?: [number, number] }

/** How far the scrolling tabs fade at an edge with more past it; a tab snaps this far in, clear of the fade. */
const FADE = 24
/** Wheel travel that moves the tabs by one. */
const WHEEL_STEP = 40

/** A marker's motion: the same glide for the tab's words opening and the marker following. */
const glide = "duration-250 ease-morph motion-reduce:transition-none"

/** Moves between tabs with the arrows, Home and End, picking each one as it goes. */
function moveFocus(event: KeyboardEvent<HTMLElement>, values: string[], value: string, onValueChange: (value: string) => void) {
  const index = values.indexOf(value)
  const keys: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: values.length - 1 }
  if (!(event.key in keys)) return
  event.preventDefault()
  const next = values[(keys[event.key]! + values.length) % values.length]!
  onValueChange(next)
  requestAnimationFrame(() => event.currentTarget.querySelector<HTMLElement>(`[data-value="${CSS.escape(next)}"]`)?.focus())
}

/** Glides once placed: its first place is taken at once, never glided to from the row's start. */
function useGliding(placed: boolean) {
  const [gliding, setGliding] = useState(false)
  useEffect(() => {
    if (!placed || gliding) return
    const frame = requestAnimationFrame(() => setGliding(true))
    return () => cancelAnimationFrame(frame)
  }, [placed, gliding])
  return gliding
}

const tabsIn = (el: HTMLElement | null) => (el ? [...el.querySelectorAll<HTMLElement>("[role=tab]")] : [])
/** A tab's width with its words closed: it doesn't change while they open. */
const closedWidth = (tab: HTMLElement) => tab.offsetWidth - (tab.querySelector<HTMLElement>("[data-tab-words]")?.offsetWidth ?? 0)
/** Its words' own width, open or not. */
const wordsWidth = (tab: HTMLElement) => tab.querySelector<HTMLElement>("[data-tab-words] span span")?.offsetWidth ?? 0

/** Where each tab of a run starts, and the run's width, with the one at `picked` open. */
function run(tabs: HTMLElement[], picked: number, gap: number) {
  const starts: number[] = []
  let x = 0
  tabs.forEach((tab, index) => {
    starts.push(x)
    x += closedWidth(tab) + (index === picked ? wordsWidth(tab) : 0) + gap
  })
  return { starts, width: Math.max(0, x - gap) }
}

function Tab({ item, picked, onPick, snap }: { item: SectionTab; picked: boolean; onPick: () => void; snap?: boolean }) {
  return (
    <button
      type="button"
      role="tab"
      data-value={item.value}
      aria-selected={picked}
      aria-label={item.label}
      title={item.label}
      tabIndex={picked ? 0 : -1}
      onClick={onPick}
      className={cx(
        "relative flex h-9 shrink-0 items-center rounded-[10px] px-[9.5px] text-ag-sm font-medium whitespace-nowrap",
        "transition-[color,scale] duration-150 act:scale-[0.96] outline-chrome-focus fv:outline-2 fv:-outline-offset-2",
        "[&_svg]:size-[17px] [&_svg]:shrink-0",
        snap && "snap-start",
        picked ? "text-chrome-accent" : "text-chrome-muted hov:text-chrome-text"
      )}
    >
      {item.icon}
      <span data-tab-words="" className={cx("grid transition-[grid-template-columns]", glide, picked ? "grid-cols-[1fr]" : "grid-cols-[0fr]")}>
        <span className="overflow-hidden">
          <span className="block w-max pr-0.5 pl-1.5">{item.text ?? item.label}</span>
        </span>
      </span>
      {!!item.count && <Badge count={item.count} />}
    </button>
  )
}

/**
 * A drawer's sections as a row of icon tabs, one picked: its words open
 * beside its icon, and one accent marker glides behind it from tab to tab.
 * `pinned` tabs (Settings) stay at the row's end; the others scroll sideways
 * past the drawer's width, faded on the side that has more, snapping to a
 * tab's start (the wheel moves them a tab at a time). Picking one that isn't
 * whole in view scrolls it in.
 */
export function SectionTabs({
  label,
  items,
  pinned = [],
  value,
  onValueChange,
}: {
  label: string
  items: SectionTab[]
  pinned?: SectionTab[]
  value: string
  onValueChange: (value: string) => void
}) {
  const bar = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState({ left: false, right: false })
  const [spot, setSpot] = useState<Spot | null>(null)
  const gliding = useGliding(!!spot)
  // While the hand scrolls, the marker follows at once; while the row scrolls itself to a pick, it doesn't follow.
  const [following, setFollowing] = useState(false)
  const followEnd = useRef<ReturnType<typeof setTimeout>>(undefined)
  const steering = useRef(false)
  const steerEnd = useRef<ReturnType<typeof setTimeout>>(undefined)
  const wheel = useRef(0)

  const measureFade = useCallback(() => {
    const el = scroller.current
    if (!el) return
    const left = el.scrollLeft > 1
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setMore((last) => (last.left === left && last.right === right ? last : { left, right }))
  }, [])

  /**
   * The row as it ends once the picked tab's words have opened: the marker's
   * spot, and the scroll it takes. `reveal` scrolls a picked tab that isn't
   * whole in view to the nearest snap that shows it; otherwise the scroll stays.
   */
  const layout = (reveal: boolean): { spot: Spot; scroll: number | null } | null => {
    const row = bar.current
    const sc = scroller.current
    if (!row || !sc) return null
    const style = getComputedStyle(row)
    const gap = parseFloat(getComputedStyle(sc).columnGap) || 0
    const inScroll = items.findIndex((item) => item.value === value)
    const inEnd = pinned.findIndex((item) => item.value === value)
    const scrolling = tabsIn(sc)
    const ending = tabsIn(end.current)
    const own = run(scrolling, inScroll, gap)
    const last = run(ending, inEnd, gap)
    const right = row.clientWidth - (parseFloat(style.paddingRight) || 0)
    const endLeft = right - last.width
    const view = (ending.length ? endLeft - (parseFloat(style.columnGap) || 0) : right) - sc.offsetLeft
    if (inEnd >= 0 && ending[inEnd]) {
      return { spot: { x: endLeft + last.starts[inEnd]!, w: closedWidth(ending[inEnd]!) + wordsWidth(ending[inEnd]!) }, scroll: null }
    }
    const tab = scrolling[inScroll]
    if (!tab) return null
    const x = own.starts[inScroll]!
    const w = closedWidth(tab) + wordsWidth(tab)
    const max = Math.max(0, own.width - view)
    const snaps = own.starts.map((start) => Math.min(max, Math.max(0, start - FADE)))
    let scroll = Math.min(max, sc.scrollLeft)
    if (reveal) {
      if (scroll > 0 && x < scroll + FADE) scroll = snaps[inScroll]!
      else if (scroll < max && x + w > scroll + view - FADE) scroll = snaps.find((snap) => snap >= x + w + FADE - view) ?? max
    }
    const at = sc.offsetLeft + x - scroll
    const clip: [number, number] = [Math.max(0, sc.offsetLeft - at), Math.max(0, at + w - (sc.offsetLeft + view))]
    return { spot: { x: at, w, clip }, scroll }
  }
  const latest = useRef(layout)
  latest.current = layout

  const place = useCallback((reveal: boolean) => {
    const next = latest.current(reveal)
    if (!next) return
    setSpot(next.spot)
    const sc = scroller.current
    if (!sc || next.scroll === null || Math.abs(next.scroll - sc.scrollLeft) < 1) return
    steering.current = true
    clearTimeout(steerEnd.current)
    // Where `scrollend` never comes, the row stops steering on its own.
    steerEnd.current = setTimeout(() => (steering.current = false), 700)
    sc.scrollTo?.({ left: next.scroll, behavior: "smooth" })
  }, [])

  const key = `${value}\n${[...items, ...pinned].map((item) => item.text ?? item.label).join("\n")}`
  useLayoutEffect(() => place(true), [place, key])

  useEffect(() => {
    const row = bar.current
    if (!row) return
    measureFade()
    const observer = new ResizeObserver(() => {
      measureFade()
      place(false)
    })
    observer.observe(row)
    return () => {
      observer.disconnect()
      clearTimeout(followEnd.current)
      clearTimeout(steerEnd.current)
    }
  }, [measureFade, place])

  const values = [...items, ...pinned].map((item) => item.value)
  const fade = `linear-gradient(to right, transparent, #000 ${more.left ? FADE : 0}px, #000 calc(100% - ${more.right ? FADE : 0}px), transparent)`
  const clip = spot?.clip ? `inset(0 ${spot.clip[1]}px 0 ${spot.clip[0]}px round 10px)` : undefined
  return (
    <div
      ref={bar}
      role="tablist"
      aria-label={label}
      onKeyDown={(event) => moveFocus(event, values, value, onValueChange)}
      className="relative flex gap-1 px-3"
    >
      {spot && (
        <span
          aria-hidden="true"
          style={{ translate: `${spot.x}px 0`, width: spot.w, clipPath: clip }}
          className={cx(
            "pointer-events-none absolute top-1 left-0 h-9 rounded-[10px] bg-chrome-accent/25",
            gliding && !following && cx("transition-[translate,width,clip-path]", glide)
          )}
        />
      )}
      <div
        ref={scroller}
        onScroll={() => {
          measureFade()
          if (steering.current) return
          setFollowing(true)
          clearTimeout(followEnd.current)
          followEnd.current = setTimeout(() => setFollowing(false), 150)
          place(false)
        }}
        onScrollEnd={() => {
          if (!steering.current) return
          steering.current = false
          clearTimeout(steerEnd.current)
          place(false)
        }}
        onWheel={(event) => {
          if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
          wheel.current += event.deltaY
          if (Math.abs(wheel.current) < WHEEL_STEP) return
          const forward = wheel.current > 0
          wheel.current = 0
          const sc = event.currentTarget
          const snaps = tabsIn(sc).map((tab) => Math.max(0, tab.offsetLeft - FADE))
          const next = forward ? snaps.find((snap) => snap > sc.scrollLeft + 1) : snaps.findLast((snap) => snap < sc.scrollLeft - 1)
          sc.scrollTo({ left: next ?? (forward ? sc.scrollWidth : 0), behavior: "smooth" })
        }}
        style={{ maskImage: fade, WebkitMaskImage: fade }}
        className="relative flex min-w-0 flex-1 snap-x snap-mandatory scroll-pl-6 gap-1 overflow-x-auto py-1 scrollbar-none"
      >
        {items.map((item) => (
          <Tab key={item.value} item={item} picked={item.value === value} onPick={() => onValueChange(item.value)} snap />
        ))}
      </div>
      {pinned.length > 0 && (
        <div ref={end} className="flex shrink-0 gap-1 py-1">
          {pinned.map((item) => (
            <Tab key={item.value} item={item} picked={item.value === value} onPick={() => onValueChange(item.value)} />
          ))}
        </div>
      )}
    </div>
  )
}

export type PartTab = { value: string; label: string; count?: number }

/** The parts of a drawer's section, as words under its tabs, one picked: an accent line glides under it. */
export function PartTabs({
  label,
  items,
  value,
  onValueChange,
}: {
  label: string
  items: PartTab[]
  value: string
  onValueChange: (value: string) => void
}) {
  const row = useRef<HTMLDivElement>(null)
  const [spot, setSpot] = useState<Spot | null>(null)
  const gliding = useGliding(!!spot)
  const key = `${value}\n${items.map((item) => `${item.label} ${item.count ?? ""}`).join("\n")}`
  useLayoutEffect(() => {
    const tab = row.current?.querySelector<HTMLElement>(`[data-value="${CSS.escape(value)}"]`)
    if (tab) setSpot((last) => (last && last.x === tab.offsetLeft && last.w === tab.offsetWidth ? last : { x: tab.offsetLeft, w: tab.offsetWidth }))
  }, [key, value])
  return (
    <div
      ref={row}
      role="tablist"
      aria-label={label}
      onKeyDown={(event) => moveFocus(event, items.map((item) => item.value), value, onValueChange)}
      className="relative flex gap-4.5 border-b border-chrome-divider px-4"
    >
      {spot && (
        <span
          aria-hidden="true"
          style={{ translate: `${spot.x}px 0`, width: spot.w }}
          className={cx("pointer-events-none absolute -bottom-px left-0 h-0.5 rounded-full bg-chrome-accent", gliding && cx("transition-[translate,width]", glide))}
        />
      )}
      {items.map((item) => {
        const picked = item.value === value
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            data-value={item.value}
            aria-selected={picked}
            tabIndex={picked ? 0 : -1}
            onClick={() => onValueChange(item.value)}
            className={cx(
              "relative h-8 shrink-0 text-ag-sm font-medium whitespace-nowrap transition-colors duration-150 outline-chrome-focus fv:outline-2",
              picked ? "text-chrome-text" : "text-chrome-muted hov:text-chrome-soft"
            )}
          >
            {item.label}
            {!!item.count && <span className="ml-1 text-chrome-faint tabular-nums">{item.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

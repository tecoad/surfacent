import { Drawer } from "@base-ui/react/drawer"
import { X } from "lucide-react"
import type { ReactNode } from "react"
import { cx } from "../../lib/cx"
import { ScrollArea } from "../ScrollArea"
import { DRAWER_WIDTH, drawerIconButton } from "./styles"

/**
 * A tool's drawer, on Base UI's Drawer, from the left or right edge of the
 * window: non-modal, so the page stays usable beside it, and closed by its × or
 * a swipe toward its edge, never by a press outside. Escape is the host's: it
 * bubbles on untouched, since a tool may let go of something first (an open
 * note) and close the drawer only on the next one. It floats over the page, or,
 * `docked`, it sits flush against the window's edge, full height, for a page
 * that makes room beside it. Top to bottom:
 * its title with a status and actions, its navigation (`nav`: tabs, then the
 * parts of the one picked), the content (the only part that scrolls), and two
 * bars that stay put: `context` (what the content is about) and `footer`.
 *
 * A press on anything but a button, a link or a field starts the swipe and takes
 * the pointer, so what's dragged or picked inside it (a pad, a menu's options)
 * carries `data-base-ui-swipe-ignore`, or it never hears the release.
 */
export function ToolDrawer({
  open,
  onClose,
  side,
  docked = false,
  title,
  status,
  actions,
  closeLabel = "Close",
  nav,
  children,
  context,
  footer,
  container,
  layer,
  rootProps,
}: {
  open: boolean
  onClose: () => void
  side: "left" | "right"
  /** Flush against the window's edge, for a page that makes room beside it, instead of floating over it. */
  docked?: boolean
  /** Its name: text, or a mark that carries its own label. */
  title: ReactNode
  /** Beside the title: a state, like a connection's. */
  status?: ReactNode
  /** Icon buttons before the ×. */
  actions?: ReactNode
  closeLabel?: string
  nav?: ReactNode
  children: ReactNode
  context?: ReactNode
  footer?: ReactNode
  /** Where it renders: document.body, or an element in a shadow root that keeps its styles apart. */
  container?: HTMLElement | null
  /** Its z-index. */
  layer?: number
  /** Attributes for its root: markers a host app looks for. */
  rootProps?: { [attribute: `data-${string}`]: string | boolean | undefined }
}) {
  return (
    <Drawer.Root
      open={open}
      onOpenChange={(next, details) => {
        if (details.reason === "escape-key") {
          details.cancel()
          details.allowPropagation()
        } else if (!next) onClose()
      }}
      modal={false}
      disablePointerDismissal
      swipeDirection={side}
    >
      <Drawer.Portal container={container}>
        <Drawer.Viewport
          {...rootProps}
          style={{ zIndex: layer }}
          className={cx("pointer-events-none fixed inset-0 flex items-stretch", !docked && "p-2", side === "right" ? "justify-end" : "justify-start")}
        >
          <Drawer.Popup
            initialFocus={false}
            style={{ width: DRAWER_WIDTH }}
            className={cx(
              "pointer-events-auto flex h-full flex-col overflow-hidden bg-chrome-surface font-chrome text-chrome-text outline-none",
              docked
                ? cx("max-w-full", side === "right" ? "border-l" : "border-r", "border-white/8")
                : "max-w-[calc(100vw-16px)] rounded-[14px] shadow-[0_0_0_1px_rgb(255_255_255/0.08),0_18px_48px_rgb(0_0_0/0.3)]",
              "[transform:translateX(var(--drawer-swipe-movement-x))] transition-transform duration-[420ms] ease-glide data-swiping:select-none data-swiping:duration-0",
              side === "right"
                ? "data-ending-style:[transform:translateX(calc(100%+16px))] data-starting-style:[transform:translateX(calc(100%+16px))]"
                : "data-ending-style:[transform:translateX(calc(-100%-16px))] data-starting-style:[transform:translateX(calc(-100%-16px))]",
              "motion-reduce:transition-none"
            )}
          >
            <header className="flex h-12 shrink-0 items-center gap-0.5 pr-2 pl-4">
              <Drawer.Title className="m-0 text-ag-sm font-semibold">{title}</Drawer.Title>
              {status && <span className="ml-2.5 flex min-w-0 items-center">{status}</span>}
              <span className="flex-1" />
              {actions}
              <Drawer.Close aria-label={closeLabel} className={drawerIconButton}>
                <X aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} />
              </Drawer.Close>
            </header>
            {nav && <nav className="flex shrink-0 flex-col gap-3 pt-2">{nav}</nav>}
            <ScrollArea className="flex-1" contentClassName="flex min-h-full flex-col px-3 pt-4 pb-4">
              {children}
            </ScrollArea>
            {context && <div className="flex min-h-12 shrink-0 items-center border-t border-chrome-divider bg-black/15 px-2">{context}</div>}
            {footer && <div className="flex shrink-0 items-center gap-2 border-t border-chrome-divider px-4 py-2.5">{footer}</div>}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

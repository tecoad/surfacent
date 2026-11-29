import { X } from "lucide-react";
import { SIDEBAR } from "./layout";

// Where the toolbar's sidebar will be, docked on the right: flush and full
// height, as wide as its drawer. It's a slot for now, not the toolbar. Shown, it
// pushes the page the way the toolbar does (demo2.css). On the grid it's
// optional (S, or its ×); while a card is open it's required.
export function Sidebar({ shown, required, onHide }: { shown: boolean; required: boolean; onHide: () => void }) {
  return (
    <aside
      data-sidebar
      data-shown={shown || undefined}
      aria-label="Toolbar sidebar"
      inert={!shown}
      data-surface="raised"
      className="fixed inset-y-0 right-0 z-50 flex translate-x-full flex-col gap-4 p-4 data-shown:translate-x-0"
      style={{ width: SIDEBAR }}
    >
      <header className="flex h-(--density-control) items-center justify-between gap-3">
        <span data-text="heading">Surfacent</span>
        {!required && (
          <button
            type="button"
            aria-label="Hide the sidebar"
            title="Hide the sidebar (S)"
            onClick={onHide}
            data-surface="hover:up active:down"
            data-corner="pill"
            className="grid size-(--density-control) place-items-center focus-visible:outline-2"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </header>
      <div data-corner="1" className="grid flex-1 place-items-center border border-dashed p-6 text-center">
        <div className="flex flex-col gap-2">
          <p>The toolbar's sidebar</p>
          <p data-text="caption-muted" className="tabular-nums">
            {SIDEBAR}px beside the page, which it pushes.
          </p>
          <p data-text="caption-muted">{required ? "Required while a card is open." : "Optional on the grid: S shows and hides it."}</p>
        </div>
      </div>
    </aside>
  );
}

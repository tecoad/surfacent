import { Minus, Plus } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import ComposerButton from "./Button";
import ComposerInput from "./Input";
import ComposerSlider from "./Slider";
import ComposerSwitch from "./Switch";

const COMPONENTS = [
  { id: "slider", label: "Slider", component: ComposerSlider },
  { id: "switch", label: "Switch", component: ComposerSwitch },
  { id: "input", label: "Input", component: ComposerInput },
  { id: "button", label: "Button", component: ComposerButton },
];

/**
 * Every component twice, the page's default: side by side in a row, then
 * stacked in a column. In the row each ends with its control box, so aligning
 * their bottoms lines the boxes up, the control height each.
 */
function AllComponents() {
  const each = () => COMPONENTS.map(({ id, component: Component }) => <Component key={id} />);
  return (
    <div className="grid justify-items-center gap-12">
      <div className="flex flex-wrap items-end justify-center gap-x-6 gap-y-3">{each()}</div>
      <div className="flex flex-col items-start gap-3">{each()}</div>
    </div>
  );
}

/** The menu: all of them, then each one alone. */
const PAGES = [{ id: "all", label: "All", component: AllComponents }, ...COMPONENTS];

/** How far the left column can rise (raised) or sink (sunken) from the page: up to the surface's 3 steps. */
const MAX_LEVEL = 3;
/** Raised, one step above the page. */
const DEFAULT_LEVEL = 1;

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

/** The page's state in the hash: `#/<component>/<level>`. */
function useHashState() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const [id, value] = hash.replace(/^#\/?/, "").split("/");
  const active = PAGES.find((entry) => entry.id === id) ?? PAGES[0];
  const parsed = Number.parseInt(value ?? "", 10);
  const level = Number.isNaN(parsed) ? DEFAULT_LEVEL : Math.max(-MAX_LEVEL, Math.min(MAX_LEVEL, parsed));
  const go = (next: { id?: string; level?: number }) => {
    window.history.replaceState(null, "", `#/${next.id ?? active.id}/${next.level ?? level}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };
  return { active, level, go };
}

/**
 * The left column's data-surface at a level: flat on the page at 0, then
 * raised or sunken by that many steps (`raised 2`), the same attribute and
 * steps the toolbar sets.
 */
function surfaceOf(level: number) {
  const value = level > 0 ? "raised" : level < 0 ? "sunken" : "flat";
  return Math.abs(level) > 1 ? `${value} ${Math.abs(level)}` : value;
}

function LevelButton({ label, children, ...props }: { label: string; children: ReactNode; disabled: boolean; onClick: () => void }) {
  return (
    <button
      aria-label={label}
      data-surface="flat"
      data-response="hover press"
      data-corner="concentric"
      className="grid size-(--density-control) place-items-center focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
      {...props}
    >
      {children}
    </button>
  );
}

export default function Composer() {
  const { active, level, go } = useHashState();
  const Component = active.component;
  const surface = surfaceOf(level);

  return (
    <div data-surface="ground" data-corner="0" className="flex h-dvh gap-8 p-8">
      <main data-surface={surface} data-corner="1" className="flex min-w-0 flex-1 flex-col p-8">
        {/* Both sized to their content, so the column's own space is the column under the pointer. */}
        <div className="flex items-center gap-2 self-end">
          <span data-text="muted" className="mr-1">
            {surface}
          </span>
          <LevelButton label="Lower the column" disabled={level <= -MAX_LEVEL} onClick={() => go({ level: level - 1 })}>
            <Minus className="size-4" />
          </LevelButton>
          <span className="w-6 text-center tabular-nums">{level > 0 ? `+${level}` : level}</span>
          <LevelButton label="Raise the column" disabled={level >= MAX_LEVEL} onClick={() => go({ level: level + 1 })}>
            <Plus className="size-4" />
          </LevelButton>
        </div>
        <div className="m-auto">
          <Component />
        </div>
      </main>

      <aside data-surface="flat" data-corner="1" className="flex w-full max-w-[280px] flex-col gap-0.5 p-3">
        {PAGES.map((entry) => (
          <button
            key={entry.id}
            onClick={() => go({ id: entry.id })}
            data-response="hover press"
            data-corner="concentric"
            data-text="muted"
            aria-current={entry === active ? "page" : undefined}
            // At rest a muted ghost; the current page a raised surface in full ink.
            className="flex h-(--density-control) items-center px-(--density-inset) text-left hover:text-body aria-[current=page]:surface-raised aria-[current=page]:text-body aria-[current=page]:font-medium"
          >
            {entry.label}
          </button>
        ))}
      </aside>
    </div>
  );
}

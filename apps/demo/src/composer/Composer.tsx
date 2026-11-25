import { Minus, Plus } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { cx } from "../ui";
import ComposerSlider from "./Slider";
import ComposerSwitch from "./Switch";

const COMPONENTS = [
  { id: "slider", label: "Slider", component: ComposerSlider },
  { id: "switch", label: "Switch", component: ComposerSwitch },
];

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
  const active = COMPONENTS.find((entry) => entry.id === id) ?? COMPONENTS[0];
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
      data-response="hover click"
      data-corner="concentric"
      className="grid size-8 place-items-center outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:opacity-50"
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
    <div data-surface="ground" data-corner="0" data-text="label" className="flex h-dvh gap-8 p-8">
      <main data-surface={surface} data-corner="1" className="flex min-w-0 flex-1 flex-col p-8">
        {/* Both sized to their content, so the column's own space is the column under the pointer. */}
        <div className="flex items-center gap-2 self-end">
          <span data-text="label muted" className="mr-1">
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
        {COMPONENTS.map((entry) => (
          <button
            key={entry.id}
            onClick={() => go({ id: entry.id })}
            data-surface={entry === active ? "raised" : undefined}
            data-response={entry === active ? "hover click" : undefined}
            data-corner="concentric"
            data-text={entry === active ? "label" : "label muted"}
            aria-current={entry === active ? "page" : undefined}
            className={cx(
              "flex h-8 items-center px-2.5 text-left",
              entry === active ? "font-medium" : "hover:bg-ink/5 hover:text-ink",
            )}
          >
            {entry.label}
          </button>
        ))}
      </aside>
    </div>
  );
}

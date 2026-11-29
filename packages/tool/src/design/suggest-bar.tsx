// Suggestion mode's review bar, under the drawer's header: while the agent
// works, then to walk through its suggestions and accept or reject them.

import { ChevronLeft, ChevronRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { cx, iconButtonClass, primaryButton, secondaryButton } from "surfacent-ui";

/** Asking for suggestions: reading the page, waiting for an agent, an agent working on them. */
export type SuggestState = "idle" | "scanning" | "waiting" | "taken";

export function SuggestBar({
  state,
  count,
  index,
  agentListening,
  notice,
  showOriginal,
  onPrevious,
  onNext,
  onToggleOriginal,
  onAcceptAll,
  onRejectAll,
  onStop,
}: {
  state: SuggestState;
  /** Suggestions waiting for the person. */
  count: number;
  /** The one being reviewed, from 0. */
  index: number;
  agentListening: boolean;
  /** A short message when there's nothing to review, e.g. nothing left to suggest. */
  notice: string | null;
  showOriginal: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onToggleOriginal: () => void;
  onAcceptAll: () => void;
  onRejectAll: () => void;
  onStop: () => void;
}) {
  if (state === "idle" && !count && !notice) return null;
  const working =
    state === "scanning"
      ? { title: "Reading the page", detail: "Finding the elements an intent would fit." }
      : state === "taken" || agentListening
        ? { title: "The agent is on it", detail: "Its suggestions show on the page as they come." }
        : { title: "Waiting for an agent", detail: <>Ask yours to listen: <code className="font-mono text-chrome-soft">surfacent_listen</code></> };
  return (
    <div data-feedback-toolbar className="mx-3 mb-1.5 rounded-[10px] bg-chrome-control font-chrome text-ag-sm text-chrome-soft">
      {state !== "idle" ? (
        <div className="flex items-center gap-2.5 py-2 pr-2 pl-3">
          <LoaderCircle aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="size-4 shrink-0 animate-spin text-chrome-accent" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5" role="status">
            <span className="font-medium text-chrome-text">{working.title}</span>
            <span className="text-ag-xs text-chrome-muted">{working.detail}</span>
          </span>
          <button type="button" className={cx(secondaryButton, "shrink-0")} onClick={onStop}>
            Stop
          </button>
        </div>
      ) : count ? (
        <div className="flex flex-col gap-1.5 p-1.5">
          <div className="flex items-center gap-0.5">
            <button type="button" aria-label="Previous suggestion" className={iconButtonClass} onClick={onPrevious}>
              <ChevronLeft aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="size-4" />
            </button>
            <span className="px-1 font-medium whitespace-nowrap text-chrome-text tabular-nums" role="status">
              {index + 1} of {count} {count === 1 ? "suggestion" : "suggestions"}
            </span>
            <button type="button" aria-label="Next suggestion" className={iconButtonClass} onClick={onNext}>
              <ChevronRight aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="size-4" />
            </button>
            <button
              type="button"
              aria-pressed={showOriginal}
              title="Show the page without the suggestions"
              className={cx(secondaryButton, "ml-auto")}
              onClick={onToggleOriginal}
            >
              {showOriginal ? (
                <EyeOff aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="size-3.5" />
              ) : (
                <Eye aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="size-3.5" />
              )}
              Before
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" className={secondaryButton} onClick={onRejectAll}>
              Reject all
            </button>
            <button type="button" className={primaryButton} onClick={onAcceptAll}>
              Accept all
            </button>
          </div>
        </div>
      ) : (
        <p className="m-0 px-3 py-2.5" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}

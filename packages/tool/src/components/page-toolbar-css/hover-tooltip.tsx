import { CircleAlert } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import type { IntentAttribute } from "../../design/aspects";
import styles from "./styles.module.scss";

type HoverTooltipProps = {
  x: number;
  y: number;
  intents: IntentAttribute[];
  /** What the build didn't see on the element (the page's marks), each behind a red (!). */
  notes: string[];
};

/** The hovered element's surfacent attributes, prefixed tokens included, above the pointer, as code; then what's wrong with them. */
export function HoverTooltip({ x, y, intents, notes }: HoverTooltipProps) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const tooltip = ref.current;
    if (!tooltip) return;
    const position = () => {
      // Layout dimensions exclude the entrance transform, so the settled label
      // fits too. Do not guess its width from the pointer or the attributes.
      const width = tooltip.offsetWidth;
      const height = tooltip.offsetHeight;
      tooltip.style.left = `${Math.max(8, Math.min(x, window.innerWidth - width - 8))}px`;
      const preferredTop = y - height - 8;
      tooltip.style.top = `${Math.max(8, Math.min(preferredTop, window.innerHeight - height - 8))}px`;
    };
    position();
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [x, y, intents, notes]);

  return (
    <div ref={ref} className={`${styles.hoverTooltip} ${styles.enter} font-mono`}>
      {intents.map(({ name, value }) => (
        // The whole value, read to the end: it wraps between tokens, the lines after the first indented under it.
        <div key={name} className="whitespace-normal pl-[2ch] -indent-[2ch] wrap-anywhere">
          <span className="text-chrome-code-key">{name}</span>
          <span className="text-chrome-soft">="{value}"</span>
        </div>
      ))}
      {notes.length > 0 && (
        <div className="mt-1.5 grid gap-1.5 border-t border-chrome-divider pt-1.5 font-chrome text-ag-xs font-light whitespace-normal text-chrome-soft">
          {notes.map((note) => (
            <p key={note} className="m-0 flex gap-1.5">
              <CircleAlert aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="mt-px size-3.5 shrink-0 text-chrome-red" />
              <span className="min-w-0">{note}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

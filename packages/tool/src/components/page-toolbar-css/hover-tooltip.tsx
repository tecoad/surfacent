import { useLayoutEffect, useRef } from "react";
import type { IntentAttribute } from "../../design/aspects";
import styles from "./styles.module.scss";

type HoverTooltipProps = {
  x: number;
  y: number;
  intents: IntentAttribute[];
};

/** The hovered element's surfacent attributes and state classes, above the pointer, as code. */
export function HoverTooltip({ x, y, intents }: HoverTooltipProps) {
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
  }, [x, y, intents]);

  return (
    <div ref={ref} className={`${styles.hoverTooltip} ${styles.enter} font-mono`}>
      {intents.map(({ name, value }) => (
        <div key={name} className="truncate">
          <span className="text-chrome-code-key">{name}</span>
          {value !== undefined && <span className="text-chrome-soft">="{value}"</span>}
        </div>
      ))}
    </div>
  );
}

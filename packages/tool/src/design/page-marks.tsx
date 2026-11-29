import { CircleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { viewportRect } from "../utils/frame-dom";
import { watchPage } from "./page-check";

/** The same elements, in the same order. */
function same(one: readonly Element[], other: readonly Element[]): boolean {
  return one.length === other.length && one.every((element, index) => element === other[index]);
}

/**
 * While the toolbar is open, a red outline and (!) on each element the lint
 * would have a problem with, errors and warnings (./page-check): hovering the
 * element says why, in its label. The marks follow the elements as the page scrolls, resizes
 * and changes, and never take the pointer.
 */
export function PageMarks() {
  const [flagged, setFlagged] = useState<readonly Element[]>([]);
  // Counts each time the marks go where the elements are now.
  const [, setPlaced] = useState(0);

  useEffect(
    () =>
      watchPage(document, (found) => {
        const next = [...found.keys()];
        setFlagged((current) => (same(current, next) ? current : next));
        setPlaced((count) => count + 1);
      }),
    [],
  );

  useEffect(() => {
    if (!flagged.length) return;
    let frame = 0;
    const place = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        setPlaced((count) => count + 1);
      });
    };
    window.addEventListener("scroll", place, { capture: true, passive: true });
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
    };
  }, [flagged]);

  if (!flagged.length) return null;
  return (
    <div aria-hidden="true" data-feedback-toolbar="" className="pointer-events-none fixed inset-0 z-99996">
      {flagged.map((element, index) => {
        const box = viewportRect(element);
        const shown = (box.width || box.height) && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth;
        if (!shown) return null;
        return (
          <div
            key={index}
            className="absolute rounded-[4px] border border-chrome-red/70"
            style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
          >
            <span className="absolute -top-2 -right-2 grid size-4 place-items-center rounded-full bg-chrome-surface text-chrome-red shadow-[0_1px_3px_rgb(0_0_0/0.35)]">
              <CircleAlert absoluteStrokeWidth strokeWidth={1.5} className="size-3.5" />
            </span>
          </div>
        );
      })}
    </div>
  );
}

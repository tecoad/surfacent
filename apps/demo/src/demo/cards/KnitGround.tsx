import { useEffect, useRef } from "react";
import { knit } from "./knit";

/** A card's ground: wool in the accent, with snow falling on it (knit.ts). The card is `relative isolate overflow-hidden`. It's paint, so it goes with the paint (Wireframe, Anatomy). */
export function KnitGround() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => knit(canvas.current!), []);
  return (
    <div aria-hidden="true" data-surface="flat" data-color="accent" className="pointer-events-none absolute inset-0 -z-1">
      <canvas ref={canvas} className="size-full opacity-(--config-paint)" />
    </div>
  );
}

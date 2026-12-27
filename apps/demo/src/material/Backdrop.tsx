import { useEffect, useRef } from "react";
import { knit } from "../demo/cards/knit";
import { chart } from "./contours";
import type { BackdropName } from "./levels";

const DRAW = { chart, knit };
const WORDS =
  "Light that reaches a surface stops there or goes through. What goes through comes out softer the further it has to travel, and the edge it leaves by sends it aside. None of that may cost a word of what is written on top. ".repeat(12);

/** What's behind the surfaces of a stage: a chart or a knit in the accent, or a page of text. */
export default function Backdrop({ name }: { name: BackdropName }) {
  if (name !== "text") return <Drawn key={name} draw={DRAW[name]} />;
  return (
    <div aria-hidden="true" data-surface="flat" data-corner="concentric" className="absolute inset-0 -z-1 p-3">
      <div className="h-full overflow-hidden text-justify leading-6 font-medium">{WORDS}</div>
    </div>
  );
}

function Drawn({ draw }: { draw: (canvas: HTMLCanvasElement) => () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => draw(canvas.current!), [draw]);
  return (
    <div aria-hidden="true" data-surface="flat" data-color="accent" data-corner="concentric" className="absolute inset-0 -z-1 overflow-hidden">
      <canvas ref={canvas} className="size-full" />
    </div>
  );
}

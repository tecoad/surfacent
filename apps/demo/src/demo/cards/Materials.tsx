import { KnitGround } from "./KnitGround";
import { Card } from "./parts";

const SHEET = "flex min-h-28 flex-col justify-end p-4 text-left";

// Every material side by side over the same thing, so what tells them apart
// shows: the holiday knit of Polymarket's sign-in dialog, whose stitches say
// how much each blurs, whose snow keeps moving behind it, and whose rows bend
// at the edges of what bends. They answer the pointer with the same two moves,
// each as what it's made of does: further from the knit it blurs and bends it
// more, closer less. Nothing is written on the knit itself: a sheet keeps its
// text legible over anything, and the knit's shade is no surface's.
export default function Materials() {
  return (
    <Card className="relative isolate grid grid-cols-2 gap-4 overflow-hidden p-5">
      <KnitGround />
      <h2 className="sr-only">Materials</h2>
      <button type="button" data-part="Button" data-blank data-surface="raised hover:up active:down" data-corner="concentric" className={SHEET}>
        <Words name="Solid" detail="Hides it" />
      </button>
      <button type="button" data-part="Button" data-blank data-surface="raised hover:up active:down" data-material="glass" data-corner="concentric" className={SHEET}>
        <Words name="Glass" detail="Blurs it" />
      </button>
      <button type="button" data-part="Button" data-blank data-surface="raised hover:up active:down" data-material="liquid" data-corner="concentric" className={SHEET}>
        <Words name="Liquid" detail="Bends it" />
      </button>
      <button type="button" data-part="Button" data-blank data-surface="raised hover:up active:down" data-material="ice" data-corner="concentric" className={SHEET}>
        <Words name="Ice" detail="Lets it through" />
      </button>
    </Card>
  );
}

/** A material's name, and what it does with what's behind it. */
function Words({ name, detail }: { name: string; detail: string }) {
  return (
    <>
      <span className="font-medium">{name}</span>
      <span data-text="caption-muted">{detail}</span>
    </>
  );
}

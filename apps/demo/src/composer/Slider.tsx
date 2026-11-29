import { Slider } from "@base-ui/react/slider";

// Every part of Base UI's slider, unstyled: only layout here. The control is
// the box, the control height like a field beside it; the track and thumb are marks
// inside it, sized like an icon. The paint (surface,
// color, corners…) is set per part with the toolbar. `data-blank` outlines a
// part until it has a surface, so the empty ones can be found and picked.
export default function ComposerSlider() {
  return (
    <Slider.Root defaultValue={40} className="grid w-56 grid-cols-[1fr_auto] gap-y-2">
      <Slider.Label>Volume</Slider.Label>
      <Slider.Value data-text="muted" />
      <Slider.Control className="col-span-2 flex h-(--density-control) touch-none items-center select-none">
        <Slider.Track data-blank data-surface="sunken" className="h-1.5 w-full">
          <Slider.Indicator data-blank data-surface="raised-2 active:down data-dragging:down" />
          <Slider.Thumb data-blank data-surface="raised-3 active:down data-dragging:down" aria-label="Volume" className="size-4" />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}

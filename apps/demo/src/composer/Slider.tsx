import { Slider } from "@base-ui/react/slider";

// Every part of Base UI's slider, unstyled: only layout here. The paint (surface,
// color, corners…) is set per part with the toolbar. `data-blank` outlines a
// part until it has a surface, so the empty ones can be found and picked.
export default function ComposerSlider() {
  return (
    <Slider.Root defaultValue={40} className="grid w-72 grid-cols-[1fr_auto] gap-y-2">
      <Slider.Label>Volume</Slider.Label>
      <Slider.Value data-text="label muted" />
      <Slider.Control className="col-span-2 flex touch-none items-center py-2 select-none">
        <Slider.Track data-blank className="h-1.5 w-full">
          <Slider.Indicator data-blank />
          <Slider.Thumb data-blank aria-label="Volume" className="size-4" />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}

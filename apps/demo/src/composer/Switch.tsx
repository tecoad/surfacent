import { Switch } from "@base-ui/react/switch";

// Both parts of Base UI's switch, unstyled: only layout and the thumb's travel.
// The row is the box (the control height); the switch is a mark in it, and its thumb
// fills it (h-full), so the switch's padding sets the thumb's size. Once the
// switch has a surface, checked makes it the accent (data-color="data-checked:accent").
// The paint is set per part with the toolbar (see Slider.tsx for `data-blank`).
export default function ComposerSwitch() {
  return (
    <label className="flex h-(--density-control) items-center gap-3">
      <Switch.Root data-blank data-surface="sunken data-checked:raised" data-color="data-checked:accent" data-corner="0 data-checked:1.25" defaultChecked className="flex h-6 w-10 shrink-0 p-0.5">
        <Switch.Thumb data-blank className="aspect-square h-full transition-[translate] duration-150 data-checked:translate-x-4" />
      </Switch.Root>
      Notifications
    </label>
  );
}

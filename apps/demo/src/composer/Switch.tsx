import { Switch } from "@base-ui/react/switch";

// Both parts of Base UI's switch, unstyled: only layout and the thumb's travel.
// The paint is set per part with the toolbar (see Slider.tsx for `data-blank`).
export default function ComposerSwitch() {
  return (
    <label className="flex items-center gap-3">
      <Switch.Root data-blank defaultChecked className="flex h-6 w-10 shrink-0 p-0.5">
        <Switch.Thumb data-blank className="size-5 transition-[translate] duration-150 data-checked:translate-x-4" />
      </Switch.Root>
      Notifications
    </label>
  );
}

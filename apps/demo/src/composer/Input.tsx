import { Field } from "@base-ui/react/field";

// Base UI's field around an input, unstyled: Root, Label and Control (the
// input). The control is a box, the control height like every control. The paint is
// set per part with the toolbar (see Slider.tsx for `data-blank`).
export default function ComposerInput() {
  return (
    <Field.Root className="grid min-w-0 gap-2">
      <Field.Label>Name</Field.Label>
      <Field.Control data-blank placeholder="Your name" className="h-(--density-control) min-w-0 px-(--density-inset)" />
    </Field.Root>
  );
}

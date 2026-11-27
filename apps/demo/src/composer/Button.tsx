import { Button } from "@base-ui/react/button";
import { Plus } from "lucide-react";

// Base UI's button, unstyled: one part, the control height like every control, and an
// icon in it, a mark sized like the text. The paint is set with the toolbar
// (see Slider.tsx for `data-blank`).
export default function ComposerButton() {
  return (
    <Button data-blank className="flex h-(--density-control) items-center gap-2 px-(--density-inset)">
      <Plus aria-hidden="true" className="size-4" />
      New project
    </Button>
  );
}

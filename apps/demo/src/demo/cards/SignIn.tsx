import { Box, X } from "lucide-react";
import type { ReactNode } from "react";
import { signIn } from "../data";
import { AppleMark, GoogleMark } from "./marks";
import { Badge, Button, Card, IconButton, MenuLink } from "./parts";

/** Each provider's mark, in its button's ink. */
const MARKS: Record<string, ReactNode> = { google: <GoogleMark className="size-4" />, apple: <AppleMark className="size-4" /> };

// Print 5, Polymarket's sign-in dialog with this week's headline, its sizes
// as the production one: a 32px ghost close in its corner, tight and
// rounded on its own; the app's icon on a raised accent tile, rounded like
// an app's; the headline at a figure's size; a button per provider with its
// mark, loose like Polymarket's 48px buttons, rounded on their own and
// outlined, with "Last used" on the one used last; and the legal line, whose
// link opens a menu of the documents.
export default function SignIn() {
  return (
    <Card part="Dialog" className="relative flex flex-col items-center gap-6 px-6 pt-10 pb-7 text-center">
      <div data-density="tight" className="absolute top-4 right-4">
        <IconButton label="Close" variant="ghost" corner="0.5">
          <X aria-hidden="true" className="size-5" />
        </IconButton>
      </div>
      <div className="flex flex-col items-center gap-4">
        <span data-blank data-surface="raised" data-color="accent" data-corner="1" className="grid size-16 place-items-center">
          <Box aria-hidden="true" className="size-8" />
        </span>
        <h2 data-text="figure" className="whitespace-pre-line">
          {signIn.headline}
        </h2>
      </div>
      <div data-density="loose" className="flex w-full flex-col gap-1.5">
        {signIn.providers.map((provider) => (
          <div key={provider.id} className="relative">
            <Button corner="0.75" className="w-full font-medium">
              {MARKS[provider.id]}
              {provider.label}
            </Button>
            {provider.id === signIn.lastUsed && (
              <span data-density="tight" className="absolute -top-3 right-3">
                <Badge>Last used</Badge>
              </span>
            )}
          </div>
        ))}
      </div>
      <p data-text="caption-muted" className="max-w-80 text-balance">
        {signIn.legal.text} <MenuLink items={signIn.legal.documents}>{signIn.legal.link}</MenuLink>
      </p>
    </Card>
  );
}

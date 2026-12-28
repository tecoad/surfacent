import { X } from "lucide-react";
import type { ReactNode } from "react";
import { signIn } from "../data";
import { KnitGround } from "./KnitGround";
import { AppleMark, GoogleMark, PolymarketMark } from "./marks";
import { Badge, Button, Card, IconButton, MenuLink } from "./parts";

/** Each provider's mark, in its button's ink. */
const MARKS: Record<string, ReactNode> = { google: <GoogleMark className="size-4" />, apple: <AppleMark className="size-4" /> };

/** What's written on the wool itself, which is dark at any dimmer, so its ink isn't a surface's: white, as Polymarket's is, and the page's where there's no paint. */
const ON_KNIT = "text-[color-mix(in_oklab,white_calc(var(--config-paint)*100%),currentColor)]";

// Print 5, Polymarket's sign-in dialog with this week's headline, on its
// holiday knit: a close button in its corner and the app's icon, Polymarket's
// mark on a raised accent tile; the headline in the condensed face; a button
// per provider with its mark, loose like Polymarket's 48px buttons, with "Last
// used" on the one used last; and the legal line, whose link opens a menu of
// the documents.
export default function SignIn() {
  return (
    <Card part="Dialog" className="relative isolate flex flex-col items-center gap-8 overflow-hidden p-3 pt-10 text-center">
      <KnitGround />
      {/* Darker towards what's written, as Polymarket's is. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-1 bg-linear-to-b from-[transparent] to-[rgb(0_0_0/0.6)] opacity-(--config-paint)" />
      <div data-density="tight" className="absolute top-3 right-3">
        <IconButton label="Close" variant="raised" material="glass" corner="pill">
          <X aria-hidden="true" className="size-5" />
        </IconButton>
      </div>
      <span data-blank data-surface="raised" data-color="accent" data-corner="1" className="grid size-16 place-items-center">
        <PolymarketMark className="size-9" />
      </span>
      <div className="flex w-full flex-col items-center gap-5">
        <h2 data-text="figure">
          <span className={`condensed whitespace-pre-line ${ON_KNIT}`}>{signIn.headline}</span>
        </h2>
        <div data-density="loose" className="flex w-full flex-col gap-1.5">
          {signIn.providers.map((provider) => (
            <div key={provider.id} className="relative">
              <Button variant="raised" material="liquid" corner="1" className="w-full font-medium">
                {MARKS[provider.id]}
                {provider.label}
              </Button>
              {provider.id === signIn.lastUsed && (
                <span data-density="tight" className="absolute -top-3 right-3">
                  <Badge surface="raised">Last used</Badge>
                </span>
              )}
            </div>
          ))}
        </div>
        <p data-text="caption" className="max-w-80 text-balance">
          <span className={ON_KNIT}>
            {signIn.legal.text} <MenuLink items={signIn.legal.documents}>{signIn.legal.link}</MenuLink>
          </span>
        </p>
      </div>
    </Card>
  );
}

import { Box, X } from "lucide-react";
import { signIn } from "../data";
import { Avatar, Button, IconButton } from "./parts";

// Print 5, the sign-in dialog in this week's skin: the app's icon, the headline,
// a button per provider (each with its logo's slot) and the legal line, whose
// link opens a menu of the documents.
export default function SignIn() {
  return (
    <article data-part="Dialog" data-blank className="relative flex flex-col items-center gap-5 px-6 pt-10 pb-6 text-center">
      <div className="absolute top-3 right-3">
        <IconButton label="Close">
          <X aria-hidden="true" className="size-4" />
        </IconButton>
      </div>
      <Avatar className="size-14">
        <Box aria-hidden="true" className="size-6" />
      </Avatar>
      <h3 data-text="title" className="whitespace-pre-line">
        {signIn.headline}
      </h3>
      <div className="flex w-full flex-col gap-2">
        {signIn.providers.map((provider) => (
          <Button key={provider.id} className="w-full">
            <span data-blank aria-hidden="true" className="size-4 shrink-0" />
            {provider.label}
          </Button>
        ))}
      </div>
      <p data-text="caption-muted" className="mt-auto text-balance">
        {signIn.legal.text}{" "}
        <button type="button" aria-haspopup="menu" data-part="Menu" className="underline underline-offset-2">
          {signIn.legal.link}
        </button>
      </p>
    </article>
  );
}

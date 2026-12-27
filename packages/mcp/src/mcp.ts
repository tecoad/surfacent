// The MCP side, for coding agents: surfacent_* tools over the annotations the
// toolbar sends. Each annotation names one element (its source location) and
// the intents to set on it; surfacent_guide explains what the intents mean.

import { agentGuide, PHILOSOPHY, suggestGuide } from "surfacent-core";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Api } from "./api.ts";
import { NAME, VERSION } from "./http.ts";
import type { Annotation, SuggestionRequest } from "./types.ts";
import { listenForWork } from "./listen.ts";

const APPLYING = `How to apply an annotation:

- It names one element: \`sourceFile\` is path:line:column of its JSX, \`elementPath\` its CSS path in the page, \`cssClasses\` its classes now.
- \`intents\` are the data attributes to set on it, by aspect, each with its whole value, which replaces what the attribute holds now: { "surface": "raised hover:up active:down" } means data-surface="raised hover:up active:down"; null removes the attribute. Write each value as given, as a literal string: suffixes after a hyphen (raised-2, caption-muted), prefixes before a colon (md:sunken, aria-selected:raised). \`instruction\` says the same in words and lists the classes each aspect now owns there: the attribute wins over them whatever their variant, so remove them.
- \`notes\` are what the CSS can't see around the element (a rounded parent that isn't a shape, a padded wrapper, padding set outside Tailwind classes): fix those too.
- Keep layout and spacing, radius unless it sets data-corner, a blur of what's behind (backdrop-blur-md) unless it sets data-material, and text sizes unless it sets data-text. data-surface owns the fill, ink, line and shadow, and data-text the ink, so a brand or status color class on an element that gets one of them does nothing there (bg-indigo-600, text-white): the instruction lists it with the rest, so remove it; a color the element keeps is data-color on the same element, which the note sets when the person picks one. Remove fixed neutral colors inside it: borders and dividers keep only their width (border, divide-y), since the surface paints lines, and secondary text becomes data-text="muted" or "faint".
- A surface owns box-shadow whole: a ring on it (ring-2, focus-visible:ring-2) doesn't show, so a focus or selection ring there becomes an outline (focus-visible:outline-2), which takes the accent by itself. The attributes ease what they paint on their element, and a transition class takes that away. The ones the note takes over go, with the duration-*, ease-* and delay-* classes that time them, and the instruction lists them too: transition and transition-all, transition-colors where it sets data-surface, data-color or data-text, transition-shadow where it sets data-surface, and a transition-[…] of only what they paint. A transition class that stays gets a line in the instruction saying the attributes' changes don't ease while it's there: transition-colors where the note sets data-corner but none of those three, transition-shadow where it sets data-color, data-text or data-corner without data-surface, a transition-[…] that lists anything else, transition-none, and a transition-transform or transition-opacity while the element animates a transform or opacity.
- Never choose a height: controls take h-(--density-control) (size-(--density-control) when square, px-(--density-inset) inside), parts that divide a control take h-full, and marks inside a control (a slider's track, a checkbox) are sized like an icon.
- States, interaction and breakpoints are Tailwind prefixes inside the same attribute, never a class or a value a condition picks (a lint error): data-surface="flat aria-selected:raised", data-color="data-checked:accent", data-text="caption-muted aria-selected:caption", data-corner="0 md:1". Prefer moves for interaction, in data-surface, always behind a prefix: hover:up active:down on what people point at or press, focus:up on a field, focus-within:up on a field's wrapper, data-dragging:down on a slider's thumb. A position behind hover: replaces the position instead, measured from the parent with no move: data-surface="flat hover:sunken" is sunken on hover.
- Then call surfacent_resolve with a one-line summary: the toolbar removes the note's marker. A note that only asks a question: answer it in your reply to the user, then resolve it with a short summary of the answer. A note you won't do: surfacent_dismiss with the reason.`;

/** A suggestion request as the agent gets it: the page and its candidates, by id. */
function suggestionRequest(request: SuggestionRequest) {
  return { requestId: request.id, url: request.url, candidates: request.candidates.map(({ x: _x, y: _y, isFixed: _f, boundingBox: _b, ...candidate }) => candidate) };
}

const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
});

/** What an agent needs of an annotation, with the instruction under its own name. */
function brief(annotation: Annotation) {
  return {
    id: annotation.id,
    status: annotation.status,
    url: annotation.url,
    element: annotation.element,
    elementPath: annotation.elementPath,
    sourceFile: annotation.sourceFile,
    cssClasses: annotation.cssClasses,
    nearbyText: annotation.nearbyText,
    intents: annotation.intents,
    notes: annotation.notes,
    instruction: annotation.comment,
  };
}

export function createMcpServer(api: Api): McpServer {
  const server = new McpServer({ name: NAME, version: VERSION });

  server.registerTool(
    "surfacent_guide",
    {
      title: "How the intents work",
      description:
        "How each data attribute (aspect) is written (a value, its suffix after a hyphen, Tailwind prefixes for states, interaction and breakpoints), " +
        "what each value means, and how to apply an annotation to the source. Read it before applying annotations.",
    },
    async () => text(`${PHILOSOPHY}\n${agentGuide()}\n${APPLYING}`),
  );

  server.registerTool(
    "surfacent_listen",
    {
      title: "Listen",
      description:
        "Listening mode: wait for work from the toolbar and return it, at once if some is waiting, otherwise a short moment after it arrives. " +
        "While you wait here the toolbar shows you as listening, and the notes the person makes come to you. " +
        "`annotations` are notes to apply: every one returned is marked as being worked on, and the toolbar shows that on its marker. " +
        "Apply each one in the source (surfacent_guide says how), then call surfacent_resolve with a one-line summary (the marker leaves the page); " +
        "a note that only asks a question: answer it in your reply to the user and resolve it with a short summary of the answer; " +
        "a note you won't do: surfacent_dismiss with the reason. " +
        "`suggestionRequests` come from the toolbar's suggestion mode: a page's candidates, with `suggestionGuide` saying how to judge them. " +
        "Don't edit any code for them: propose intents with surfacent_suggest, and the person reviews them as previews. " +
        "Then call surfacent_listen again to keep listening. Returns { timeout: true } when nothing arrived in time.",
      inputSchema: {
        timeoutSeconds: z.number().int().min(1).max(300).optional().describe("How long to wait for the first annotation (default 120)."),
        batchWindowSeconds: z.number().int().min(1).max(60).optional().describe("How long to keep collecting after the first one arrives (default 2)."),
      },
    },
    async ({ timeoutSeconds = 120, batchWindowSeconds = 2 }, extra) => {
      const result = await listenForWork(api, { batchMs: batchWindowSeconds * 1000, timeoutMs: timeoutSeconds * 1000, signal: extra.signal });
      if ("timeout" in result) return text(result);
      return text({
        annotations: result.annotations.map(brief),
        ...(result.requests.length
          ? { suggestionRequests: result.requests.map(suggestionRequest), suggestionGuide: suggestGuide() }
          : {}),
      });
    },
  );

  server.registerTool(
    "surfacent_suggest",
    {
      title: "Suggest intents",
      description:
        "Answer a suggestion request from surfacent_listen: intents for the candidates that need them, each with a one-line reason. " +
        "Follow its suggestionGuide. The toolbar shows them as previews the person accepts or rejects; the code doesn't change. " +
        "Intents are checked as the lint checks the attribute in the source (values, suffixes, moves behind a prefix, one value per situation): " +
        "when one isn't valid nothing is saved, and the error says what to fix.",
      inputSchema: {
        requestId: z.string(),
        suggestions: z
          .array(
            z.object({
              candidateId: z.string(),
              intents: z
                .record(z.string(), z.string().nullable())
                .describe(
                  'By aspect, the attribute\'s whole value, prefixed tokens included: { "surface": "raised hover:up active:down", "text": "caption-muted aria-selected:caption" }. null removes the attribute.',
                ),
              reason: z.string().describe("What the element is, and why these intents fit it. One line."),
            }),
          )
          .describe("Only the candidates that need an intent; leave out the rest."),
      },
    },
    async ({ requestId, suggestions }) => {
      const { annotations } = await api.answerRequest(requestId, suggestions);
      return text({ suggested: annotations.length, note: "The person now sees them as previews on the page and accepts or rejects each one." });
    },
  );

  server.registerTool(
    "surfacent_resolve",
    {
      title: "Resolve",
      description: "Mark an annotation as done, with a one-line summary of the change. The toolbar drops its preview and removes its marker.",
      inputSchema: { annotationId: z.string(), summary: z.string().optional() },
    },
    async ({ annotationId, summary }) => {
      const patch: Partial<Annotation> = { status: "resolved", resolvedBy: "agent" };
      return text(brief(summary ? await api.say(annotationId, "agent", `Resolved: ${summary}`, patch) : await api.update(annotationId, patch)));
    },
  );

  server.registerTool(
    "surfacent_dismiss",
    {
      title: "Dismiss",
      description: "Close an annotation without applying it, with the reason. The toolbar removes its marker.",
      inputSchema: { annotationId: z.string(), reason: z.string() },
    },
    async ({ annotationId, reason }) =>
      text(brief(await api.say(annotationId, "agent", `Dismissed: ${reason}`, { status: "dismissed", resolvedBy: "agent" }))),
  );

  return server;
}

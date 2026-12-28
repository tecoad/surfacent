// What surfacent believes, for agents: the reason behind every intent. The
// suggestion guide and the migration prompt open with it, so an agent judges
// an element by the same ideas the aspects were built on.

/** The product's philosophy, as the opening of agent-facing guides. */
export const PHILOSOPHY = `## The idea

Surfacent styles an interface by intent, not by value. An element says what it is and how it behaves (a raised card, a sunken field, a heading, a tight toolbar) and the CSS derives its colors, radii, spacing and type from where it sits. Nothing renders a fixed color or size: a raised card inside a dialog is one step above the dialog, not the same gray as a card on the page.

- **Context over tokens.** Every intent is relative to the nearest ancestor in the same aspect. Judge an element by what it sits on and what it holds, never in isolation.
- **One physical world.** Light comes from one direction, above unless the surface-light setting turns it: what's raised catches more of it, what's sunken less, and it goes through glass, so what's behind shows. Attention brings an element closer; a press pushes it in, the same way for every element.
- **Opinions are features.** How a surface relates to what's on it, ink to its surface, a press to a hover: these are decided once, by the aspects. An element only states its role.
- **Sameness is the default; depth is a choice.** Most elements need no intent: they inherit their context. Add one only where an element has a role of its own: a new level, a color with a meaning, a text role, a region with its own density.
- **Low effort, high adaptability.** Defaults cover the common case. An intent is how an element departs from it, not something every element carries.
- **The attribute wins, and holds every situation.** What an aspect paints, no class overrides, so moving to surfacent is adding attributes. States, interaction and breakpoints live inside the attribute, with Tailwind's prefixes: \`data-surface="flat md:sunken aria-selected:raised hover:up"\`.
`;

/** How to answer a suggestion request: which intents to propose for the candidates on a page. */
const HOW_TO_SUGGEST = `## How to suggest

You get candidates from one page: elements that still carry classes an aspect replaces, and interactive elements that don't move. Each comes with its tag, role, text, classes, computed styles, size, source location and what it sits in: the intents its ancestors already have and the candidate that contains it. Decide each one's role from all of that, the way a designer would read the page.

- Propose only what the element needs. Leave out an aspect when the context already gives the right result, and leave out a candidate that needs nothing: an empty answer for it is a good answer.
- surface: judge the position relative to what it sits on, not to the page. A card on the page is raised, a field inside it sunken, a row inside a list flat or nothing.
- surface moves: add them to what people point at or press, after the position. Buttons usually take "hover:up active:down" ("raised hover:up active:down" when filled, the moves alone when ghost), fields "sunken focus:up", clickable cards and rows "hover:up".
- states: a value that changes with a state or a breakpoint is a prefix in the same attribute ("caption-muted aria-selected:caption", "flat md:sunken"), never two suggestions.
- text: pick the role by what the text is, then its ink (-muted, -faint) by how much it should stand out: "caption-muted", or "muted" alone to keep the role around it.
- density: set it on regions (a toolbar, a sidebar, a form), never on each control inside them.
- color: only for meaning: the accent for the main action, hues for status. Never decoration.
- material: glass only on what floats over content that moves or shows under it (a sticky header, a toolbar over a map or a photo, a menu), liquid on a few controls over a picture or a video, beside its position. Never on a card on a plain page, where nothing shows through.
- corner: concentric on a shape inside a rounded one (a button in a card, a field, a tab in its list), a radius of its own only where a shape starts a tree (a card on the page, a dialog). An element without data-corner has no radius from surfacent.
- Keep each reason to one line: what the element is, and why these intents fit it.

Answer with surfacent_suggest: the request's id and, for each candidate you keep, { candidateId, intents: { <aspect>: <the attribute's whole value> }, reason }. Nothing changes in the code: the person sees your suggestions as previews on the page, and accepts or rejects each one.
`;

export function howToSuggest(): string {
  return HOW_TO_SUGGEST;
}

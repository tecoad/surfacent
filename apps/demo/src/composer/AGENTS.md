# The composer: adding a component

The composer (`/composer`, this folder) builds components from Base UI's unstyled parts and paints them with the toolbar, one intent at a time. `Composer.tsx` is the page around them; its left column's level is in the hash (`#/<component>/<level>`). Follow these steps every time you add a component, and update this file in the same change whenever the way the composer works changes.

## Adding a component

1. **One file, `<Name>.tsx`, whose default export is `Composer<Name>`**, made of Base UI's parts for it, unstyled, from `@base-ui/react/<part>`. Add that import path to `optimizeDeps.include` in `apps/demo/vite.config.ts`, next to the others.
2. **Only layout in classes**: flex, grid, gaps, padding, widths, and the travel of a part that moves. No paint, rings or transitions of paint: surface, color, corners and text are attributes, set per part with the toolbar (`data-surface`, `data-color`, `data-corner`, `data-density`, `data-text`; every value is in `packages/core/src/aspects/AGENTS.md`), and each part eases what its own attributes paint. A part's travel takes a transition of its own (`transition-[translate] duration-150` on the switch's thumb), which replaces the attributes' easing on that part: its paint changes at once. A focus ring is `focus-visible:outline-2`, which takes the accent: a ring doesn't show on a surface.
3. **`data-blank` on every part that will take a paint** (the box, a track, a thumb, an indicator). It outlines the part, dashed in faint ink, until the part has a `data-surface`, so the empty parts can be found and picked. Keep it once the part is painted: it stops showing by itself. Text and icons don't get it. It's the composer's own helper (`composer.css`), not part of surfacent's API.
4. **Heights come from the model, never chosen**:
   - the control's box is `h-(--density-control)`, or `size-(--density-control)` when square, with `px-(--density-inset)` inside;
   - a part that divides the box fills it: `h-full` (the switch's thumb, so the switch's padding sets its size);
   - a mark inside the box (a track, a thumb, a switch, an icon) is sized like an icon (`size-4`, `h-6 w-10`), or a fraction of it for a track (`h-1.5`).
5. **Text by role**: interface text needs no attribute (`<body>` has `body`); a secondary label is `data-text="muted"`, which keeps the role around it.
6. **States are prefixes inside the attribute**, on the part they paint, from the start: a switch that's on is `data-color="data-checked:accent"`. Never a value a condition picks (`data-surface={on ? "raised" : undefined}` is a lint error), and never a class: surfacent has none.
7. **A comment at the top** names the parts: which is the box, which fill it and which are marks, like the other files.
8. **Register it** in `COMPONENTS` in `Composer.tsx` (`{ id, label, component }`). It gets its own page (`/composer/#/<id>`) and joins the All page, once in the row and once in the column. In the row each component ends with its control box, so their bottoms line up.

Then run `npm run typecheck`, `npm run lint`, `npm run knip` and `node packages/mcp/src/cli.ts lint apps/demo` (every attribute; the dev server prints the same in the terminal), and check `/composer/#/<id>` and `/composer/#/all` in the browser: every paintable part outlined, every box at the control height.

## Writing the attributes

- One word per situation, its suffix after a hyphen: `raised-2`, `red-tint`, `caption-muted`. An ink alone keeps the role around it: `data-text="muted"`.
- States, breakpoints and interaction are Tailwind prefixes inside the attribute.
  - The current page in a menu: `data-surface="hover:up active:down aria-[current=page]:raised"`, `data-text="muted hover:body aria-[current=page]:body"`.
  - Base UI's state attributes are prefixes like any other: `data-checked:`, `data-pressed:`, `data-highlighted:`, `data-popup-open:`, `data-dragging:`.
- Interaction is a move of the surface (there is no `data-response`): `up` and `down`, always after a prefix, from wherever the part is.
  - A button: `hover:up active:down`. Without a position (`data-surface="hover:up active:down"`) it's a ghost: no paint until it moves.
  - A field: `focus:up`; a wrapper around an input: `focus-within:up`.
  - A part that's dragged, a slider's thumb and indicator: `active:down data-dragging:down`, so it stays pressed while dragged off it.
  - Prefer moves for interaction: a position behind `hover:` or `active:` replaces the position, measured from the parent with no move (`flat hover:sunken` is sunken on hover), while `up` and `down` move the part from wherever it is.

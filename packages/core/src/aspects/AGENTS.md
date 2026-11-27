# surfacent's API: the mental model and every name

Everything an app can use, with every value. The aspects in this folder define it; this document is how people and agents learn it.

**Keep it exact.** Whenever you add, rename or remove an attribute, a value, a modifier, a class, a public variable, a configuration variable or a setting, or change how one of them works, update this document in the same change: the mental model when a rule changes, the tables always, every value spelled out (no "…", no ranges of names). `packages/core/test/inventory.test.ts` fails when something the registry defines is missing here, when something listed here is gone, or when a name breaks the taxonomy below. A `/docs` page will document the same and must follow it too; it doesn't exist yet.

## The mental model

surfacent controls visual consistency globally. Elements state intents; the plugin derives every color, radius, size and shadow from a few settings, relative to where each element sits. Everything it adds is named by its aspect (surface, color, response, corner, density, text), in three forms, and the shape of a name says what it's for:

| Form | For | Example |
| --- | --- | --- |
| `data-<aspect>="<value>"` | What the element is, at rest | `data-surface="flat"` |
| `<aspect>-<value>` | The same value under any Tailwind variant: a state, a breakpoint | `aria-selected:surface-raised`, `md:density-loose` |
| `--<aspect>-<name>` | A value a component reads, with Tailwind's `(--var)` | `h-(--density-control)` |

Two more shapes exist, and a component never writes them:

- `--config-<aspect>-<name>` is page configuration: the settings (the `@plugin` options, without the prefix, which the toolbar edits), the dimmer on `<html>`, and `--config-strict`.
- `--_<aspect>-<name>` is internal: never read or write it, it can change.

The rules:

- **A class is the attribute's value as a name**, its modifier included: `data-surface="raised 2"` is `surface-raised-2`, `data-color="red tint"` is `color-red-tint`. It's the whole value, so it replaces what the attribute says: `surface-raised` is one step even where the attribute is `raised 2`, and `text-caption` is full ink even where the attribute is `caption muted`. The one exception follows the attribute: `text-muted` and `text-faint` change only the ink and keep the role, as `data-text="muted"` does.
- **States belong to Tailwind.** Any variant switches a value (`aria-checked:`, `data-highlighted:`, `aria-[current=page]:`, `group-hover:`, `md:`), so a new state needs nothing new. Never switch an intent with a conditional attribute in JSX.
- **Interaction belongs to `data-response`.** It moves an element from wherever it rests, a fraction of a step that Rise and Press tune for the whole app, so it still answers in any state: a selected tab rises on hover too. Never switch a surface under `hover:`, `active:` or `focus:`.
- **A class changes the value of an attribute the element has.** Surface, response, corner and density classes need their attribute on the element (`data-surface` or `data-response` for the first two), because that's what ties it to its parent. Color and text classes work without one.
- **What a surface or a color already paints, nobody writes.** No class or variable exposes fills, inks, lines or shadows: see "Painted for you".

## Painted for you

Nothing to write for these:

- The fill, ink (text color) and shadow of every surface, and of `<body>`, which is the ground.
- Lines: `border` and `divide-y` without a color class draw the hairline of the surface they're on.
- Placeholders take its faint ink.
- Native checkboxes, radios and ranges take the accent (`accent-color`), and so do outlines: focus and selection rings are `outline-2`, with no color class.
- `<body>` has the `body` text role: interface text needs no attribute.
- Anything painted with a color that isn't a surface (a chart mark, an icon) takes `data-color` on it, which sets its text color, and paints with `currentColor`: `bg-current`, `fill-current`, `stroke-current`.

## Attributes

| Attribute | Values | Modifiers |
| --- | --- | --- |
| `data-surface` | `raised`, `flat`, `sunken`, `ground` | Steps `2`, `3`, only with `raised` and `sunken`: `data-surface="raised 2"` |
| `data-color` | `accent`, `neutral`, `red`, `orange`, `amber`, `yellow`, `lime`, `green`, `emerald`, `teal`, `cyan`, `blue`, `indigo`, `violet`, `purple`, `fuchsia`, `pink`, `rose` | `tint`, with every value but `neutral`: `data-color="red tint"` |
| `data-response` | `hover`, `focus`, `press`, which combine: `data-response="hover press"` | — |
| `data-corner` | `concentric`, `0`, `0.25`, `0.5`, `0.75`, `1`, `1.25`, `1.5`, `2`, `pill` | — |
| `data-density` | `tighter`, `tight`, `same`, `loose`, `looser` | — |
| `data-text` | `display`, `figure`, `title`, `heading`, `body`, `prose`, `caption` | Ink, one at most: `muted`, `faint`, after a role or alone: `data-text="caption muted"`, `data-text="muted"` |

`body` is the app's text, which `<body>` has; `prose` is for paragraphs, with taller lines. `press` sinks an element while it's pressed, by a click or a drag: a part a library marks with `data-dragging` (Base UI, React Aria), like a slider's fill and thumb, even where the pointer isn't on it.

## Classes

| Aspect | Classes |
| --- | --- |
| Surface | `surface-raised`, `surface-raised-2`, `surface-raised-3`, `surface-flat`, `surface-sunken`, `surface-sunken-2`, `surface-sunken-3`, `surface-ground` |
| Color | `color-neutral`, `color-accent`, `color-accent-tint`, `color-red`, `color-red-tint`, `color-orange`, `color-orange-tint`, `color-amber`, `color-amber-tint`, `color-yellow`, `color-yellow-tint`, `color-lime`, `color-lime-tint`, `color-green`, `color-green-tint`, `color-emerald`, `color-emerald-tint`, `color-teal`, `color-teal-tint`, `color-cyan`, `color-cyan-tint`, `color-blue`, `color-blue-tint`, `color-indigo`, `color-indigo-tint`, `color-violet`, `color-violet-tint`, `color-purple`, `color-purple-tint`, `color-fuchsia`, `color-fuchsia-tint`, `color-pink`, `color-pink-tint`, `color-rose`, `color-rose-tint` |
| Response | `response-hover`, `response-focus`, `response-press` (they add to the attribute's values, as values combine) |
| Corner | `corner-concentric`, `corner-0`, `corner-0.25`, `corner-0.5`, `corner-0.75`, `corner-1`, `corner-1.25`, `corner-1.5`, `corner-2`, `corner-pill` |
| Density | `density-tighter`, `density-tight`, `density-same`, `density-loose`, `density-looser` |
| Text | `text-display`, `text-display-muted`, `text-display-faint`, `text-figure`, `text-figure-muted`, `text-figure-faint`, `text-title`, `text-title-muted`, `text-title-faint`, `text-heading`, `text-heading-muted`, `text-heading-faint`, `text-body`, `text-body-muted`, `text-body-faint`, `text-prose`, `text-prose-muted`, `text-prose-faint`, `text-caption`, `text-caption-muted`, `text-caption-faint`, `text-muted`, `text-faint` |

`color-accent` makes the element accent: on a surface its fill, ink and edge, and what sits on it, follow; on anything else its text color.

## Variables

What a component reads, with any Tailwind prefix: `h-(--density-control)`, `size-(--density-control)`, `min-h-(--density-control)`, `px-(--density-inset)`.

| Variable | Is |
| --- | --- |
| `--density-control` | The height of every control where it's used: Control height steps of the spacing scale, so density scales it. A square control is `size-(--density-control)`. |
| `--density-inset` | A control's padding inside where it's used: a third of its height. |

Tailwind's own `--spacing` and `--text-*` follow density too, so `p-4`, `gap-3` and `text-sm` scale with it; they're Tailwind's, not surfacent's.

## Configuration

Written once for the page, never read in a component. Each setting is a `@plugin "surfacent/tailwind"` option, and its value is on `:root` as `--config-<option>`, which the toolbar's Design panels edit live and save back to the block.

| Variable | `@plugin` option | Toolbar | Range | Default |
| --- | --- | --- | --- | --- |
| `--config-surface-dimmer` | none: the app writes it on `<html>` | The dock's dimmer slider | 0 to 100 | 100, or 0 on a dark system or with a `dark` class |
| `--config-strict` | `strict` | Settings · Strict | 0 or 1 | 0 |
| `--config-surface-ground-min` | `surface-ground-min` | Surface · Ground (darkest) | 0 to 1 | 0.17 |
| `--config-surface-ground-max` | `surface-ground-max` | Surface · Ground (lightest) | 0 to 1 | 0.97 |
| `--config-surface-step` | `surface-step` | Surface · Step | 0 to 0.15 | 0.03 |
| `--config-surface-chroma` | `surface-chroma` | Surface · Tint chroma | 0 to 0.06 | 0.008 |
| `--config-surface-hue` | `surface-hue` | Surface · Tint hue | 0 to 360 | 260 |
| `--config-surface-highlight` | `surface-highlight` | Surface · Highlight | 0 to 1 | 0.6 |
| `--config-surface-motion` | `surface-motion` | Surface · Motion | 0 Fast, 1 Moderate, 2 Slow | 1 |
| `--config-color-accent-hue` | `color-accent-hue` | Surface · Accent (hue) | 0 to 360 | 262 |
| `--config-color-chroma` | `color-chroma` | Surface · Accent (chroma) | 0 to 0.37 | 0.19 |
| `--config-color-tone` | `color-tone` | Surface · Accent (tone) | 0 to 1 | 0.58 |
| `--config-color-step-scale` | `color-step-scale` | Surface · Step scale | 0 to 2 | 0.5 |
| `--config-color-tint` | `color-tint` | Surface · Tint strength | 0 to 1 | 0.15 |
| `--config-response-rise` | `response-rise` | Surface · Rise | 0 to 1.5 | 0.6 |
| `--config-response-press` | `response-press` | Surface · Press | 0 to 2 | 0.6 |
| `--config-corner-radius` | `corner-radius` | Corners · Radius | 0 to 32px | 12px |
| `--config-corner-min` | `corner-min` | Corners · Minimum | 0 to 1 | 0.66 |
| `--config-density-base` | `density-base` | Rhythm · Base density | 0.75 to 1.25 | 1 |
| `--config-density-step` | `density-step` | Rhythm · Density step | 0 to 0.5 | 0.25 |
| `--config-density-control` | `density-control` | Rhythm · Control height | 6 to 14 spacing steps | 9 (36px) |
| `--config-text-size` | `text-size` | Rhythm · Text size | 10 to 20px | 14px |
| `--config-text-hierarchy` | `text-hierarchy` | Rhythm · Text hierarchy | 1.05 to 1.5 | 1.2 |

`strict: 1` turns off Tailwind's scales that the attributes replace, `--color-*`, `--radius-*`, `--text-*`, `--shadow-*` and `--inset-shadow-*`, so classes like `bg-red-500`, `rounded-lg`, `text-sm` and `shadow-md` can't come back. `bg-transparent`, `bg-current`, `rounded-none`, `rounded-full` and `shadow-none` stay. Turn it on once nothing uses them.

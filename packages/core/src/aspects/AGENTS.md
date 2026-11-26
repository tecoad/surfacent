# What surfacent adds: the complete list

Every name an app can use, with every value. The aspects in this folder define them; this list is how people and agents find them.

**Keep it exact.** When you add, rename or remove an attribute, a value, a modifier, an intent class, a theme color or measure, a setting or a public variable, update this list in the same change, with every value spelled out (no "…", no ranges of names). `packages/core/test/inventory.test.ts` fails when something the registry defines is missing here, or something listed here is gone.

The mental model has three kinds of names:

- **Attributes** state an element's intent at rest: `data-surface="raised"`.
- **Intent classes** are the same intent as a Tailwind class, for a state or a breakpoint under a variant: `aria-selected:surface-raised`. They exist where an intent sets several properties at once (surface, color).
- **Theme colors and measures** are Tailwind theme names, relative to where they're used, with any prefix and variant: `text-ink`, `border-edge`, `h-control`.

Then the variables, to read in CSS of your own, and the settings, the `@plugin` options.

## Attributes

| Attribute | Values | Modifiers |
| --- | --- | --- |
| `data-surface` | `raised`, `flat`, `sunken`, `ground` | Steps `2`, `3` (with `raised` and `sunken` only): `data-surface="raised 2"` |
| `data-color` | `accent`, `neutral`, `red`, `orange`, `amber`, `yellow`, `lime`, `green`, `emerald`, `teal`, `cyan`, `blue`, `indigo`, `violet`, `purple`, `fuchsia`, `pink`, `rose` | `tint`: `data-color="red tint"` |
| `data-response` | `hover`, `focus`, `click` (they combine: `data-response="hover click"`) | — |
| `data-corner` | `concentric`, `0`, `0.25`, `0.5`, `0.75`, `1`, `1.25`, `1.5`, `2`, `pill` | — |
| `data-density` | `tighter`, `tight`, `same`, `loose`, `looser` | — |
| `data-text` | `display`, `figure`, `title`, `heading`, `body`, `label`, `caption` | Ink, one at most: `muted`, `faint`: `data-text="label muted"` |

## Intent classes

The attribute's value as a class, used under a Tailwind variant (`aria-checked:`, `aria-selected:`, `aria-[current=page]:`, `data-checked:`, `md:`…). A modifier is part of the name (`color-red-tint`, `surface-raised-2`), and each class sets everything any value of its aspect sets, so it's the whole value whatever the attribute says: `surface-raised` is one step even where the attribute is `raised 2`. Surface classes need `data-surface` or `data-response` on the element.

| Aspect | Classes |
| --- | --- |
| Surface | `surface-raised`, `surface-flat`, `surface-sunken`, `surface-ground`, `surface-raised-2`, `surface-raised-3`, `surface-sunken-2`, `surface-sunken-3` |
| Color | `color-neutral`, `color-accent`, `color-accent-tint`, `color-red`, `color-red-tint`, `color-orange`, `color-orange-tint`, `color-amber`, `color-amber-tint`, `color-yellow`, `color-yellow-tint`, `color-lime`, `color-lime-tint`, `color-green`, `color-green-tint`, `color-emerald`, `color-emerald-tint`, `color-teal`, `color-teal-tint`, `color-cyan`, `color-cyan-tint`, `color-blue`, `color-blue-tint`, `color-indigo`, `color-indigo-tint`, `color-violet`, `color-violet-tint`, `color-purple`, `color-purple-tint`, `color-fuchsia`, `color-fuchsia-tint`, `color-pink`, `color-pink-tint`, `color-rose`, `color-rose-tint` |

`color-accent` changes the material (fill, ink, edge and what sits on it follow); `bg-accent` only paints a background with the accent there.

## Theme colors

Tailwind colors, with any prefix (`text-`, `bg-`, `border-`, `divide-`, `ring-`, `fill-`…) and any variant. Each is the value where it's used.

| Color | Is | Example |
| --- | --- | --- |
| `ink` | The text color on the surface below: `var(--surface-ink)` | `text-ink`, `aria-selected:text-ink` |
| `ink-muted` | Secondary text: `var(--surface-ink-muted)` | `text-ink-muted` |
| `ink-faint` | Tertiary text: `var(--surface-ink-faint)` | `text-ink-faint` |
| `edge` | The hairline: `var(--surface-edge)` | `border-edge`, `divide-edge` |
| `edge-strong` | A stronger line: `var(--surface-edge-strong)` | `border-edge-strong` |
| `surface` | The fill of the surface below: `var(--surface-fill)` | `bg-surface` |
| `accent` | The accent in the light where it's used: `var(--accent)` | `ring-accent`, `bg-accent/80` |

## Theme measures

Tailwind spacing, with any size prefix (`h-`, `w-`, `size-`, `min-h-`, `p-`…). Density scales them.

| Measure | Is | Example |
| --- | --- | --- |
| `control` | The height of every control: `density-control` steps of the spacing scale | `h-control`, `size-control` |
| `inset` | A control's padding inside: a third of its height | `px-inset` |

## Variables

### On the page

| Variable | Is |
| --- | --- |
| `--surface-dimmer` | Where the page sits between its darkest ground (0) and its lightest (100). The one you write, on `<html>`; without it the system's color scheme picks 0 or 100. |
| `--tone-ground` | The page tone now, from `tone-ground-min`, `tone-ground-max` and the dimmer. |

### On each element

Read only, and relative to where the element is.

| Variable | Is |
| --- | --- |
| `--surface-l` | Its tone, 0 to 1. |
| `--surface-fill` | Its fill color. |
| `--surface-ink` | Its text color. |
| `--surface-ink-muted` | Its secondary text color. |
| `--surface-ink-faint` | Its tertiary text color. |
| `--surface-edge` | Its hairline color. |
| `--surface-edge-strong` | Its stronger line color. |
| `--surface-shadow` | Its top-edge light and cast shadow (a `box-shadow` value). |
| `--accent` | The accent in the light where it is. |
| `--hue-red`, `--hue-orange`, `--hue-amber`, `--hue-yellow`, `--hue-lime`, `--hue-green`, `--hue-emerald`, `--hue-teal`, `--hue-cyan`, `--hue-blue`, `--hue-indigo`, `--hue-violet`, `--hue-purple`, `--hue-fuchsia`, `--hue-pink`, `--hue-rose` | Each hue color in the light where it is, for charts and gradients. |
| `--corner-r` | The radius of the shape it is or sits in: `rounded-t-(--corner-r)`. |
| `--density` | The density multiplier here. |
| `--spacing` | Tailwind's spacing unit here. |
| `--text-xs`, `--text-sm`, `--text-base`, `--text-lg`, `--text-xl`, `--text-2xl`, `--text-3xl`, `--text-4xl`, `--text-5xl`, `--text-6xl`, `--text-7xl`, `--text-8xl`, `--text-9xl` | Tailwind's text sizes here, scaled by density. |
| `--type-font-size` | The size of its text role. |

Everything else in the generated CSS is internal and can change: the nesting copies (`--surface-l-1` to `--surface-l-12`, `--*-parent`), `--surface-dz-*`, `--surface-material`, `--surface-base`, `--ink-*`, `--corner-pad`, `--corner-inset`, `--corner-curve`, `--type-step`, `--type-leading`, `--type-tracking` and the like.

## Settings

The `@plugin "surfacent/tailwind"` options. Each is also a variable on `:root` (`--tone-step`), which the Design panel edits live.

| Setting | Panel · label | Range | Default |
| --- | --- | --- | --- |
| `tone-ground-min` | Surface · Ground (darkest) | 0 to 1 | 0.17 |
| `tone-ground-max` | Surface · Ground (lightest) | 0 to 1 | 0.97 |
| `tone-step` | Surface · Step | 0 to 0.15 | 0.03 |
| `tint-chroma` | Surface · Tint chroma | 0 to 0.06 | 0.008 |
| `tint-hue` | Surface · Tint hue | 0 to 360 | 260 |
| `light-highlight` | Surface · Highlight | 0 to 1 | 0.6 |
| `surface-motion` | Surface · Motion | 0 Fast, 1 Moderate, 2 Slow | 1 |
| `accent-hue` | Surface · Accent (hue) | 0 to 360 | 262 |
| `accent-chroma` | Surface · Accent (chroma) | 0 to 0.37 | 0.19 |
| `accent-tone` | Surface · Accent (tone) | 0 to 1 | 0.58 |
| `accent-light` | Surface · Step scale | 0 to 2 | 0.5 |
| `accent-tint` | Surface · Tint strength | 0 to 1 | 0.15 |
| `response-rise` | Surface · Rise | 0 to 1.5 | 0.6 |
| `response-press` | Surface · Press | 0 to 2 | 0.6 |
| `corner-radius` | Corners · Radius | 0 to 32px | 12px |
| `corner-min` | Corners · Minimum | 0 to 1 | 0.66 |
| `density-base` | Rhythm · Base density | 0.75 to 1.25 | 1 |
| `density-step` | Rhythm · Density step | 0 to 0.5 | 0.25 |
| `density-control` | Rhythm · Control height | 6 to 14 spacing steps | 9 (36px) |
| `type-size` | Rhythm · Text size | 10 to 20px | 14px |
| `type-hierarchy` | Rhythm · Text hierarchy | 1.05 to 1.5 | 1.2 |

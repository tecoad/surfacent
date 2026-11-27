# Migrate this interface to surfacent

You're moving this app's UI to surfacent. Instead of choosing colors, radii and sizes for each element, every element says what it is with a data attribute (`data-surface="raised"`, `data-text="caption muted"`…), and surfacent's Tailwind plugin derives the CSS from a few settings, relative to where the element sits. A raised card inside a raised card is one step lighter again; a button inside a card follows the card's corner. Work through this document in order.

## The idea

Surfacent styles an interface by intent, not by value. An element says what it is and how it behaves (a raised card, a sunken field, a heading, a tight toolbar) and the CSS derives its colors, radii, spacing and type from where it sits. Nothing renders a fixed color or size: a raised card inside a dialog is one step above the dialog, not the same gray as a card on the page.

- **Context over tokens.** Every intent is relative to the nearest ancestor in the same aspect. Judge an element by what it sits on and what it holds, never in isolation.
- **One physical world.** Light comes from above: what's raised catches more of it, what's sunken less. Attention brings an element closer; a press pushes it in.
- **Opinions are features.** How a surface relates to what's on it, ink to its surface, a press to a hover: these are decided once, by the aspects. An element only states its role.
- **Sameness is the default; depth is a choice.** Most elements need no intent: they inherit their context. Add one only where an element has a role of its own: a new material, a new level, a text role, a region with its own density.
- **Low effort, high adaptability.** Defaults cover the common case. An intent is how an element departs from it, not something every element carries.

## 1. Requirements

- Tailwind CSS v4, configured in CSS (`@import "tailwindcss"`). surfacent is a Tailwind plugin: it doesn't work with Tailwind v3 or without Tailwind. If the app isn't on Tailwind v4, stop and say so: that comes first.
- Browsers: Chrome and Edge 125+, Safari 16.4+, Firefox 128+. It relies on @property, oklch(), pow(), round() and :has().

## 2. Install

```bash
bun add -d surfacent
```

In the CSS file that imports Tailwind, add the plugin with these settings:

```css
@import "tailwindcss";

@plugin "surfacent/tailwind" {
  surface-ground-min: 0.17;
  surface-ground-max: 0.97;
  surface-step: 0.03;
  surface-chroma: 0.008;
  surface-hue: 260;
  surface-highlight: 0.6;
  surface-motion: 1;
  color-accent-hue: 262;
  color-chroma: 0.19;
  color-tone: 0.58;
  color-step-scale: 0.5;
  color-tint: 0.15;
  response-rise: 0.6;
  response-press: 0.6;
  corner-radius: 12;
  corner-min: 0.66;
  density-base: 1;
  density-step: 0.25;
  density-control: 9;
  text-size: 14;
  text-hierarchy: 1.2;
}
```

Keep the values as they are: people tune them later, live, from the toolbar's Design panel. There's no light and dark theme: the ground sits anywhere between `surface-ground-min` and `surface-ground-max`, set by `--config-surface-dimmer` on `<html>` (0 to 100), and every other tone follows it.

## 3. What changes as soon as it's installed

- **data-surface**: Paints <body> with the ground tone and its ink (background and text color) and sets color-scheme. Every border without a color class (border, divide-y) takes the hairline of the surface it's on, and placeholders take its faint ink. The ground follows a dimmer, `--config-surface-dimmer` on <html>: 0 is the darkest ground, 100 the lightest, anything between works. Without it a dark system starts at 0 and a light one at 100, and a `dark` class or data-theme="dark" on <html> pins it to 0. A background or text color on <html> or <body> fights it: remove it.
- **data-density**: Redefines --spacing and Tailwind's --text-* sizes on <body> from density-base: at 1 nothing changes. Sets --density-control and --density-inset, the height every control takes and its padding inside (h-(--density-control), px-(--density-inset)), wherever density is.

Everything else applies only where an attribute is set, so the app can move screen by screen. Check that it still looks right after installing, before converting anything.

## 4. The attributes

This UI is styled by intent: data attributes say how an element behaves, and the Tailwind plugin `surfacent/tailwind` derives the CSS from global settings in its `@plugin` block. Edit the JSX/HTML source, not the generated CSS.

**data-surface** — How the element behaves in a physical world. Light comes from above: raised catches more of it, sunken less.
Why it exists: Fixed backgrounds and shadows (bg-white, bg-gray-50, shadow-sm) look the same wherever they sit: a card in a modal is the same gray as a card on the page, and nesting loses its depth. A surface states its level instead; its tone, light and shadow follow from what it sits on.
- `raised`: Sits above what it's on: one step lighter. The higher it is, the more light on its top edge and the longer its shadow. Cards, popovers, buttons. When: Things that sit on top and hold content or take an action: cards, popovers, menus, dialogs, filled buttons. Not layout wrappers, and not every row of a list.
- `flat`: Same plane as what it sits on: takes that tone, separated only by a hairline. Outlined groups, rows, ghost controls. When: A group on its parent's plane that still needs an edge: outlined panels, table rows, segmented controls, ghost buttons. Without a visible edge, leave the element without a surface.
- `sunken`: Recessed into what it's on: one step darker, inner shadow. Inputs, wells, tracks, code. When: What you type into or look into: inputs, search fields, wells, code blocks, progress and slider tracks. Not the body of a card.
- `ground`: Back to the page tone wherever it is nested. Page regions, full-bleed sections. When: Back to the page tone deep in a tree: page regions and full-bleed sections inside a raised shell. Rarely needed.
- `2`, after a value (`raised 2`): Two steps instead of one: twice as far from what it sits on. When: A raised or sunken part that reaches the edge of an opposite surface it sits in, so one step would bring it back to the tone around that surface: a slider's fill or thumb in its track, a switch's knob, a sunken footer flush with a raised card. The toolbar notes these.
- `3`, after a value (`raised 3`): Three steps instead of one. When: The same, inside a surface that itself takes two steps. Rarely needed.
- Keep layout, spacing, radius and typography. It owns only the neutral material: brand colors stay unless data-color is set too.
- What sits on it takes its material: text its ink, borders and dividers without a color class (border, divide-y) its hairline, placeholders its faint ink. Never write a neutral color, as a gray class or a variable: secondary text is data-text="muted".
- Never repeat a surface on wrappers that are only layout: a new surface is a new material.
- It owns no radius: corners come from data-corner. Its paint follows only its level, whatever moves it.
- raised is one step above what it sits on and sunken one step below; a step modifier takes more (data-surface="raised 2"). One step the other way comes back to the tone around the parent: where the element reaches its parent's edge (a slider's fill or thumb in its track, a switch's knob, a sunken footer flush with a raised card), give it 2. Steps go only with raised and sunken.
- Every value draws its edge line inside its box, except a raised surface on a dark fill, which the top-edge light alone outlines; only a raised surface's shadows fall outside. A child flush with the edge that paints its own background (a sticky header) covers the line: inset it by 1px (mx-px mt-px).
- An element with data-response and no data-surface (ghost buttons, menu items, list rows) is part of its plane at rest; while a response moves it, it shows only a fill at its new level, never an edge or a shadow. Those need a value (flat, raised).
- A state switches the value with a class under a Tailwind variant, never with a conditional attribute in JSX: data-surface stays the value at rest, and aria-selected:surface-raised, aria-[current=page]:surface-raised or data-checked:surface-raised switches it (surface-raised, surface-flat, surface-sunken, surface-ground; with steps surface-raised-2, surface-raised-3, surface-sunken-2, surface-sunken-3). A class is the whole value: surface-raised is one step even on an element whose attribute has steps. The element needs data-surface or data-response; a ghost (data-response alone) becomes a painted surface in that state.

**data-color** — What the element is made of: neutral, the accent (the brand color) or a hue color, solid or as a tint. Colors share one chroma, tone and step scale. On a surface it's the material; on anything else, only the ink, kept legible.
Why it exists: Palette classes (bg-blue-500, text-red-600, bg-red-50) pick a value and ignore what's under it: the same badge reads differently on each surface, and every hue needs its own hand-picked shades. A material keeps one chroma, tone and step scale for every hue, so a color sits right on any level and its ink stays legible.
- `accent`: The brand color, lit by elevation like any surface: exactly the brand color on the page plane, lighter per level up and darker per level down by Step scale. What sits on it takes accent tones. Primary buttons, switches that are on, links. When: The one action or state that matters most where it sits (the primary button, a switch that is on) and links. Not decoration, and not large areas.
- `neutral`: Back to the neutral material inside a color: its tone follows elevation again. A switch knob, a white card in a brand section. When: Only inside a colored element, for the parts that stay neutral.
- `red`: Danger, errors, destructive actions. Same chroma, tone and step scale as the accent. When: Errors and destructive actions only: a delete button, an error message, a failed status.
- `orange`: Warnings that need attention. Same chroma, tone and step scale as the accent. When: Warnings that need action soon: an expiring plan, a degraded service.
- `amber`: Caution, between a warning and an alert. Same chroma, tone and step scale as the accent. When: Cautions softer than a warning: a draft, a limit getting close.
- `yellow`: Alerts and pending states. Same chroma, tone and step scale as the accent. When: Alerts and in-between states: pending, in review, attention without urgency.
- `lime`: Categories and tags, between yellow and green. Same chroma, tone and step scale as the accent. When: Categories, tags and chart series that need a yellow-green of their own. Success stays green.
- `green`: Success: done, healthy, ready. Same chroma, tone and step scale as the accent. When: Success and healthy states: done, active, paid, online.
- `emerald`: Categories and tags, between green and teal. Same chroma, tone and step scale as the accent. When: Categories, tags and chart series that need a color between green and teal. Success stays green.
- `teal`: Secondary information. Same chroma, tone and step scale as the accent. When: Secondary information that needs a color of its own next to blue.
- `cyan`: Categories and tags, between teal and blue. Same chroma, tone and step scale as the accent. When: Categories, tags and chart series that need a color between teal and blue. Information stays blue.
- `blue`: Information. Same chroma, tone and step scale as the accent. When: Neutral information: tips, info badges, informational callouts.
- `indigo`: Categories and tags, between blue and violet. Same chroma, tone and step scale as the accent. When: Categories, tags and chart series that need a color between blue and violet. Information stays blue.
- `violet`: Categories and tags, between indigo and purple. Same chroma, tone and step scale as the accent. When: Categories, tags and chart series that need a color between indigo and purple.
- `purple`: Highlights: new, beta. Same chroma, tone and step scale as the accent. When: Highlights that mark something as new: new, beta, pro.
- `fuchsia`: Categories and tags, between purple and pink. Same chroma, tone and step scale as the accent. When: Categories, tags and chart series that need a color between purple and pink.
- `pink`: Categories and tags. Same chroma, tone and step scale as the accent. When: Categories and tags that only need to look different from one another.
- `rose`: Categories and tags, between pink and red. Same chroma, tone and step scale as the accent. When: Categories, tags and chart series that need a color between pink and red. Errors stay red.
- `tint`, after a value (`accent tint`): The color as a dye instead of a pigment: a neutral surface leaning toward the color by Tint strength, with that share of its chroma, and text in the color. Status badges, callouts, soft buttons. When: Soft versions of a color: status badges, callouts, soft buttons, a selected row. The solid color is for the main action.
- On a surface, data-color sets its material; keep data-surface for elevation. Surfaces inside a colored one take tones of that color relative to it.
- Tinted fills (a light colored background with colored text) take the tint modifier: data-color="red tint" on a surface.
- Mark parts that stay neutral inside a color with data-color="neutral": a switch knob, a white card in a brand section.
- On an element without data-surface (links, icons, labels, ghost buttons) it colors only the ink, adjusted to stay legible.
- Use hue colors for meaning instead of palette colors: red for danger, orange or yellow for warnings, green for success, blue or teal for information.
- Native controls (checkbox, radio, range) and outlines take the accent by themselves: focus and selection rings are outline-2, with no color class.
- Anything else painted with a color (a chart mark, a bar, an icon's fill) takes data-color on it, which sets its text color, and paints with currentColor: bg-current, fill-current, stroke-current.
- A state colors with a class under a Tailwind variant, never with a conditional attribute: data-checked:color-accent on a switch's track, aria-invalid:color-red, aria-selected:color-accent-tint (color-<color>, color-<color>-tint, color-neutral). Like the attribute, on a surface it's the material, so what sits on it follows: give a knob data-color="neutral" to keep it neutral.

**data-response** — What the element answers to, in any mix. The physics is always the same: attention brings it closer, a press pushes it in. Values combine, separated by spaces.
Why it exists: Hover and press classes (hover:bg-*, hover:shadow-*, active:scale-*) each invent their own motion, so similar controls answer differently. One law keeps every element coherent: attention brings it closer, a press pushes it in.
- `hover`: Rises while the pointer is over it. When: Elements that react to the pointer and lead somewhere: buttons, clickable cards, list rows, links styled as surfaces. Not static content.
- `focus`: Rises while it's in use: a field being typed in, or keyboard focus. When: Fields, and anything reached by keyboard that should rise while in use.
- `press`: Sinks below its rest while pressed, and while dragged. When: Anything people press or drag: buttons, toggles, clickable cards and rows, a slider's fill and thumb.
- A response only moves the element's level; tone, light and shadow come from the surface rules, the same with or without data-surface. It sets no radius: corners come from data-corner.
- Without data-surface the element is part of its plane at rest and shows only a fill while it moves: lighter risen, darker pressed, never an edge or a shadow (ghost buttons, list rows).
- Elements without data-response don't move at all. Typical sets: buttons `hover press`, fields `focus`, cards `hover`.
- Interaction is the response's job: never switch a surface under hover:, active: or focus: (hover:surface-raised). A response moves the element from wherever it rests, so it still answers in any state: a selected tab (aria-selected:surface-raised) rises on hover too.
- Under a variant, a value's class adds what it answers to (md:response-hover; response-hover, response-focus, response-press), the way values combine in the attribute. The element needs data-response or data-surface.

**data-corner** — The element's radius: concentric with the shape it sits in, or its own, which the shapes inside then follow.
Why it exists: rounded-* on every element breaks the curves: a rounded button inside a rounded card rarely lines up with it. A shape either follows the curve it sits in (concentric) or takes a radius of its own, which the shapes inside then follow.
- `concentric`: Follows the curve of the shape it sits in: that shape's radius minus the padding between them, at least Minimum × its radius. When: A shape inside a rounded one that should follow its curve: a card in a panel, a button in a card, an image in a card. Also a wrapper that adds padding between two shapes.
- `0`: No rounding, its own: the shapes inside start over from square. When: Shapes that meet an edge: full-bleed sections, a table flush with its card, a toolbar docked to the window.
- `0.25`: 0.25× the base radius, its own: the shapes inside follow its curve. When: A radius of its own, smaller than the base: dense controls, tags, small thumbnails.
- `0.5`: 0.5× the base radius, its own: the shapes inside follow its curve. When: A radius of its own, smaller than the base: dense controls, tags, small thumbnails.
- `0.75`: 0.75× the base radius, its own: the shapes inside follow its curve. When: A radius of its own, smaller than the base: dense controls, tags, small thumbnails.
- `1`: The base radius, its own: the shapes inside follow its curve. When: A shape that starts a tree: a card on the page, a dialog, a popover.
- `1.25`: 1.25× the base radius, its own: the shapes inside follow its curve. When: A radius of its own, larger than the base: hero cards, large media, marketing sections.
- `1.5`: 1.5× the base radius, its own: the shapes inside follow its curve. When: A radius of its own, larger than the base: hero cards, large media, marketing sections.
- `2`: 2× the base radius, its own: the shapes inside follow its curve. When: A radius of its own, larger than the base: hero cards, large media, marketing sections.
- `pill`: Fully round ends, its own: concentric shapes inside stay pills. When: Chips, badges, toggles and buttons meant to be round.
- Radius is all it owns: keep padding, layout, borders and colors.
- Only data-corner sets a radius: data-surface and data-response never do. An element without data-corner keeps its rounded-* classes, and the shapes inside don't see it.
- concentric follows the nearest ancestor with data-corner: its radius minus the padding between them, at least Minimum × its radius. Any other value is a radius of its own, and the shapes inside follow it.
- data-corner wins over rounded-* classes on the same element: remove them.
- The space between a shape and what sits in it comes from Tailwind padding classes (p-*, px-*, pt-*…): keep padding in classes, not inline styles or custom CSS.
- A wrapper without data-corner hides the padding it adds between two shapes: give it data-corner="concentric"; it has no paint, so its radius never shows.
- A child flush with a shape's edge that paints its own background (an image, a header) follows the shape's curve with data-corner="concentric".
- Under a variant, a value's class switches the radius (md:corner-1, data-open:corner-concentric; corner-concentric, corner-0, corner-0.25, corner-0.5, corner-0.75, corner-1, corner-1.25, corner-1.5, corner-2, corner-pill). The element needs data-corner.

**data-density** — How much room the element and everything inside take, relative to its context: padding, gaps, control sizes and text. Set it on a region, not on each control.
Why it exists: Size classes on every control (h-8, px-3, text-sm) make a dense toolbar and a roomy form impossible to change together. Density belongs to a region: everything inside scales with it.
- `tighter`: Two steps denser than its context: less padding and gaps, smaller controls and text. Dense tables, inspectors. When: Data-heavy regions where scanning matters more than reading: dense tables, inspectors, logs.
- `tight`: One step denser than its context. Toolbars, sidebars, menus, secondary panels. When: Chrome around the content: toolbars, sidebars, menus, secondary panels.
- `same` (the default: what an element is without the attribute): As dense as its context. When: The default: leave it unset.
- `loose`: One step roomier than its context. Forms, settings, onboarding. When: Regions people fill in or read slowly: forms, settings, onboarding.
- `looser`: Two steps roomier than its context. Heroes, empty states, landing sections. When: Moments that need air: heroes, empty states, landing sections.
- Density is a context: set it on the region (a toolbar, a sidebar, a card, a form), not on each control. Everything inside follows it.
- It replaces no classes: padding, gap, size and text classes stay as they are, and scale with it. Keep them on the spacing scale (h-(--density-control), size-4) and text roles: arbitrary values (p-[13px], text-[11px]) don't follow.
- Under a variant, a value's class switches the density (md:density-loose; density-tighter, density-tight, density-same, density-loose, density-looser), like the attribute, relative to the context. The element needs data-density: data-density="tight" class="md:density-same" is tight on small screens.
- Steps are relative to the context: tight inside a tight region is tighter.
- Never choose a height. Every control people use in a row (button, field, select, segmented control, tab, menu item, list or nav row, icon button) has the control height: h-(--density-control), or size-(--density-control) when square. There are no small or large sizes: a smaller or larger control is data-density on its region, or on it.
- A part that divides a control's surface (a segmented control's items, a button inside a field) fills it: h-full (h-full aspect-square when square). The control's padding sets its size: h-(--density-control) p-1 leaves the control height minus two p-1.
- A mark drawn inside a control's box (a slider's track and thumb, a checkbox, a radio, a switch, an icon) follows the text like an icon: size-4 beside body text, or a fraction of it for a track. The box itself still has h-(--density-control): a slider's control element is h-(--density-control) with the track centered, so it lines up with a field beside it and keeps a full-height target.
- What isn't a control has no height: cards, panels, badges and chips in text take their content and padding.
- Gaps and paddings stay Tailwind classes, chosen by relation from a few steps: gap-1.5 or gap-2 between the parts of one thing (an icon and its text, a label and its field), gap-3 between the items of a set (gap-x-6 side by side), gap-6 between groups, gap-12 between the sections of a page. A container's padding is larger than the gap inside it.

**data-text** — What the text is: a role that sets its size, line height, letter spacing and, for titles, weight, and how much it stands out. Everything inside inherits it until another role.
Why it exists: Size, weight and gray classes chosen per element drift apart, so two card titles end up at two sizes. A role says what the text is; its size, line height, tracking, weight and ink come from the role and from the density around it.
- `display`: The page title, or a hero line. Once per page. When: The one page title or hero line, at most once per page.
- `figure`: A number that is the point: a total, a stat, a price. When: A number that is the content itself: a total, a stat, a price. Not a number inside a sentence.
- `title`: The title of a section or a dialog. When: The title of a page section or a dialog.
- `heading`: The title of a card, a group or a list item. When: The title of a card, a group or a list item, however short.
- `body`: The app's text, which <body> has: controls, fields, menus, table cells. When: Interface text: buttons, fields, menu items, table cells, navigation. <body> has it, so most text never names it: write it only to come back to it inside another role.
- `prose`: Paragraphs: body size, with room between lines. When: Text meant to be read: descriptions, paragraphs, help text longer than a line.
- `caption`: Secondary text: hints, metadata, timestamps, badges. When: Supporting text: hints, metadata, timestamps, badges.
- `muted`, after a value or alone (`display muted`, `muted`): Secondary text: the ink of what it sits on, softened. Descriptions, details under a title. When: Secondary text under or beside the main one: descriptions, details under a title.
- `faint`, after a value or alone (`display faint`, `faint`): Tertiary text: softer still. Timestamps, metadata, placeholders, hints. When: Tertiary text: timestamps, metadata, placeholders, hints.
- Pick a role by what the text is (a card title is heading however short), not by the size you want.
- Set it on the element that holds the text, or on a container: everything inside inherits it until another data-text. <body> has the body role, so interface text needs no attribute.
- Its ink is a modifier, after the role or alone: data-text="caption muted" for secondary text, data-text="faint" for tertiary text in the role around it; no modifier is full ink. One ink at most: never muted and faint together.
- Keep brand and status colors, font-mono, font-medium on labels, uppercase, tabular-nums and truncation: a role owns size, line height, letter spacing, the weight of titles and the ink level.
- Sizes follow density: interface text in a tight toolbar is smaller, and a caption next to it shrinks in proportion.
- Under a variant, a value's class switches the role and ink: aria-selected:text-body brings data-text="muted" back to full ink (text-display, text-figure, text-title, text-heading, text-body, text-prose, text-caption, each also with -muted and -faint, and text-muted, text-faint). A role class is the whole value, so full ink unless it ends in -muted or -faint; text-muted and text-faint keep the role.

## 5. From classes to attributes

Convert an element in one go: set its attribute, remove the classes it replaces, and convert the neutral colors inside it. An element that keeps both shows a mix: Tailwind's classes win over the attribute, except radii, which the corners always set.

### data-surface

Replaces neutral backgrounds (bg-white, bg-gray-*, bg-neutral-*, dark:bg-*), neutral text colors (text-gray-*, dark:text-*), neutral border/ring/divide colors and box shadows (shadow-*).

- Intents that change with a state (data-surface={active ? "raised" : undefined}, data-color={checked ? "accent" : undefined}) keep their value at rest in the attribute and switch with the value's class under the state's variant: aria-[current=page]:surface-raised, aria-checked:color-accent, aria-selected:text-body.
- Cards, popovers, dialogs, menus and filled buttons: `raised`. Remove bg-white and shadow-*.
- Outlined groups, rows and chips that keep the tone of what they sit on: `flat`. Remove their border-gray-* (the hairline is drawn for them).
- Inputs, wells, tracks and code blocks, darker and recessed: `sunken`.
- Page regions and full-bleed sections back on the page tone: `ground`. Layout-only wrappers get nothing.
- Inside a surface, lines lose their color class: border-gray-* → border, divide-gray-* → divide-y (they take the surface's hairline). Text colors become text roles and ink (see data-text).
- There's no dark palette to keep: every tone follows the dimmer. Delete dark:bg-*, dark:text-* and dark:border-* as you go. A theme switch sets `--config-surface-dimmer` on <html> (0 to 100) instead of a class; to keep `dark:` utilities and native controls in step, it also sets the `dark` class and color-scheme while the ground is below 0.645.

### data-color

Replaces colored fills and text on the element: brand and palette backgrounds (bg-accent, bg-blue-600, bg-red-500, bg-emerald-*…) with text-white, tinted backgrounds (bg-red-500/10, bg-emerald-50…) with their colored text, the hover:/active: variants of both, or colored text and icons (text-accent, text-red-600, text-emerald-500…).

- Brand fills (bg-indigo-600 text-white and the like): data-color="accent" on the surface. Set color-accent-hue, color-chroma and color-tone in the @plugin block to the brand color.
- Status fills (bg-red-600, bg-green-500): the hue (`red`, `green`…). Light status backgrounds with colored text (bg-red-50 text-red-700): the hue with `tint`.
- Colored text and icons without a fill (links, status words): data-color on the element itself, no surface.

### data-response

Replaces hover, focus, active and pressed styling (hover:bg-*, focus:bg-*, active:bg-*, hover:shadow-*, active:shadow-*, hover:-translate-y-*, active:scale-* and the like).

- Buttons: `hover press`. Fields: `focus`. Clickable cards: `hover`.
- Ghost buttons, menu items and list rows (no fill at rest): data-response without data-surface; they're part of their plane at rest and show a fill at their level only while they move, with no edge or shadow.
- Remove hover:bg-*, active:bg-*, focus:bg-*, hover:shadow-*, active:scale-* and hover:-translate-y-*. Keep focus-visible outlines.

### data-corner

Replaces border-radius utilities (rounded, rounded-*, rounded-t-*, rounded-s-* and the like).

- Every rounded element gets data-corner instead of rounded-*: a shape that starts a tree (a card at the top of a page, a dialog, a popover) data-corner="1", or another multiple of the base radius; one inside a shape that should follow its curve (a card in a panel, a button in a card, an image) `concentric`. Pills: `pill`. Flush or attached shapes: `0`.
- Keep paddings as Tailwind classes (p-*, px-*…): they're the distance the corners subtract. A wrapper that adds padding between two shapes gets data-corner="concentric".

### data-density

- Remove size props and size variants from components: each keeps one base size, the medium one.
- A small variant becomes data-density="tight": on the region that holds them (a toolbar, a table, a sidebar), or on one control that should recede. A large one becomes `loose`.
- Keep spacing, sizes and text on Tailwind's scale (p-3, gap-2, size-4); move arbitrary values (h-[34px], p-[13px]) to the nearest step, or they won't follow.
- Control heights become h-(--density-control): h-8, h-9 and h-10 on buttons, fields, selects, tabs, menu items and list rows, size-8 or size-9 on icon buttons (size-(--density-control)). Parts with their own height inside a control (h-7 items in a segmented control) become h-full.

### data-text

Replaces text size, line height and letter-spacing classes (text-xs … text-9xl, text-[…px], leading-*, tracking-*), font-semibold or font-bold on display, figure, title and heading, which set their weight, and neutral text colors (text-gray-*, text-neutral-*…), which the muted and faint modifiers replace.

- text-xs → caption; text-sm → body (interface text, the default: no attribute) or prose (paragraphs); text-base → prose; text-lg → heading; text-xl → title; text-2xl → figure for numbers, title otherwise; text-3xl and up → display.
- Remove leading-*, tracking-* and the font-semibold or font-bold of titles. Keep font-medium on labels.
- Ink: text-gray-500/600 → `muted`; text-gray-400 → `faint`, after a role or alone (data-text="caption muted", data-text="muted"). Full ink is no modifier.
- <body> has the body role: remove text sizes and text colors set on the app's root.

## 6. Order

1. Install, and check the app (section 3).
2. Shared components first: buttons, inputs, selects, cards, badges, menus, dialogs, tabs. One change there reaches every screen. This is where size props go: one size each, and data-density for the rest.
3. The app shell: the page ground, sidebar, header and main regions.
4. Screens, one at a time: cards, lists, tables, forms.
5. Finish (section 8).

## 7. What's required and what isn't

- Required: the plugin, and on every element you convert, the attribute instead of the classes it replaces.
- Not every element needs one: layout wrappers (flex, grid, gaps, positioning), icons, images, charts and third-party widgets stay as they are. Never repeat an attribute on a wrapper that only does layout.
- Keep layout and spacing classes (flex, grid, gap-*, p-*, m-*, w-*, h-*): surfacent reads paddings, it doesn't replace them.
- Optional: the surfacent toolbar (development only), for people to pick an element and send you its intent; turning off Tailwind's scales at the end (section 8); fonts and other @theme choices.

## 8. Finish

Search for what's left. Each match is either converted or a deliberate exception (brand artwork, charts, third-party code):

```bash
rg -n -e '\b(dark:)?(bg|border|divide|ring)-(white|black|gray|neutral|zinc|slate|stone)(-[0-9]+)?\b|\bshadow(-[a-z0-9]+)?\b' src   # data-surface
rg -n -e '\b(bg|text|border|ring|fill|stroke)-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]+\b' src   # data-color
rg -n -e '\b(hover|active|focus):(bg|shadow|scale|-?translate)-' src   # data-response
rg -n -e '\brounded(-|\b)' src   # data-corner
rg -n -e '\b(p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|w|h|size|min-w|min-h|max-w|max-h|top|right|bottom|left|inset)-\[[0-9]' src   # data-density
rg -n -e '\btext-(xs|sm|base|lg|[2-9]?xl)\b|\btext-\[[0-9]|\btext-(gray|neutral|zinc|slate|stone)-[0-9]+|\bleading-|\btracking-' src   # data-text
```

Then lock it in, so the old classes can't come back: add `strict: 1;` to the `@plugin` block (or turn on Strict in the toolbar's settings). It turns off Tailwind's `--shadow-*`, `--inset-shadow-*`, `--color-*`, `--radius-*`, `--text-*` scales, which the attributes replace.

## 9. Keep it this way

Add this to the app's AGENTS.md or CLAUDE.md, so later changes follow surfacent too:

```md
## Styling with surfacent

Elements say what they are with data attributes (data-surface, data-color, data-response, data-corner, data-density, data-text), and surfacent's Tailwind plugin (`surfacent/tailwind`) derives colors, radii, sizes and text from its `@plugin` block, relative to where each element sits. In new UI, don't write neutral colors (bg-white, bg-gray-*, text-gray-*, border-gray-*), shadows, rounded-*, text sizes or size props: set the attribute.

Prompts from the surfacent toolbar say things like `Set data-surface="raised" on this element` with a source location. Edit that element: add the attribute and remove the classes the prompt says it now owns.
```

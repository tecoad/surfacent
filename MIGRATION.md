# Migrate this interface to surfacent

You're moving this app's UI to surfacent. Instead of choosing colors, radii and sizes for each element, every element says what it is with a data attribute (`data-surface="raised"`, `data-text="caption-muted"`…), and surfacent's Tailwind plugin derives the CSS from a few settings, relative to where the element sits. A raised card inside a raised card is one step lighter again; a button inside a card follows the card's corner. States, interaction and breakpoints go inside the same attribute, with Tailwind's prefixes: `data-surface="raised hover:up active:down"`. Work through this document in order.

## The idea

Surfacent styles an interface by intent, not by value. An element says what it is and how it behaves (a raised card, a sunken field, a heading, a tight toolbar) and the CSS derives its colors, radii, spacing and type from where it sits. Nothing renders a fixed color or size: a raised card inside a dialog is one step above the dialog, not the same gray as a card on the page.

- **Context over tokens.** Every intent is relative to the nearest ancestor in the same aspect. Judge an element by what it sits on and what it holds, never in isolation.
- **One physical world.** Light comes from one direction, above unless the surface-light setting turns it: what's raised catches more of it, what's sunken less, and it goes through glass, so what's behind shows. Attention brings an element closer; a press pushes it in, the same way for every element.
- **Opinions are features.** How a surface relates to what's on it, ink to its surface, a press to a hover: these are decided once, by the aspects. An element only states its role.
- **Sameness is the default; depth is a choice.** Most elements need no intent: they inherit their context. Add one only where an element has a role of its own: a new level, a color with a meaning, a text role, a region with its own density.
- **Low effort, high adaptability.** Defaults cover the common case. An intent is how an element departs from it, not something every element carries.
- **The attribute wins, and holds every situation.** What an aspect paints, no class overrides, so moving to surfacent is adding attributes. States, interaction and breakpoints live inside the attribute, with Tailwind's prefixes: `data-surface="flat md:sunken aria-selected:raised hover:up"`.

## 1. Requirements

- Tailwind CSS v4, configured in CSS (`@import "tailwindcss"`). surfacent is a Tailwind plugin: it doesn't work with Tailwind v3 or without Tailwind. If the app isn't on Tailwind v4, stop and say so: that comes first.
- Browsers: Chrome and Edge 138+, Safari 16.4+, Firefox 128+. The CSS relies on @property, oklch(), relative colors (`oklch(from …)`, `color(from … srgb r g b)`), color-mix(), pow(), sqrt(), round(), sign(), abs(), cos() and sin(), and backdrop-filter for glass; sign() and abs() set the least Chrome and Edge. Two features only refine it: linear() easings (Safari 17.2+; without them nothing eases) and container style queries (Chrome and Edge 111+, Safari 18+, not yet Firefox), which only an ink alone inside a title uses. Without them, that ink keeps a weight of its own if it has one (a font-* class, an inline style, a <b>'s bold) and otherwise inherits the title's, so it looks the same.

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
  surface-light: 90;
  surface-shadow: 1;
  surface-shadow-distance: 16;
  surface-motion: 1;
  color-accent-hue: 262;
  color-chroma: 0.19;
  color-tone: 0.58;
  color-step-scale: 0.5;
  color-tint: 0.15;
  material-clarity: 1;
  material-glass-clarity: 1;
  material-glass-blur: 4;
  material-glass-bend: 1;
  material-liquid-clarity: 1;
  material-liquid-blur: 0.5;
  material-liquid-bend: 1;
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

If the import has a prefix (`@import "tailwindcss" prefix(tw)`), add `prefix: tw;` to the block too: a plugin can't see the import, and density rescales Tailwind's scale by its prefixed name (`--tw-spacing`). The attributes never take the prefix: `data-surface="hover:up"`, not `tw:hover:up`.

With Vite, add `surfacent/vite` to the Vite config too (`plugins: [surfacent({ css: "src/index.css" }), …]`, with the path of that CSS file). The Tailwind plugin always generates the values at rest; the Vite plugin reads the source for the prefixed ones (`hover:up`, `md:sunken`, `aria-selected:raised`) where Tailwind reads it for classes, `@source` included, generates their CSS and reports invalid attributes with file and line. Without Vite, only values at rest get CSS.

## 3. What changes as soon as it's installed

- **data-surface**: Paints <body> with the ground tone and its ink (background and text color) and sets color-scheme. Every border without a color class (border, divide-y) takes the hairline of the surface it's on. The ground follows a dimmer, `--config-surface-dimmer` on <html>: 0 is the darkest ground, 100 the lightest, anything between works, and the page eases to a new one. Without it a dark system starts at 0 and a light one at 100, and a `dark` class or data-theme="dark" on <html> pins it to 0. A background or text color on <html> or <body> fights it: remove it.
- **data-density**: Redefines --spacing and Tailwind's --text-* sizes on <body> from density-base: at 1 nothing changes. Sets --density-control and --density-inset, the height every control takes and its padding inside (h-(--density-control), px-(--density-inset)), wherever density is.
- **data-text**: Gives <body> the body role: interface text takes its size, line height and the page's ink without an attribute. Placeholders take the faint ink where they are, kept at 2:1 on the fill (a placeholder:text-* class still wins).

Everything else applies only where an attribute is set, so the app can move screen by screen. Check that it still looks right after installing, before converting anything.

## 4. The attributes

This UI is styled by intent: data attributes say what an element is, and the Tailwind plugin `surfacent/tailwind` derives the CSS from global settings in its `@plugin` block, relative to where the element sits. Edit the JSX/HTML source, not the generated CSS.

Every attribute is written the same way: `data-<aspect>="<value> <prefix>:<value> …"`.
- A value is one word. What adjusts it follows after a hyphen: `raised-2`, `red-tint`, `caption-muted`.
- A prefix is any Tailwind variant, stacked as in a class: `md:`, `hover:`, `aria-selected:`, `aria-[current=page]:`, `data-[state=open]:`, `group-hover:`, `md:aria-selected:`, and the project's own `@custom-variant`s; never one that styles something else (`*:`, `before:`), nor `visited:`. States, interaction and breakpoints go inside the attribute this way: `data-surface="flat md:sunken aria-selected:raised hover:up"`. Never let a condition choose the value (`data-surface={on ? "raised" : "flat"}`, a lint error): write the state's prefix instead.
- Each situation, at rest or behind a prefix, has one whole value: what it doesn't say goes back to the default. In `data-surface="raised-2 aria-selected:raised"`, selected is one step, not two. The order of the tokens doesn't matter, nor the order of a situation's prefixes; when two situations apply at once, the one Tailwind applies last wins (`md:` after `aria-*:`, `active:` after `hover:`), and stacked prefixes say it outright (`md:aria-selected:raised`).
- Without a value at rest, only prefixed ones, the element keeps what its context gives until one applies: what that is for each attribute is below.
- Write the attribute as a literal string, or pass one through a prop: a value assembled in code (`${bp}:raised`) gets no CSS, like a Tailwind class put together.
- The attribute wins: on its element, the properties it owns (listed for each attribute) ignore classes, whatever their variant, even with `!important`. Remove the classes it replaces; everything else (layout, spacing, opacity, fonts) stays in classes.

**data-surface** — How the element sits in a physical world: its position on what it's on, and how it moves. Light comes from one direction, above by default: raised catches more of it, sunken less. Attention brings it closer, a press pushes it in.
Why it exists: Fixed backgrounds, shadows and hover colors (bg-white, bg-gray-50, shadow-sm, hover:bg-gray-100) look the same wherever they sit: a card in a modal is the same gray as a card on the page, nesting loses its depth, and every control invents its own hover. A surface states its position instead, and its tone, light and shadow follow from what it sits on; its moves follow one law for every element: attention brings it closer, a press pushes it in.
- `flat`: Same plane as what it sits on: takes that tone, separated only by a hairline. Outlined groups, rows, badges. When: A group on its parent's plane that still needs an edge: outlined panels, table rows, segmented controls, outlined buttons, status badges. Without a visible edge, give it no position.
- `raised`: Sits above what it's on: one step lighter. The higher it is, the more light on the edge facing the light and the longer its shadow. Cards, popovers, buttons. When: Things that sit on top and hold content or take an action: cards, popovers, menus, dialogs, filled buttons. Not layout wrappers, and not every row of a list.
- `sunken`: Recessed into what it's on: one step darker, inner shadow. Inputs, wells, tracks, code. When: What you type into or look into: inputs, search fields, wells, code blocks, progress and slider tracks, a switch's track. Not the body of a card.
- `ground`: Back to the page tone wherever it is nested. Page regions, full-bleed sections. When: Back to the page tone deep in a tree: page regions and full-bleed sections inside a raised shell. Rarely needed.
- `-2`, after raised or sunken (`raised-2`): Two steps instead of one: twice as far from what it sits on (raised-2, sunken-2). When: A raised or sunken part that reaches the edge of an opposite surface it sits in, so one step would bring it back to the tone around that surface: a slider's fill or thumb in its track (raised-2), a switch's knob, a sunken footer flush with a raised card. The toolbar notes these.
- `-3`, after raised or sunken (`raised-3`): Three steps instead of one (raised-3, sunken-3). When: The same, inside a surface that itself takes two steps. Rarely needed.
- `up`, a move, only after a prefix (`hover:up`): Rises from wherever it is, whatever its position says: 60% of a level, so every element rises alike. When: What people point at or focus: hover:up on buttons, clickable cards and rows, focus:up on fields, focus-within:up on a field's wrapper, group-hover:up on a part that rises with its row.
- `down`, a move, only after a prefix (`active:down`): Sinks from wherever it is, by 60% of a level, so every element sinks alike. A raised surface pushed in casts less and less, and past its parent sinks into a recess as deep as it goes. When: What people press or drag: active:down on buttons, toggles, clickable cards and rows; data-dragging:down on a slider's thumb, so it stays pressed while dragged off it.
- `-2` after a move (`up-2`): Two levels instead of one: up-2 travels twice as far as up. When: A move that must stand out more than every other: a featured card that rises twice as far (hover:up-2). Rarely needed: moves are alike on purpose.
- `-3` after a move (`up-3`): Three levels instead of one: up-3 travels three times as far as up. When: Rarer still: a hero element that should leap.
- `/<share>` after a move (`up-2/50`): the share of its distance it travels, 0 to 100. Without one, 60%, the same for every element.
- With only prefixed values: what its context gives until one applies.
- It owns background-color, color, border-color and box-shadow: on the element, the attribute wins over any class for them, whatever its variant and even with !important (bg-white, text-gray-900, border-gray-200, shadow-md, hover:bg-gray-50). Remove those classes: they do nothing there. It owns box-shadow whole, so a ring (ring-2, inset-ring-*, ring-offset-*) or an inset shadow doesn't show on it either: a focus or selection ring there is an outline (outline-2, focus-visible:outline-2), which takes the accent by itself. A border class (border, border-2) keeps its width with the surface's line.
- Its position is flat, raised, sunken or ground, always measured from the parent, at rest or behind a prefix: data-surface="flat md:sunken" is one step below its parent from md on, not below flat, and data-surface="flat hover:sunken" is sunken on hover, one step below its parent, with no move. raised is one step above what it sits on, sunken one step below; raised-2 and raised-3 (sunken-2, sunken-3) take more. Steps go only with raised and sunken.
- One step the other way comes back to the tone around the parent: where the element reaches its parent's edge (a slider's fill or thumb in its track, a switch's knob, a sunken footer flush with a raised card), give it two steps (raised-2).
- Its moves are up and down, only after a prefix, measured from wherever the element is: data-surface="raised hover:up" stays raised on hover and rises from there. A prefix replaces only the part it writes (the position or the move), so a selected tab, data-surface="hover:up active:down aria-selected:raised", still rises on hover. When two moves apply at once, the one Tailwind applies last wins: active: comes after hover:, so a press sinks. A move changes the element's level, and its tone follows. Above the parent, the top edge is lit and it casts, as far as its height, whatever the position: a raised surface's grow as it rises and shrink as it's pushed in, and flat or a ghost that rises casts like a raised surface at the level it reaches; a sunken one that rises casts nothing until it's above its parent. Below the parent it's a recess as deep as it is: a sunken one's deepens as it sinks and fades as it rises, and a raised one pushed in past its parent sinks into one. Flat keeps its line. Its ink is found on every frame for the fill painted then, dark or light, never a gray between. Near the ink switch a move changes the tone less, so its fill doesn't cross the switch, and a press on flat or a ghost shows there mostly in its shallow recess; where a fill does cross (a position behind a prefix, a still surface on a moving one), the ink changes side on that frame, and black or white keep 4.58:1 there.
- Prefer moves for interaction: a move keeps the element's position, while a position behind hover:, focus: or active: replaces it (flat hover:sunken jumps to sunken, measured from the parent, with no move). Attention brings closer, force pushes in: buttons `hover:up active:down`, fields `focus:up`, a field's wrapper `focus-within:up`, a part that rises with its row `group-hover:up`, a slider's thumb `active:down data-dragging:down` (it stays pressed while dragged off it). Moves never apply to a disabled element (disabled, aria-disabled="true") or to anything inside one: a part of a disabled button, an item of an aria-disabled menu, anything in a disabled fieldset but its first legend, which HTML leaves enabled (a checkbox there can turn the fieldset on).
- A move travels 60% of its distance, so every element moves alike; -2 and -3 take two and three levels (hover:up-2). A share after `/`, 0 to 100, sets it for one element: hover:up-2/50 rises one level. Write a share only where an element must move differently from the rest.
- Without a position, only prefixed tokens (data-surface="hover:up active:down"), the element is a ghost: on its parent's level with no fill, line or shadow, as if it had no attribute, and its text keeps the color around it. While it moves it shows its fill and its line at its new level, as flat draws them, faded in with the move; risen, it casts the shadow of the level it reaches. At rest its text is the color around it, whatever that color is (a data-color, a muted data-text, a class's). While a move shows its fill, its text eases to an ink that reads on both what's behind it and its fill, and leaving the move it eases back to the color around it with its fill, never at once. Ghost buttons, menu items, list rows. A prefixed position paints it in that state: data-surface="hover:up active:down aria-[current=page]:raised" is a raised surface on the current page.
- It eases its own paint (background-color, color, border-color, box-shadow) over surface-motion when it changes (a move, a new value behind a prefix, the dimmer), and what sits on it moves with it; nothing eases under prefers-reduced-motion. What its classes change otherwise doesn't ease, as without the attribute. A transition, transition-all, transition-colors or transition-shadow class on it would replace that easing, and so would the duration-*, ease-* and delay-* classes timing them: remove them. A transition-transform or transition-opacity stays while the element animates a transform or opacity, but while it's there the surface's changes don't ease.
- Its color is neutral unless data-color is on the same element. A brand fill or text color on it (bg-indigo-600 text-white) does nothing, since it owns the fill, ink and line: the brand becomes data-color on the same element (accent, a hue, or its -tint), or goes. It owns no radius: corners come from data-corner.
- What sits on it takes its color: text its ink, borders and dividers without a color class (border, divide-y) its hairline, placeholders the faint ink there. Never write a neutral color, as a gray class or a variable: secondary text is data-text="muted".
- A `light` or `dark` class (or data-theme) on a data-surface="ground" gives that region a ground of its own, whatever theme the page has, and everything in it follows; style="--config-surface-dimmer: 40" beside the class puts it anywhere between. Something portaled out of the region to <body> follows the page: give it the same class and ground, or portal it into the region.
- It's relative to where it is in the DOM: a menu or popover portaled to <body> sits on the ground, not on the dialog that opened it. Portal it into its opener (libraries take a `container`), or, where that can't be done, give it one more step: data-surface="raised-2".
- Never repeat a surface on wrappers that are only layout: a new surface is a new level.
- flat, raised, sunken and a moving ghost draw their edge line inside their box (a raised surface on a dark fill only where its top-edge light falls); only the shadows of a surface above its parent fall outside, and ground draws none. A child flush with the edge that paints its own background (a sticky header) covers the line: inset it by 1px (mx-px mt-px).

**data-color** — The element's color: neutral, the accent (the brand color) or a hue color, solid (`red`) or as a tint (`red-tint`). Colors share one chroma, tone and step scale. On a surface it's the fill and all it paints; on anything else, only the ink, kept legible.
Why it exists: Palette classes (bg-blue-500, text-red-600, bg-red-50) pick a value and ignore what's under it: the same badge reads differently on each surface, and every hue needs its own hand-picked shades. A color keeps one chroma, tone and step scale for every hue, so it sits right on any level and its ink stays legible.
- `accent`: The brand color, lit by elevation like any surface: the brand color itself on the page plane, darker where its white text needs it, lighter per level up and darker per level down by Step scale. What sits on it takes accent tones. Primary buttons, switches that are on, links. When: The one action or state that matters most where it sits (the primary button, a switch that is on) and links. Not decoration, and not large areas.
- `neutral`: Back to neutral inside a color: its tone follows elevation again. A switch knob, a white card in a brand section. When: Only inside a colored element, for the parts that stay neutral.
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
- `-tint`, after any value but neutral (`accent-tint`): The color as a dye instead of a pigment: a neutral surface leaning toward the color by Tint strength, with that share of its chroma, and text in the color, kept at 4.5:1 on the tint. Status badges, callouts, soft buttons. When: Soft versions of a color: status badges, callouts, soft buttons, a selected row (red-tint). The solid color is for the main action.
- With only prefixed values: what its context gives until one applies.
- On a surface, data-color is the surface's color: it owns what the surface paints (fill, ink, line), and the surfaces and text inside take tones of that color relative to it. Keep data-surface for its position. Text on a solid color is white, or dark in an app whose color-tone is past 0.7, and no hover, press, position or dimmer changes that: a color too light for white text is painted darker, as little as its hue needs.
- Off a surface (links, icons, labels) it owns the text color and accent-color: the ink of the color, legible first, on the fill behind it: 4.5:1 for text (muted 3:1, faint 2:1), darker on a light fill and lighter on a dark one, as little as it takes, at the color's exact hue with 90% or more of the chroma sRGB holds at that lightness (80% or more with an accent hue from 107° to 109°). Near the middle of the dimmer, where black and white only just reach 4.5:1, text is close to black or white. Marks keep 3:1 and so more of their color: a checkbox, radio, range or progress with data-color="red" has a red mark, and so does SVG content with data-color. text-* and accent-* color classes do nothing there. With data-text, the text's ink is the color: data-text="caption-muted" inside data-color="green" is green, softened.
- Tinted fills (a light colored background with colored text) are the color's tint, with a hyphen: data-color="red-tint" on a surface.
- Mark parts that stay neutral inside a color with data-color="neutral": a switch knob, a white card in a brand section.
- On a ghost (data-surface with only moves), the color is its text at rest and its fill while it moves: data-surface="hover:up active:down" data-color="red-tint" is a soft destructive button.
- Use hue colors for meaning instead of palette colors: red for danger, orange or yellow for warnings, green for success, blue or teal for information.
- Native controls (checkbox, radio, range) and outlines take the accent by themselves, kept at 3:1 on the fill they're drawn on (a surface's own ring, on what it sits on, whatever its color): focus and selection rings are outline-2, with no color class.
- Anything else painted with a color (a chart mark, a bar, an icon's fill) takes data-color on it, which sets its text color, and paints with currentColor: bg-current, fill-current, stroke-current. SVG content is a mark, kept at 3:1; anything else is kept at 4.5:1, like text.
- A state colors with a prefix in the attribute, never with a conditional attribute in JSX: data-color="data-checked:accent" on a switch's track, "aria-invalid:red-tint" on a field, "neutral group-hover:accent" on an icon that lights up with its card. Without a value at rest, the element keeps the color around it, its accent-color and the ink inside until the prefix applies, whatever color class it has. On a surface it colors what sits on it too: give a knob data-color="neutral" to keep it neutral.
- A new color eases over surface-motion where a value applies: its ink and mark (color, accent-color), and on a surface its paint. Without a value it follows the color around it on every frame, without easing after it; when its prefix stops applying (data-color="aria-checked:accent" unchecked), its ink eases back to the color around it, and its mark comes back at once.

**data-material** — What the surface is made of: solid stops the light, glass lets it through, frosted, and liquid, clear. The further it is from what's behind it, the softer that looks, as its shadow is longer. An app can name more in its `@plugin` block.
Why it exists: A translucent fill with a blur (bg-white/70 backdrop-blur-md) reads over what it was tried on and nowhere else, needs another one for the dark page, and every bar picks its own blur. A material says what light does at the surface: glass keeps as much of its own tone as its text needs over anything, from black to white, and its blur and its shadow follow from how high it sits.
- `glass`: Frosted: shows what's behind it, softened, and more so the higher it sits, with its edge bending it like a lens. It keeps as much of its own tone as the text on it needs over anything: the least on a light page, the most near the middle of the dimmer. Its shadow falls where a solid one's does, lighter, since light goes through it. When: What floats over content that moves or shows under it, where a glimpse of it helps: a sticky header, a toolbar over a map or a photo, a menu, a player's controls. Not a card on a plain page, which has nothing to show, nor a page of text.
- `liquid`: Clear: shows what's behind it almost as sharp as it is, and bends it more at its edge. It lets through as much as the text on it can spare, as glass does. When: A few controls over a picture, a video or a map that is the point of the screen: a player's buttons, a close button on a photo, a price on a team's art. Where text sits over other text, glass.
- `solid` (the default: what an element is without the attribute, unless what it sits on makes it part of itself): Stops the light: it hides what's behind it, as any surface does without the attribute. When: Back to solid behind a prefix (glass md:solid), or a part of a sheet that must hide what's behind it. A surface that isn't on glass is solid without it.
- With only prefixed values: `solid` until one applies.
- It goes on a surface, beside data-surface, which still gives its position, its ink and its shadow; without data-surface it does nothing.
- Text on glass reads over anything, and nothing has to be done for it: glass keeps enough of its own tone for the ink on it to have 3:1 over the worst that could be behind it, black or white, and every ink, line and color there is found for that. That's two thirds of what text keeps on a solid surface, so what's small and has to be read (a paragraph, a caption, a price) sits on a `raised` piece on the sheet, or not on glass. Never add a scrim, a text shadow or a darker fill, and never set how clear one element is.
- Text in a color has no contrast to spare for it on glass, so it comes out black or white, whatever its data-color; an icon keeps some of its color. A status that has to show its color sits on a `raised` piece on the sheet.
- How much glass lets through depends on its tone. A solid color sits where it lets the least through, so glass of one is nearly solid: colored glass is a tint, data-color="accent-tint".
- What doesn't stand out of a sheet is part of it: on glass, `flat` is a line, `sunken` a recess and a ghost's hover a tone of it. A `raised` surface, one with another data-color and `ground` are solid pieces, and so is everything on them. `data-material` on one of them makes it a sheet of its own, and `solid` closes a part.
- How high it sits says how soft what's behind it looks: its material's blur, and as much again for each level above the ground, so `hover:up` softens it a little more. Its shadow falls where a solid surface's does, as dark as the sheet is opaque.
- An app names more materials in its `@plugin` block, each by what it changes from glass: `material-fog-clarity: 0.4; material-fog-blur: 30;` makes data-material="fog". Use the ones the app has, and never name one for a single element.
- Glass and liquid bend what's behind them along their edge, like a lens, and take their light there (`material-glass-bend`, `material-liquid-bend`). That takes `import "surfacent/material"` once in the app's client entry: without it, or without WebGL, they are a plain blur. With it, a small neutral sheet (a bar, a button) also turns dark or light, its text with it, where what's behind it is too dark or too light for the page's side.
- The sheet is painted on the element's ::before, so before:* classes do nothing on it. The element is `relative` unless a class places it (fixed, sticky, absolute), it needs no border class (the surface draws its line), and one that scrolls takes its overflow from a class (overflow-y-auto).
- Under prefers-reduced-transparency and in forced colors every material is solid.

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
- With only prefixed values: `concentric` until one applies.
- It owns border-radius, all four corners: on the element it wins over any rounded-* class, whatever its variant (rounded-lg, rounded-t-none, md:rounded-xl). Remove them. Keep padding, layout, borders and colors.
- Only data-corner sets a radius: data-surface never does. An element without data-corner keeps its rounded-* classes, and the shapes inside don't see it.
- concentric follows the nearest ancestor with data-corner: its radius minus the padding between them, at least Minimum × its radius. Any other value is a radius of its own, and the shapes inside follow it.
- A breakpoint or a state switches the radius with a prefix: data-corner="0 md:1" is square on phones and rounded from md. With only prefixed values (data-corner="md:1"), the shape is concentric until one applies.
- The space between a shape and what sits in it comes from Tailwind padding classes (p-*, px-*, pt-*…, with their variants and arbitrary values): keep padding in classes, not inline styles or custom CSS. A percentage (p-[5%]) doesn't count either: it's a share of the width of the shape's containing block (what the shape sits in), which what sits in the shape can't read, so use a length (p-12, p-[48px]) where the curve should follow it.
- A wrapper without data-corner hides the padding it adds between two shapes: give it data-corner="concentric"; it has no paint, so its radius never shows.
- A child flush with a shape's edge that paints its own background (an image, a header) follows the shape's curve with data-corner="concentric".

**data-density** — How much room the element and everything inside take, relative to its context: padding, gaps, control sizes and text. Set it on a region, not on each control.
Why it exists: Size classes on every control (h-8, px-3, text-sm) make a dense toolbar and a roomy form impossible to change together. Density belongs to a region: everything inside scales with it.
- `tighter`: Two steps denser than its context: less padding and gaps, smaller controls and text. Dense tables, inspectors. When: Data-heavy regions where scanning matters more than reading: dense tables, inspectors, logs.
- `tight`: One step denser than its context. Toolbars, sidebars, menus, secondary panels. When: Chrome around the content: toolbars, sidebars, menus, secondary panels.
- `same` (the default: what an element is without the attribute): As dense as its context. When: The default: leave it unset. Behind a prefix, it brings a region back to its context's density (tight lg:same).
- `loose`: One step roomier than its context. Forms, settings, onboarding. When: Regions people fill in or read slowly: forms, settings, onboarding.
- `looser`: Two steps roomier than its context. Heroes, empty states, landing sections. When: Moments that need air: heroes, empty states, landing sections.
- With only prefixed values: `same` until one applies.
- Density is a context: set it on the region (a toolbar, a sidebar, a card, a form), not on each control. Everything inside follows it.
- It owns no property and replaces no classes: it changes the scale (--spacing and Tailwind's text sizes) that padding, gap, size and text classes read, on the element and inside it, so they stay as they are and scale with it. The text the region inherits is the role around it at the region's density, so plain text in a tight region is data-text="body" there (13px), and text a class sized around it keeps its distance from that role, rescaled by the square root of the change (a class on the region still wins). Keep them on the spacing scale (h-(--density-control), size-4) and text roles: arbitrary values (p-[13px], text-[11px]) don't follow.
- A breakpoint or a state switches the density with a prefix, relative to the context like the value at rest: data-density="tight lg:same" is tight below lg. With only prefixed values (data-density="lg:loose"), the region is as dense as its context until one applies.
- Steps are relative to the context: tight inside a tight region is tighter.
- Never choose a height. Every control people use in a row (button, field, select, segmented control, tab, menu item, list or nav row, icon button) has the control height: h-(--density-control), or size-(--density-control) when square. There are no small or large sizes: a smaller or larger control is data-density on its region, or on it.
- A part that divides a control's surface (a segmented control's items, a button inside a field) fills it: h-full (h-full aspect-square when square). The control's padding sets its size: h-(--density-control) p-1 leaves the control height minus two p-1.
- A mark drawn inside a control's box (a slider's track and thumb, a checkbox, a radio, a switch, an icon) follows the text like an icon: size-4 beside body text, or a fraction of it for a track. The box itself still has h-(--density-control): a slider's control element is h-(--density-control) with the track centered, so it lines up with a field beside it and keeps a full-height target.
- What isn't a control has no height: cards, panels, badges and chips in text take their content and padding.
- Gaps and paddings stay Tailwind classes, chosen by relation from a few steps: gap-1.5 or gap-2 between the parts of one thing (an icon and its text, a label and its field), gap-3 between the items of a set (gap-x-6 side by side), gap-6 between groups, gap-12 between the sections of a page. A container's padding is larger than the gap inside it.

**data-text** — What the text is: a role that sets its size, line height, letter spacing and, for titles, weight, and how much it stands out: its ink, after a hyphen (caption-muted) or alone (muted). Everything inside inherits it until another role.
Why it exists: Size, weight and gray classes chosen per element drift apart, so two card titles end up at two sizes. A role says what the text is; its size, line height, tracking, weight and ink come from the role and from the density around it.
- `display`: The page title, or a hero line. Once per page. When: The one page title or hero line, at most once per page.
- `figure`: A number that is the point: a total, a stat, a price. When: A number that is the content itself: a total, a stat, a price. Not a number inside a sentence.
- `title`: The title of a section or a dialog. When: The title of a page section or a dialog.
- `heading`: The title of a card, a group or a list item. When: The title of a card, a group or a list item, however short.
- `body`: The app's text, which <body> has: controls, fields, menus, table cells. When: Interface text: buttons, fields, menu items, table cells, navigation. <body> has it, so most text never names it: write it only to come back to it inside another role, or behind a prefix (muted aria-[current=page]:body).
- `prose`: Paragraphs: body size, with room between lines. When: Text meant to be read: descriptions, paragraphs, help text longer than a line.
- `caption`: Secondary text: hints, metadata, timestamps, badges. When: Supporting text: hints, metadata, timestamps, badges.
- `-muted`, after any value or alone (`display-muted`, `muted`): Secondary text: the full ink where it is, softened. Descriptions, details under a title. When: Secondary text under or beside the main one: descriptions, details under a title (prose-muted, caption-muted).
- `-faint`, after any value or alone (`display-faint`, `faint`): Tertiary text: softer still. Timestamps, metadata, placeholders, hints. When: Tertiary text: timestamps, metadata, placeholders, hints (caption-faint).
- With only prefixed values: what its context gives until one applies.
- Pick a role by what the text is (a card title is heading however short), not by the size you want.
- It owns font-size, line-height, letter-spacing and color, and font-weight on display, figure, title and heading: on the element, the attribute wins over any class for them, whatever its variant (text-sm, leading-6, tracking-tight, text-gray-500, font-semibold on a title). Remove those classes. font-medium on body or caption stays: only titles own their weight, and only where they apply, so a <b data-text="caption hover:heading"> is bold at rest.
- Set it on the element that holds the text, or on a container: everything inside inherits it until another data-text. <body> has the body role, so interface text needs no attribute.
- Its ink follows the role after a hyphen, or stands alone and keeps the role around it: data-text="caption-muted" for secondary text, data-text="faint" for tertiary text in the role around it. An ink alone behind a prefix is the role around it too: data-text="caption hover:muted" is the role around it, muted, on hover. No ink is full ink. One ink at most: never muted and faint together.
- The ink is a share of the full ink where the text is: the ink of its surface, or the color of a data-color around it (or on it), kept legible: muted never under 3:1 against the fill it's on and faint never under 2:1, so muted text on an accent button stays readable, on any fill and any hue, at every setting: the browser blends it with the fill channel by channel in sRGB's encoding, and a lighter ink's share is found from both colors' channels. Never write a text color: muted inside muted is the same muted.
- A state or a breakpoint switches the role and ink with a prefix: data-text="caption-muted aria-selected:caption" is full ink when selected, data-text="muted aria-[current=page]:body" on a nav link. A role without an ink is full ink, and a role that isn't a title gives a title's weight up: data-text="heading hover:body" has its font-* class's weight on hover, or the one around it. With only prefixed values, the text keeps its role and ink around it until one applies, and declares no weight: inside a title it has the title's unless a font-* class gives it its own. A new ink eases over surface-motion, through its share, and is worked out on every frame from the surface it's on, so it follows a surface whose fill crosses the ink switch, but not through a resting ghost between them: there it eases after that surface, under 4.5:1 for about 200ms. Sizes change at once.
- Keep font-mono, font-medium on labels, uppercase, tabular-nums and truncation: a role owns size, line height, letter spacing, the weight of titles and the text color. A brand or status color comes from data-color on the element or around it: a text-* color class does nothing where data-text is.
- Sizes follow density: interface text in a tight toolbar is smaller, and a caption next to it shrinks in proportion.

## 5. From classes to attributes

Convert an element in one go: set its attribute, remove the classes it replaces, and convert the neutral colors inside it. The attribute wins over classes on what it owns (a surface's fill, ink, line and shadow, the blur behind it, a radius, a text's size and ink), whatever their variant or `!important`, so an element shows the attribute as soon as it has it; the classes it replaces are left doing nothing, and removing them is part of converting. That goes for a brand color too: on an element that gets data-surface or data-text, bg-indigo-600 or text-white does nothing, and the brand becomes data-color on the same element. States, hovers and breakpoints become prefixes inside the attribute, never a value a condition picks (the lint reports it as an error): `data-surface={selected ? "raised" : "flat"}` is `data-surface="flat aria-selected:raised"`, and `hover:bg-gray-100 active:bg-gray-200` is `hover:up active:down`. An attribute eases what it paints over surface-motion, on its own element, so the transition classes that would replace that go too: transition and transition-all, transition-colors where data-surface, data-color or data-text is set, transition-shadow where data-surface is, and the duration-*, ease-* and delay-* classes that time them. A transition class that stays replaces the attributes' easing while it's there: transition-colors where data-corner is set but none of those three, transition-shadow without data-surface, and a transition-transform or transition-opacity while the element still animates a transform or opacity; that one goes with the active:scale-* that active:down replaces.

### data-surface

Replaces backgrounds (bg-white, bg-gray-*, bg-neutral-*, dark:bg-*; a brand fill becomes data-color on the same element), the text color on it (text-gray-*, text-white, dark:text-*), border, divide and ring colors, box shadows and rings (shadow-*, inset-shadow-*, ring-*, ring-offset-*), and hover, focus and active styling (hover:bg-*, focus:bg-*, active:bg-*, hover:shadow-*, hover:-translate-y-*, active:scale-* and the like) with the transition-*, duration-*, ease-* and delay-* classes that timed it.

- Cards, popovers, dialogs, menus and filled buttons: `raised`. Remove bg-white and shadow-*.
- A menu or popover is relative to where it is in the DOM: portaled to <body>, it sits on the ground, not on the dialog that opened it. Portal it into its opener (libraries take a `container`), or, where that can't be done, give it one more step: data-surface="raised-2".
- Outlined groups, rows and chips that keep the tone of what they sit on: `flat`. Remove their border-gray-* (the hairline is drawn for them).
- Inputs, wells, tracks and code blocks, darker and recessed: `sunken`.
- Page regions and full-bleed sections back on the page tone: `ground`. Layout-only wrappers get nothing.
- A region that keeps one theme whatever the page has (a dark footer on a light page, a preview pinned to light): `ground`, with the `dark` or `light` class (or data-theme) on the same element. Everything in it follows that ground.
- Hover, focus and press styling becomes moves after the position: buttons, clickable cards and rows `hover:up active:down` (data-surface="raised hover:up active:down"), fields `sunken focus:up`, a field's wrapper around an input `focus-within:up`. Ghost buttons, menu items and list rows, with no fill at rest, take the moves alone: data-surface="hover:up active:down". Remove hover:bg-*, active:bg-*, focus:bg-*, hover:shadow-*, active:scale-* and hover:-translate-y-*, and the transition-*, duration-*, ease-* and delay-* classes that timed them: the surface eases its own paint over surface-motion, and a transition class on it would take that away. A transition-transform or transition-opacity stays while the element still animates a transform or opacity (the toolbar's instruction adds a line: while it's there, the surface's changes don't ease); it goes with the active:scale-* that active:down replaces.
- A surface owns box-shadow whole: a ring or an inset shadow (ring-*, inset-ring-*, ring-offset-*, inset-shadow-*) doesn't show on it. A focus or selection ring there is an outline, which takes the accent by itself: focus-visible:ring-2 becomes focus-visible:outline-2, and a selected card's aria-selected:ring-2 becomes aria-selected:outline-2. A ring-1 drawn as a card's border goes: the surface draws its line.
- A surface that changes with a state takes the state's Tailwind variant as a prefix in the attribute: data-surface={selected ? "raised" : undefined} becomes data-surface="aria-selected:raised" (aria-[current=page]:, data-checked:, data-[state=open]: and any other variant work the same), and a breakpoint is md:sunken. Never choose the value in JSX.
- Inside a surface, lines lose their color class: border-gray-* → border, divide-gray-* → divide-y (they take the surface's hairline). Text colors become text roles and inks (see data-text).
- There's no dark palette to keep: every tone follows the dimmer. Delete dark:bg-*, dark:text-* and dark:border-* as you go. A theme switch sets `--config-surface-dimmer` on <html> (0 to 100) instead of a class; to keep `dark:` utilities and native controls in step, it also sets the `dark` class and color-scheme while the ground is below 0.5637, where the page's ink turns light.

### data-color

Replaces colored fills and text on the element: brand and palette backgrounds (bg-accent, bg-blue-600, bg-red-500, bg-emerald-*…) with text-white, tinted backgrounds (bg-red-500/10, bg-emerald-50…) with their colored text, the hover:/active: variants of both, or colored text and icons (text-accent, text-red-600, text-emerald-500…).

- Brand fills (bg-indigo-600 text-white and the like): data-color="accent" on the surface, and the classes go, since the surface owns the fill and ink. Set color-accent-hue, color-chroma and color-tone in the @plugin block to the brand color. Their hover and active shades (hover:bg-indigo-700) are moves on data-surface: hover:up active:down.
- Status fills (bg-red-600, bg-green-500): the hue (`red`, `green`…). Light status backgrounds with colored text (bg-red-50 text-red-700): the hue's tint (`red-tint`).
- Colored text and icons without a fill (links, status words): data-color on the element itself, no surface.
- A color that comes with a state (data-[state=checked]:bg-indigo-600, aria-invalid:border-red-500) is a prefix in the attribute: data-color="data-checked:accent", data-color="aria-invalid:red-tint". Never choose the value in JSX.

### data-material

Replaces backdrop filters (backdrop-blur-*, backdrop-saturate-* and the like) on a surface, with the translucent fill they came with (bg-white/70, dark:bg-black/50), which data-surface already owns.

- A translucent panel with a blur (bg-white/70 backdrop-blur-md, dark:bg-black/50, supports-[backdrop-filter]:bg-background/60): `glass`, beside its data-surface. The blur and the translucent fill go, on every theme.
- A header that turns translucent once the page scrolls takes that state's prefix: data-material="data-scrolled:glass", solid until then.
- A scrim behind a dialog (bg-black/40, with a blur or without) isn't a surface: it stays in classes.

### data-corner

Replaces border-radius utilities (rounded, rounded-*, rounded-t-*, rounded-s-* and the like).

- Every rounded element gets data-corner instead of rounded-*: a shape that starts a tree (a card at the top of a page, a dialog, a popover) data-corner="1", or another multiple of the base radius; one inside a shape that should follow its curve (a card in a panel, a button in a card, an image) `concentric`. Pills: `pill`. Flush or attached shapes: `0`.
- A radius that changes at a breakpoint or with a state is a prefix in the attribute: rounded-none md:rounded-xl becomes data-corner="0 md:1".
- Keep paddings as Tailwind classes (p-*, px-*…): they're the distance the corners subtract. A wrapper that adds padding between two shapes gets data-corner="concentric".

### data-density

- Remove size props and size variants from components: each keeps one base size, the medium one.
- A small variant becomes data-density="tight": on the region that holds them (a toolbar, a table, a sidebar), or on one control that should recede. A large one becomes `loose`. Sizes that change at a breakpoint are a prefix: data-density="tight lg:same".
- Keep spacing, sizes and text on Tailwind's scale (p-3, gap-2, size-4); move arbitrary values (h-[34px], p-[13px]) to the nearest step, or they won't follow.
- Control heights become h-(--density-control): h-8, h-9 and h-10 on buttons, fields, selects, tabs, menu items and list rows, size-8 or size-9 on icon buttons (size-(--density-control)). Parts with their own height inside a control (h-7 items in a segmented control) become h-full.

### data-text

Replaces text size, line height and letter-spacing classes (text-xs … text-9xl, text-[…px], leading-*, tracking-*), font-semibold or font-bold on display, figure, title and heading, which set their weight, and neutral text colors (text-gray-*, text-neutral-*…), which the -muted and -faint inks replace.

- text-xs → caption; text-sm → body (interface text, the default: no attribute) or prose (paragraphs); text-base → prose; text-lg → heading; text-xl → title; text-2xl → figure for numbers, title otherwise; text-3xl and up → display.
- Remove leading-*, tracking-* and the font-semibold or font-bold of titles. Keep font-medium on labels.
- Ink: text-gray-500/600 → -muted; text-gray-400 → -faint, after a role or alone (data-text="caption-muted", data-text="muted"). Full ink has no suffix.
- Text that changes with a state or a breakpoint takes a prefix in the attribute: a tab's text-gray-500 aria-selected:text-gray-900 becomes data-text="caption-muted aria-selected:caption".
- <body> has the body role: remove text sizes and text colors set on the app's root.

## 6. Order

1. Install, and check the app (section 3).
2. Shared components first: buttons, inputs, selects, cards, badges, menus, dialogs, tabs. One change there reaches every screen. This is where size props go: one size each, and data-density for the rest.
3. The app shell: the page ground, sidebar, header and main regions.
4. Screens, one at a time: cards, lists, tables, forms.
5. Finish (section 8).

## 7. What's required and what isn't

- Required: the plugin, and on every element you convert, the attribute instead of the classes it replaces, with its states as prefixes inside it.
- Not every element needs one: layout wrappers (flex, grid, gaps, positioning), icons, images, charts and third-party widgets stay as they are. Never repeat an attribute on a wrapper that only does layout.
- Keep layout and spacing classes (flex, grid, gap-*, p-*, m-*, w-*, h-*): surfacent reads paddings, it doesn't replace them.
- Optional: the surfacent toolbar (development only), for people to pick an element and send you its intent; turning off Tailwind's scales at the end (section 8); fonts and other @theme choices.

## 8. Finish

Search for what's left. Each match is either converted or a deliberate exception (brand artwork, charts, third-party code):

```bash
rg -n -e '\b(dark:)?(bg|border|divide|ring)-(white|black|gray|neutral|zinc|slate|stone)(-[0-9]+)?\b|\bshadow(-[a-z0-9]+)?\b|\b(hover|active|focus):(bg|shadow|scale|-?translate)-' src   # data-surface
rg -n -e '\b(bg|text|border|ring|fill|stroke)-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]+\b' src   # data-color
rg -n -e '\bbackdrop-(blur|brightness|contrast|filter|grayscale|hue-rotate|invert|opacity|saturate|sepia)\b' src   # data-material
rg -n -e '\brounded(-|\b)' src   # data-corner
rg -n -e '\b(p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|w|h|size|min-w|min-h|max-w|max-h|top|right|bottom|left|inset)-\[[0-9]' src   # data-density
rg -n -e '\btext-(xs|sm|base|lg|[2-9]?xl)\b|\btext-\[[0-9]|\btext-(gray|neutral|zinc|slate|stone)-[0-9]+|\bleading-|\btracking-' src   # data-text
```

Then check every attribute: `npx surfacent lint` lists, with file and line, values that don't exist, suffixes where they don't fit, prefixes that aren't Tailwind variants, and values a condition picks (in JSX, a template or a class joiner like clsx), and exits with an error while there are any. Tokens put together in code and prefixes that repeat the value at rest are warnings. Run it in CI too.

Then lock it in, so the old classes can't come back: add `strict: 1;` to the `@plugin` block (or turn on Strict in the toolbar's settings). It turns off Tailwind's `--shadow-*`, `--inset-shadow-*`, `--color-*`, `--radius-*`, `--text-*` scales, which the attributes replace. Every named color goes with the palette, white and black too, so what's left of them (a scrim's bg-black/40, a gradient's from-* and to-*) takes an arbitrary value (bg-[#000]/40) or bg-current first.

## 9. Keep it this way

Add this to the app's AGENTS.md or CLAUDE.md, so later changes follow surfacent too:

```md
## Styling with surfacent

Elements say what they are with data attributes (data-surface, data-color, data-material, data-corner, data-density, data-text), and surfacent's Tailwind plugin (`surfacent/tailwind`) derives colors, radii, sizes and text from its `@plugin` block, relative to where each element sits. In new UI, don't write neutral or brand colors (bg-white, bg-gray-*, text-gray-*, border-gray-*, bg-indigo-600: data-color names a color), shadows and rings, backdrop blurs, hover colors, transitions of what the attributes paint, rounded-*, text sizes or size props: set the attribute. States, interaction and breakpoints go inside it with Tailwind's prefixes (`data-surface="raised hover:up active:down"`, `data-color="aria-invalid:red-tint"`, `data-corner="0 md:1"`), never as a value a condition picks.

Prompts from the surfacent toolbar say things like `Set data-surface="raised" on this element` with a source location. Edit that element: add the attribute and remove the classes the prompt says it now owns.
```

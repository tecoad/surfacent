# surfacent's API: the mental model and every name

Everything an app can use, with every value. The aspects in this folder define it; this document is how people and agents learn it. The README is the short version: what surfacent is, why it exists and how to start. After the API come [examples](#examples), the [setup](#setup) in full, [the toolbar](#the-toolbar) and the [agents' tools](#agents-mcp).

**Keep it exact.** Whenever you add, rename or remove an attribute, a value, a suffix, a move, a prefix rule, a lint check, a public variable, a configuration variable or a setting, or change how one of them works, update this document in the same change: the mental model when a rule changes, the tables always, every value spelled out (no "…", no ranges of names). `packages/core/test/inventory.test.ts` fails when something the registry defines is missing here, when something listed here is gone, when a lint check's severity here isn't the lint's, or when a name breaks the taxonomy below; `packages/core/test/texts.test.ts` checks that this document, the README, the migration prompt and the agents' guides say what the code does. A `/docs` page will document the same and must follow it too; it doesn't exist yet.

## The mental model

surfacent controls visual consistency globally. Elements state intents; the plugin derives every color, radius, size and shadow from a few settings, relative to where each element sits. Each aspect (surface, color, material, corner, density, text) owns one attribute, everything surfacent adds is named by its aspect, and the shape of a name says its role:

| Shape | Role | Example |
| --- | --- | --- |
| `data-<aspect>="<token> …"` | What the element is, in every situation: at rest, in a state, at a breakpoint, while it's pointed at or pressed. The app writes it. | `data-surface="raised hover:up active:down"` |
| `--<aspect>-<name>` | A value a component reads, with Tailwind's `(--var)`. | `h-(--density-control)` |
| `--config-<aspect>-<name>` | Configuration: the settings (the `@plugin` options, which the toolbar edits) and the dimmer on `<html>`. Written once for the page, never in a component. | `--config-surface-step` |
| `--_<aspect>-<name>` | Internal: never read or write it, it can change. | |

Two configuration variables have no aspect: `--config-strict`, which says whether the build turned strict on, and `--config-paint`, which turns the page's paint off.

The rules:

- **The attribute is the whole API.** surfacent adds no classes. A state, a breakpoint or an interaction is a Tailwind prefix inside the attribute (`data-surface="flat md:sunken aria-selected:raised hover:up"`), so every variant works, a new state needs nothing new, and nothing is chosen in JSX.
- **Every intent is relative to its context.** A value is measured from the nearest ancestor with the same attribute; nothing renders a fixed color or size. That's where the element is in the DOM: a menu portaled to `<body>` sits on the ground, not on the dialog that opened it. Portal it into its opener (libraries take a `container`), or, where that can't be done, give it one more step (`raised-2`).
- **The attribute wins.** On its element, what an aspect owns (a fill, an ink, a line, a shadow, a blur of what's behind, a radius, a text size) ignores every class, whatever its variant, even with `!important`, so migrating is adding attributes. It eases only what it paints: what the classes change otherwise behaves as without the attribute. See "Precedence".
- **What surfacent paints has no public name.** No variable exposes fills, inks, lines or shadows: see "Painted for you". Only what a component has to write is public: the two density variables.
- **Legibility first.** Every ink is found for the fill behind it (on glass, for the worst that could be behind that), at every tone and dimmer and at every setting inside its range, and on every frame of a change (the limits left are in "Painted for you"): text keeps 4.5:1 (muted 3:1, faint 2:1), marks and outlines 3:1, and on glass two thirds of each, 3:1 for text. Every color stays inside sRGB at rest, with 90% or more of the chroma sRGB holds at its lightness, up to `color-chroma` (80% or more with an accent hue from 107° to 109°).
- **A wrong value doesn't pass silently.** A misspelled class disappears without a word; a wrong attribute is reported with its file and line. See "Lint".

## Syntax

```
data-<aspect>="<value> <prefix>:<value> …"
```

A token is a word behind any number of prefixes: `raised`, `md:sunken`, `md:aria-selected:raised`, `hover:up-2/50`.

- **A word is one value.** What adjusts it follows with a hyphen, as a suffix: `raised-2`, `red-tint`, `caption-muted`. A value takes one suffix at most, and only one listed for it in "Attributes". The text's inks also stand alone (`muted`, `faint`) and keep the role around them.
- **A prefix is any Tailwind variant**, stacked as in a class: `md:`, `hover:`, `aria-selected:`, `aria-[current=page]:`, `data-[state=open]:`, `data-checked:`, `group-hover:`, `group-hover/card:`, `peer-checked:`, `has-checked:`, `in-focus:`, `not-first:`, `max-md:`, `min-[900px]:`, `@md:`, `motion-safe:`, `dark:`, `print:`, `md:aria-selected:`, and the project's own `@custom-variant`s and plugin variants (`addVariant`). Never the project's Tailwind prefix: with `prefix(tw)` the attribute still says `hover:up`. Never a variant that styles something other than the element, nor one that needs a visited link (`visited:`, `group-visited:`, `[&:visited]:`): browsers take only a link's colors from `:visited`, so to the attributes no link is visited. A negation that tests `:visited`, however it's written (`not-visited:`, `[&:not(:visited,:hover)]:`, `[&:not(:is(:link,:visited))]:`), has a dead `:visited` part, which every element passes: the lint warns, and with nothing else left it's the same as no prefix. A list that takes other links too, with no negation (`[&:is(:link,:visited)]:`, a `@custom-variant` of `&:link, &:visited`), takes every link (see "Lint"). `hover:` only applies on devices that hover, so a tap leaves nothing raised.
- **A move only comes after a prefix.** The surface's `up` and `down` move the element from wherever it is, so they need a situation to happen in: `hover:up`, never `up` alone. `-2` and `-3` take two and three levels, and `/<share>`, a whole number from 0 to 100, the part of that distance the element travels: `hover:up-2/50`. Only a move takes a share: a position stays in whole steps, the app's rhythm.
- **Each situation has one whole value.** What a situation doesn't say goes back to the default, not to the value at rest: in `data-surface="raised-2 aria-selected:raised"`, selected is one step, not two; in `data-text="caption-muted hover:caption"`, the hover is full ink; in `data-text="heading hover:body"`, the hover gives up the title's weight. A surface has two parts, its position and its move, and a prefix replaces only the part it writes: `raised hover:up` stays raised on hover and rises from there, and `raised hover:raised` changes nothing.
- **Order and whitespace don't matter.** `md:sunken flat` is `flat md:sunken`, and a situation is its prefixes in any order: `md:aria-selected:raised` and `aria-selected:md:raised` are the same token. HTML's whitespace separates tokens (spaces, tabs, line breaks, carriage returns, form feeds), any run of it counting as one space; any other space inside a value, like a no-break space, is an error.
- **Two situations at once: the one Tailwind applies last wins**, in Tailwind's class order (the order of the CSS it writes), whatever the specificity a class with the same variants would have. `md:` comes after `aria-*:`, so `flat aria-selected:raised md:sunken` is sunken when it's selected at `md`, where classes would let the `aria-selected:` one win; `active:` comes after `hover:`, so a press sinks. Stack the prefixes to say it outright: `md:aria-selected:raised`.
- **No value at rest is a value too.** With only prefixed tokens, the element keeps what its context gives until a prefix applies; what that is for each attribute is in "Attributes".
- **The CSS comes from the code as written.** Every word at rest always has CSS, so a value passed through a prop works (`<Card surface="raised">` with `data-surface={surface}` inside). A prefixed token gets CSS wherever it's written whole, the way Tailwind finds classes: in an attribute, a prop (`<Tab surface="aria-selected:raised">`), an object (`{ "data-surface": "md:raised" }`), in HTML, JSX, Vue, Svelte, Astro, MDX or a server template, in a comment or a Markdown code block too. A token built in code (`` data-surface={`${bp}:raised`} ``) gets none, like a class put together. A value a condition picks (`data-surface={on ? "raised" : "flat"}`) gets its CSS, but it's a lint error: write the state's prefix.
- **The code is read where Tailwind reads it.** From the Vite root (or the folder `surfacent lint` gets), following the CSS's `@source`, `@source not` and `source()`, and links, but never into a folder the walk is already in. It skips the folders Tailwind skips, `.git`, `.hg`, `.jj`, `.next`, `.parcel-cache`, `.pnpm-store`, `.svelte-kit`, `.svn`, `.turbo`, `.venv`, `.vercel`, `.yarn`, `__pycache__`, `node_modules` and `venv`, and what `.gitignore` ignores: build output (`dist`, `build`) is read unless `.gitignore` leaves it out.

## Attributes

| Attribute | Values | Suffixes | Moves | Relative to |
| --- | --- | --- | --- | --- |
| `data-surface` | Positions: `flat`, `raised`, `sunken`, `ground` | `-2`, `-3`, on `raised` and `sunken` | `up`, `down`, only after a prefix, with `-2`, `-3` and `/<share>` | A position: the parent, always, at rest or behind a prefix. A move: the element's own position. |
| `data-color` | `accent`, `neutral`, `red`, `orange`, `amber`, `yellow`, `lime`, `green`, `emerald`, `teal`, `cyan`, `blue`, `indigo`, `violet`, `purple`, `fuchsia`, `pink`, `rose` | `-tint`, on every value but `neutral` | — | The light where it is. |
| `data-material` | `glass`, `liquid`, `solid`, and the materials an app names (see "Material") | — | — | What's behind it: the higher the surface sits, the softer that looks. |
| `data-corner` | `concentric`, `0`, `0.25`, `0.5`, `0.75`, `1`, `1.25`, `1.5`, `2`, `pill` | — | — | The radius of the shape it sits in. |
| `data-density` | `tighter`, `tight`, `same`, `loose`, `looser` | — | — | The density of the region it's in. |
| `data-text` | Roles: `display`, `figure`, `title`, `heading`, `body`, `prose`, `caption`; and the inks alone: `muted`, `faint` | `-muted`, `-faint`, on every role | — | The role and ink around it. |

Every word, spelled out:

| Attribute | Every word | Every move, only after a prefix |
| --- | --- | --- |
| `data-surface` | `flat`, `raised`, `raised-2`, `raised-3`, `sunken`, `sunken-2`, `sunken-3`, `ground` | `up`, `up-2`, `up-3`, `down`, `down-2`, `down-3`, each also with `/<share>` |
| `data-color` | `accent`, `accent-tint`, `neutral`, `red`, `red-tint`, `orange`, `orange-tint`, `amber`, `amber-tint`, `yellow`, `yellow-tint`, `lime`, `lime-tint`, `green`, `green-tint`, `emerald`, `emerald-tint`, `teal`, `teal-tint`, `cyan`, `cyan-tint`, `blue`, `blue-tint`, `indigo`, `indigo-tint`, `violet`, `violet-tint`, `purple`, `purple-tint`, `fuchsia`, `fuchsia-tint`, `pink`, `pink-tint`, `rose`, `rose-tint` | — |
| `data-material` | `glass`, `liquid`, `solid`, and each material an app names | — |
| `data-corner` | `concentric`, `0`, `0.25`, `0.5`, `0.75`, `1`, `1.25`, `1.5`, `2`, `pill` | — |
| `data-density` | `tighter`, `tight`, `same`, `loose`, `looser` | — |
| `data-text` | `display`, `display-muted`, `display-faint`, `figure`, `figure-muted`, `figure-faint`, `title`, `title-muted`, `title-faint`, `heading`, `heading-muted`, `heading-faint`, `body`, `body-muted`, `body-faint`, `prose`, `prose-muted`, `prose-faint`, `caption`, `caption-muted`, `caption-faint`, `muted`, `faint` | — |

### Surface

- `flat` takes the tone of what it sits on and draws the line around it: outlined groups, rows, badges. `raised` is one step lighter than what it sits on, `sunken` one step darker, and `-2` and `-3` take more. `ground` goes back to the page tone at any depth, inside a colored surface too (`data-color` on the ground itself keeps its color).
- A step the other way comes back to the tone around the parent: where an element reaches the edge of an opposite surface it sits in (a slider's fill in its track, a switch's knob, a sunken footer flush with a raised card), it takes two steps, `raised-2`.
- **Without a position** (only prefixed tokens) the element is as if it had no attribute: on its parent's level, with no fill, line or shadow, and its text keeps the color around it. That's the ghost button: `data-surface="hover:up active:down"`. While it moves it shows its fill and its line at its new level, as flat draws them, faded in with the move; risen, it casts the shadow of the level it reaches, like a raised surface there (on the page, a 1.8px drop at 0.6 levels). At rest its text is the color around it, whatever that color is (a `data-color`, a muted `data-text`, a class's), followed frame by frame. While a move shows its fill, its text eases to an ink found for whichever of what's behind it at rest and its fill leaves less contrast, so it reads on both; leaving the move, it eases back to the color around it with its fill, never at once (inside `data-color="red"` at dimmer 100, from L 0.210 hovered back to the red's 0.561). A ghost whose fill lands across the ink switch from what's behind it (a solid `accent` ghost on a dark page) follows its fill frame by frame instead, as a position does. A prefixed position paints it in that state: `hover:up active:down aria-[current=page]:raised`.
- A position behind a prefix is measured from the parent too: `flat hover:sunken` is sunken on hover, one step below the parent, with no move, and `flat md:sunken` is one step below the parent from `md` on, not below flat. To move from where it is, the element takes a move.
- **Moves** start from wherever the element is, so they work in any state: a tab with `aria-selected:raised` still rises with `hover:up`. Without a share, `up` and `down` travel 60% of a level, which no setting changes, so every element moves alike: `up` rises 0.6 of a level, `up-2` 1.2 and `up-3` 1.8; `up-2/50` rises 1 and `down-3/100` sinks 3. Write a share only where one element must move differently. A share of 0 is a move too: it holds the element where it rests while another move would apply (`hover:up/50 active:down/0` rises hovered and comes back pressed), where no move in that state lets the other one go on.
- Light comes from one direction for the whole page, `surface-light`: above by default. The edge that faces it catches the highlight (`surface-highlight`), and every shadow falls away from it: its crisp contact shadow; what a raised surface casts, five layers as Beautiful Shadows (the Figma plugin) layers them, each further, softer and fainter than the last (the farthest `surface-shadow-distance` away per level it rises above the ground, 16px by default, and the others 1/25, 4/25, 9/25 and 16/25 of it, by the square of their place; blurred from 0.088 to 0.28 of that distance; their strength falling in an S, from nearly the contact shadow's to under 2% of it), as dark as `surface-shadow`; and inside a recess the shade under the edge facing the light (a sixteenth of `surface-shadow-distance` away and an eighth of it soft per level deep, 1px and 2px at the default, as dark as `surface-shadow`) and the lit lip across from it. The three are one light: its direction, how far it is (the further, the further and softer every shadow) and how strong (the stronger, the darker), which the toolbar edits as one pad. A thin surface's far layers show apart, as a long shadow does. With the light at 0 (the right) a card's lit edge is its right one and its shadow falls left.
- A move changes the element's level, and its tone and shadows follow from the level, whatever moved it. Above its parent, its lit edge and the shadow it casts grow with its height, whatever the position: a raised surface's as it rises, shrinking as it's pushed in (`raised active:down` casts from 0.4 of a level pressed), and flat or a ghost that a move takes up casts like a raised surface at the level it reaches (`flat hover:up` in a raised card casts a 25.6px drop hovered, its farthest layer at 1.6 levels). Below its parent it casts nothing and is a recess as deep as it is, whatever the position: a sunken surface's deepens as it sinks (`sunken active:down`, 1.6 levels) and fades as it rises (`sunken focus:up`, 0.4), and it casts nothing until it rises above its parent (`sunken hover:up-2`); a raised surface pushed in past its parent (`raised active:down-2`), flat and a ghost pressed sink into a shallow one. At rest flat and a ghost cast nothing. Flat keeps its line.
- Prefer moves for interaction: a move keeps the element's position, while a position behind `hover:`, `focus:` or `active:` replaces it. Attention rises, force sinks: buttons `hover:up active:down`, fields `focus:up`, a field's wrapper `focus-within:up`, a part that rises with its row `group-hover:up`, a slider's thumb `active:down data-dragging:down` (it stays pressed while dragged off it).
- A move never applies to a disabled element (`disabled`, `aria-disabled="true"`), nor to anything inside one: a part of a disabled button, an item of an `aria-disabled` menu, anything in a disabled fieldset but its first legend, which HTML leaves enabled (a checkbox there can turn the fieldset on). A second legend, and a fieldset inside a disabled one, stay disabled.
- Near the ink switch a move changes the tone less, so its fill doesn't cross the switch: see "Painted for you".
- It eases its paint (`background-color`, `color`, `border-color`, `box-shadow`) over `surface-motion` whenever it changes (a move, a new value behind a prefix, the dimmer), and not at all under `prefers-reduced-motion`. Its ink eases through the tone it paints and how much of a position shows, and is worked out from them on every frame, so it never eases across its fill; the page's own text on a new dimmer is a limit (see "Painted for you"). A ghost at rest doesn't ease after the color around it: it follows that color frame by frame, and eases back to it when it leaves a move. Each element eases its own paint and they all start together, so what sits on a moving surface keeps its level on it at every frame.
- Nesting stays relative 11 deep: a surface inside eleven others measures from the tenth, as the eleventh does, so deeper surfaces stop stepping.
- Every value draws its line inside the box, so a surface keeps its size and curve whatever its value; only the shadows of a surface above its parent fall outside, on what's below. On a dark fill a raised surface has no line, which would light its whole outline: its lit edge alone outlines it. A child flush with the edge that paints its own background (a sticky header) covers the line: inset it by 1px (`mx-px mt-px`).
- Raising a near-black parent first lifts it to a lightness of 0.13, below which steps are hard to see. That lift and the OKLCH relative tones are math borrowed from Ariakit Tailwind.
- Easing costs a restyle of every element that eases, on every frame: in headless Chrome on the test machine, 40 surfaces moving at once take about 18ms a frame, and a new dimmer on a page of 400 surfaces with text 200 to 400ms a frame.

### Color

- On a surface it's everything the surface paints: its fill, ink and line, and the tones of the surfaces and text inside, relative to it.
- Text on a solid color is white, or dark in an app that makes its colors light, and nothing the element does changes that: no move, no position behind a prefix, not what it sits on, not the dimmer. The colors' tone says which: white up to a `color-tone` of 0.7, dark past it. WCAG's formula has dark text winning from a relative luminance of 0.179 up (L 0.55 to 0.6, by hue), while by APCA's measure white reads better up to about L 0.7, so a fill never rests in between. One that would be too light for white text is painted darker, as little as its hue needs for 4.5:1: at the default chroma, L 0.541 at most for green, 0.565 for the default accent, 0.580 for red. It starts a level and a move under that, so raised is still a level lighter than flat and hover still lightens it: the default accent is oklch(0.541 0.19 262) on a flat surface, where white keeps 5.21:1, 0.556 raised (4.89:1) and 0.565 raised and hovered (4.70:1), at every dimmer. A color nested in itself has no lighter to go past raised: like white on white, its light and shadow tell it apart. Past 0.7, colors stay as light as they are, and never get dark enough for white text. A tint and the neutral take the dimmer's tone, through the middle.
- Off a surface (a link, an icon, a label) it's the ink: the text color and what paints with `currentColor`, kept legible on the fill behind it, legibility first. Text keeps 4.5:1 (muted 3:1, faint 2:1), darker on a light fill and lighter on a dark one, from the color's tone there, as little as it takes. It keeps the color's exact hue, with 90% or more of the chroma sRGB holds at that lightness, up to `color-chroma` (80% or more with an accent hue from 107° to 109°, below). Near the middle of the dimmer, where neither black nor white gets far past 4.5:1 (4.58:1 at most, on a fill whose relative luminance is 0.179), text is close to black or white: red text in a raised card has chroma 0.190 at dimmer 100, 0.126 at 60, 0.079 at 50, 0 at 45, 0.025 at 40, 0.052 at 35 and 0.190 at 0. Teal text on the page at dimmer 100 is 4.68:1 at chroma 0.090, where sRGB holds 0.091 for teal at its lightness.
- Marks keep 3:1 (WCAG 1.4.11), so they keep more of their color: SVG content with `data-color` (an `<svg>` that has it, or anything inside an `<svg>` that has it, SVG `<text>` too) and the mark of a native checkbox, radio, range or progress with `data-color`. A red checkbox on the page keeps 3.12:1 to 3.13:1, at chroma 0.140 at dimmer 35, 0.110 at 40, 0.082 at 45 and 0.122 at 50, where red text on the page has 0.072, 0.045, 0.019 and 0.027; at dimmers 0 and 100 it's the red itself (4.06:1 and 4.32:1, chroma 0.19). In a raised card at dimmer 50, the checkbox has 0.136 and red text 0.079. Anything else that paints with `currentColor` (a `bg-current` dot) is text: 4.5:1.
- Every fill and ink stays inside sRGB, at any hue, so its contrast is what any screen shows, sRGB or P3: a tone takes `color-chroma` where sRGB holds it at its hue, and where it doesn't, 90% or more of the chroma sRGB holds at its lightness: 91.7% at least at every whole hue but 107° to 109°, just before yellow's secondary, where sRGB's edge toward white leaves white on the green channel and reaches its most vivid color on the red one (80% or more there). At the shared tone 0.58, sRGB holds 0.100 for teal, 0.102 for cyan, 0.119 for yellow, 0.122 for emerald, 0.126 for amber, 0.153 for orange, 0.156 for lime, 0.160 for green and 0.191 for blue, where a color at that tone takes 0.099, 0.101, 0.118, 0.120, 0.125, 0.153, 0.155, 0.157 and 0.19; red, rose, pink, indigo, violet, purple, fuchsia and the default accent hold more than 0.19. With `color-chroma` 0.19, a solid teal or yellow is less vivid than red.
- `accent` is the brand color. The hues share its chroma, tone and step scale at fixed hues, for meaning: `red` danger, `orange`, `amber` and `yellow` warnings, `green` success, `blue` and `teal` information; the others are for categories, tags and chart series.
- The hues are computed from the accent and have no settings of their own: red 25°, orange 50°, amber 70°, yellow 90°, lime 130°, green 150°, emerald 165°, teal 190°, cyan 215°, blue 255°, indigo 275°, violet 290°, purple 300°, fuchsia 320°, pink 350°, rose 15°. So every color has the same weight and moves with elevation the same way.
- A color has a tone on the page plane, `color-tone`, and takes a share of each level, `color-step-scale`: a flat accent on the page, or an accent `ground` (a brand section), is exactly the brand color, unless its white text needs it darker (from a tone of 0.541 for the default accent). At 0.5, a raised primary button is half a step lighter than a badge beside it, a `sunken` count inside the button half a step darker, and a badge on a raised card half a step lighter than on the page, as far as its text allows. A lower share keeps high elevations from washing the brand out to white.
- `-tint` is the color as a dye: a neutral surface leaning toward the color by `color-tint`, with text in the color, kept at 4.5:1 on the tint at every dimmer (near the switch close to black or white: a status badge, flat `red-tint` caption, keeps 4.58:1 or more, its least near dimmer 49.32, with chroma 0.190 at dimmer 100, 0 at 50 and 0.190 at 0). Status badges, callouts, soft buttons.
- `neutral` goes back to neutral inside a color: a switch's knob on an accent track, a white card in a brand section.
- On a ghost, the color is its text at rest and its fill while it moves: `data-surface="hover:up active:down" data-color="red-tint"` is a soft destructive button.
- Without a value at rest (`data-color="aria-checked:accent"`), the element keeps the color around it, its accent and the ink inside until the prefix applies, whatever color class it has. It doesn't ease after what it keeps: that follows the color around it frame by frame. When the prefix stops applying (unchecked), its ink eases back to the color around it over `surface-motion`, and its mark (`accent-color`) comes back at once.
- Where a value applies it eases its ink and its mark (`color`, `accent-color`) when they change, on a surface too, where the surface eases its paint.

### Material

- It goes on a surface, beside `data-surface`, and says what light does there. `solid` stops it, as any surface does without the attribute; `glass` lets it through frosted, so what's behind the surface shows, softened; `liquid` lets it through clear, almost as sharp as it is, and its edge bends it more. They are Apple's two materials, `regular` and `clear`: `glass` for what floats over content (a bar, a menu), `liquid` for a few controls over a picture or a video. The surface keeps the rest: its position, ink and shadow. Without `data-surface` it does nothing, and the toolbar says so.
- **What's on it reads over anything.** Anything can be behind glass, from black to white, so nothing counts on what's there. Glass keeps as much of its own tone as its ink needs for 3:1 over the worst of it, and lets go of a share of the rest, `material-glass-clarity` (`material-liquid-clarity` for liquid): 0 is solid, 1, the default, lets go of all of it. Everything on it (text and its inks, colors, lines, placeholders, focus rings) is found for that worst, as for a fill anywhere else, at two thirds of the contrast it keeps there: 3:1 for text, 2:1 for muted text, marks and rings, 1.3:1 for faint text and placeholders. Apple's glass keeps none, and this is as close to it as text that always reads allows. So it takes no scrim and no text shadow, and no element says how clear it is. What's small and has to be read (a paragraph, a caption, a price) goes on a `raised` piece on the sheet, which keeps the full contrast.
- **Its text never changes side for contrast.** White or black is up to the sheet's own fill: white on a dark one, whatever shows through it, so white text stays white over a mid tone. No move and no part of the sheet changes that; a position behind a prefix does only where it does on a solid neutral surface, near the middle of the dimmer. Text in a color has nothing to spare for it at 3:1, so on glass it comes out black or white, and a mark (an icon with `data-color`) keeps some of its color.
- How much it can let go of depends on its tone alone. At the default settings a raised sheet on the page, of glass or of liquid, is 42% opaque at dimmer 100, 52% at 0, and 81% around 45, where it's the most. A solid color's tone (`color-tone`, 0.58) sits near there, so glass of one is 79% opaque at every dimmer: colored glass is a tint, `data-color="accent-tint"`.
- **Its level says how far it is from what's behind it**, so it sets how soft that looks: `material-glass-blur` at the ground's level or below it, and as much again for each level above. With the default 4px, that's 4px on a flat or a sunken surface on the page, 8px on a raised one, 12px on one raised in a raised card, 16px on `raised-3`, and 10.4px on `raised hover:up` while it's hovered. Liquid's, `material-liquid-blur`, is 0.5px. Its shadow falls where a solid surface's does there, as dark as the glass is opaque: light goes through the rest.
- **What doesn't stand out of a sheet is part of it.** On glass, `flat` is a line, `sunken` a recess in it and what a ghost's move shows a tone of it: what's behind shows through them too. A `raised` surface, one with another `data-color` and `ground` are solid pieces of their own, and so is everything on them. `data-material` on one of them makes a sheet of its own, which shows what's behind both, and `data-material="solid"` closes a part.
- **An app names its own materials** in the `@plugin` block, by what each changes from glass: `material-fog-clarity: 0.4; material-fog-blur: 30;` makes `data-material="fog"`, glass but for its clarity and its blur, and `material-glass-blur: 16` changes glass itself. A material has three settings, `clarity`, `blur` and `bend`: under a blur of 0.75px it looks clear, as liquid does, from 2.5px frosted, as glass does, and between them in between. A name takes lowercase letters, digits and hyphens. The prefixes, the lint and the toolbar take it like any value. Contrast isn't a setting: none of them takes text on glass under its floor.
- Its edge bends what's behind it, like a lens, and catches the light: `material-glass-bend` and `material-liquid-bend`, 1 by default. That takes an import in the app: see [Glass that bends](#glass-that-bends).
- Without a value at rest (`data-material="data-scrolled:glass"`), the surface is solid until the prefix applies.
- It eases `backdrop-filter`, and how much its fill covers, when a prefix or a move changes them.
- A sheet is painted on the element's `::before`, under its content, so `before:*` classes do nothing on it, and the element is `relative` unless a class places it (`fixed`, `sticky`, `absolute`). A field, a picture and what scrolls by a class (`overflow-y-auto`) have no such layer and carry the filter themselves, so a `fixed` element inside a menu that scrolls is placed by that menu. The toolbar says where a sheet wouldn't show whole: with a `border` class (it leaves a gap around the sheet, and the surface draws its own line), with a `static` class, or where it scrolls without a class.
- It's for the few things that float over a page: the browser filters what's behind each sheet again whenever that changes. `prefers-reduced-transparency`, forced colors and `--config-material-clarity: 0` on `<html>` make every surface solid.

### Corner

- `concentric` follows the shape it sits in, the nearest ancestor with `data-corner`: `max(R − padding, R × corner-min)`, where `R` is that shape's radius and the padding is the largest side its padding classes give (`p-*`, `px-*`, `py-*`, `ps-*`, `pe-*`, `pbs-*`, `pbe-*`, `pt-*`, `pr-*`, `pb-*`, `pl-*`, with variants and arbitrary values). Padding in `style` or in custom CSS doesn't count; the toolbar flags it. Nor does a percentage (`p-[5%]`, `px-[3%]`): it's a share of the width of the shape's containing block (what the shape sits in), which the shapes inside can't read; the toolbar names the class and asks for a length (`p-12`, `p-[48px]`).
- Any other value is a radius of its own, which the shapes inside follow: `0` is square, the other numbers are multiples of `corner-radius`, and `pill` is fully round (concentric shapes inside a pill stay pills). A shape with no shape around it sits on the page: the base radius, no padding.
- A wrapper that adds padding between two shapes takes `data-corner="concentric"`, or its padding doesn't count; with no paint, its own radius never shows.
- Without a value at rest (`data-corner="md:1"`), the shape is `concentric` until the prefix applies.
- It eases `border-radius` when a prefix changes it.
- Nesting stays relative 7 deep: a shape inside seven others follows the sixth, as the seventh does.
- An element without `data-corner` takes no part: it keeps what its `rounded-*` classes say, and the shapes inside don't see its curve. A child flush with a shape's edge that paints its own background (a sticky header, an image) follows the curve with `data-corner="concentric"`. Borders aren't counted yet.

### Density

- It's a context, set on a region (a toolbar, a sidebar, a card, a form): everything inside scales with it. It owns nothing: it redefines Tailwind's `--spacing` and text sizes, so padding, gaps and sizes on the spacing scale follow, text by the square root of the density, and `--density-control` with them. The text a region inherits is the role around it at the region's density, at normal priority, so a class on the region wins: plain text in a region is `data-text="body"` at its density, in whole pixels, 13px with a line height of 18.57px in `tight` (14 × √0.8 = 12.52, rounded like a role), 11px in `tighter`, 16px in `loose` and 18px in `looser`. Text a class, a style or CSS sized around the region keeps its distance from that role, rescaled by the square root of the change: `text-3xl` (30px, 16px over the 14px body) around a `tight` region is 13 + 16 × √0.8 = 27.31px, where a `text-3xl` class inside it is 26.83px, and `text-xs` around it is 11.21px (10.73px inside). `same` changes nothing, and a `<body>` with `data-density` has the body role at its own density (13px in `tight`). Line height follows as a ratio; letter spacing stays as inherited. Arbitrary values (`p-[13px]`) stay as written. Under a Tailwind prefix they're Tailwind's `--tw-spacing` and `--tw-text-*`, which density rescales when the `@plugin` block repeats the prefix (`prefix: tw`, see "Configuration").
- Steps are relative: `tight` inside `tight` is `tighter` on the page. `same`, what an element is without the attribute, is the context's density; behind a prefix it brings a region back (`tight lg:same`).
- Each step multiplies the context's density by `1 + density-step` or divides it, between 0.5 and 2. With the default 0.25, a 36px control is 28.8px `tight` and 45px `loose`.
- Without a value at rest (`data-density="lg:tight"`), the region is `same` until the prefix applies.
- It eases nothing: what it changes is layout, which moves at once. An element with only `data-density` gets no transition at all.
- Nesting stays relative 4 deep: a region inside four others steps from the third, as the fourth does, and keeps the text the fourth gives it. With `--config-density-step: 0.1`, seven nested `tight` regions have a `p-10` of 36.36, 33.06, 30.05, 27.32, 27.32, 27.32 and 27.32px, and plain text, like `data-text="body"`, of 13, 13, 12, 12, 12, 12 and 12px; at the default 0.25 step, a padding of 32, 25.6, 20.48, 20, 20, 20 and 20px and text of 13, 11, 10, 10, 10, 10 and 10px.

**Heights are never chosen**, so every component lands on the same scale. Three kinds of thing:

- **Controls** (buttons, fields, selects, segmented controls, tabs, menu items, list and nav rows, icon buttons) have one height, `h-(--density-control)` (`size-(--density-control)` when square), and `px-(--density-inset)` inside. There are no small and large sizes: a smaller or larger control is `data-density` on it or its region.
- **Fills**, the parts that divide a control's surface (a segmented control's items, a button inside a field), take `h-full`, so the control's padding sets their size: `h-(--density-control) p-1` leaves 28px items.
- **Marks**, what a control draws inside its box without filling it (a slider's track and thumb, a checkbox, a radio, a switch, an icon), follow the text: `size-4` beside body text. The box still has the control height, so a slider lines up with a field beside it and keeps a full-height target.

Cards, panels, badges and chips in text have no height: their content and padding make it.

**Gaps and paddings stay Tailwind classes**, which density scales. Choose them by relation, from a few steps:

| Between | Class |
| --- | --- |
| The parts of one thing (an icon and its text, a label and its field) | `gap-1.5`, `gap-2` |
| The items of a set (buttons, fields, cards in a row) | `gap-3` (`gap-x-6` side by side) |
| The groups of a section | `gap-6` |
| The sections of a page | `gap-12` |

A container's padding is larger than the gap inside it, so its children read as closer to each other than to its edge.

### Text

| Role | What it is | Default (size/line height, weight, tracking) |
| --- | --- | --- |
| `display` | The page title, or a hero line. | 36/40, 600, tight |
| `figure` | A number that is the point: a total, a stat, a price. | 24/32, 600, tight |
| `title` | The title of a section or a dialog. | 20/28, 600, tight |
| `heading` | The title of a card, a group or a list item. | 15/22.5, 600, tight |
| `body` | The app's text, which `<body>` has: controls, fields, menus, table cells. | 14/20 |
| `prose` | Paragraphs: descriptions, help text longer than a line. | 14/24 |
| `caption` | Secondary text: hints, metadata, timestamps, badges. | 12/16 |

Sizes come from one scale: `text-size` times `text-hierarchy` once per step, rounded to whole pixels. Line height is a ratio of the size and titles track tight (−0.025em), so both follow when the scale or the density changes.

- A role is a whole style: its size, line height, letter spacing, and for titles (`display`, `figure`, `title`, `heading`) its weight. `body` is the app's text, which `<body>` has; `prose` is for paragraphs.
- Its ink is part of it: no ink is full ink, `-muted` is secondary text and `-faint` tertiary, one at most. An ink is a share of the full ink where the text is (its surface's, or the color around it): 70% for `muted` and 48% for `faint`, so muted inside muted is the same muted. Where that share would fall under 3:1 against the fill the text is on (2:1 for `faint`), it takes more of the full ink, all of it at most: muted text on an accent button stays legible. Muted and faint are the full ink at an alpha, which the browser blends with what's behind it channel by channel, in sRGB's encoding: where the ink is lighter than the fill, the share is found from both colors' channels, so no far hue or vivid fill takes it under its floor, at any setting inside its range. At `color-chroma` 0.37 and `color-tone` 0.45, muted colored text on a vivid fill of another hue keeps 3.17:1 or more and faint 2.12:1 (teal faint text on a raised red surface was 1.51:1).
- An ink alone (`muted`), at rest or behind a prefix, is the role around it with that ink: `caption hover:muted` is the role around it, muted, on hover.
- It's inherited: everything inside keeps it until another `data-text`.
- Without a value at rest (`data-text="aria-selected:caption"`), the text keeps the role and ink around it until the prefix applies. It declares no weight until then: inside a title it has the title's weight, unless a `font-*` class gives it its own (`font-light` stays 300).
- It eases its ink when a prefix changes it, through its share and floor, from which the ink is worked out on every frame with the full ink and the fill where the text is: it follows a surface whose fill crosses the ink switch, but not through a resting ghost between them (a limit in "Painted for you"). Text with `data-text` inside an element whose value stops applying eases back with that element's text on every frame where that text is full ink; where it's muted or a class's color, a caption inside stays full ink, as at rest (in a ghost inside `data-text="muted"`, the ghost's text eases back to muted and the caption doesn't). Sizes change at once, since they move what's around them.

## Precedence

Each attribute owns a few properties, which it declares `!important` in `@layer base`. Everything else stays with the classes.

| Attribute | Owns |
| --- | --- |
| `data-surface` | `background-color`, `color`, `border-color`, `box-shadow` |
| `data-color` | On a surface, the same, through the surface's paint. Off a surface, `color` (with `data-text`, the text paints the color's ink instead) and `accent-color` |
| `data-material` | On a surface, `backdrop-filter`, and the element's `::before`, which the sheet is painted on |
| `data-corner` | `border-radius`, all four corners |
| `data-text` | `font-size`, `line-height`, `letter-spacing`, `color`, and `font-weight` on `display`, `figure`, `title` and `heading` |
| `data-density` | Nothing: it changes the scale (`--spacing`, Tailwind's `--text-*`) that `p-*`, `gap-*`, `text-*` and `--density-control` read |

- On its element, an owned property ignores every class, whatever its variant and even with `!important`: `bg-white`, `hover:bg-gray-100`, `dark:bg-black`, `bg-red-500!` and `shadow-lg` on a surface, `rounded-lg rounded-t-none` on a shape, `text-lg leading-loose tracking-wide` and `font-semibold` on a title, `text-blue-500` on `data-color="red"`. Remove them when converting: they do nothing there. A brand color goes too, `bg-indigo-600 text-white` on a surface or `text-indigo-600` on a role: one the element keeps is `data-color` on it.
- A surface owns `box-shadow` whole: `ring-2`, `focus-visible:ring-2`, `inset-ring-*`, `ring-offset-*` and `inset-shadow-*` don't show on it, so a focus or selection ring there is an outline (`outline-2`, `focus-visible:outline-2`), which takes the accent by itself.
- An element eases only what its own attributes paint, in one transition over `surface-motion`: `data-surface` its fill, ink, line and shadow (`background-color`, `color`, `border-color`, `box-shadow`); `data-color`, where a value applies, `color` and `accent-color`; `data-material` its blur (`backdrop-filter`) and how much of the fill covers; `data-text` its ink (`color`); `data-corner` its radius (`border-radius`); `data-density` nothing. A class's change to anything else doesn't ease, as without the attribute: `hover:bg-blue-700` on a `data-corner` button changes at once. What an element keeps from around it doesn't ease after that color: a ghost's text at rest, and the ink and mark of `data-color` before its prefix applies, follow it frame by frame. When its value stops applying, its text eases back to the color around it over `surface-motion` (a link with `data-color="hover:accent"`, un-hovered at dimmer 100, from L 0.547 to the page's 0.210), and text with `data-text` inside eases with it; only a native control's mark (`accent-color`) comes back at once. `<body>`, the ground, eases the surface's paint, so a new dimmer eases.
- A transition class on the element replaces that easing, so the toolbar's instruction lists the ones the change takes over with the classes the attribute owns. `transition` and `transition-all` go. `transition-colors` goes where the change sets `data-surface`, `data-color` or `data-text`, and `transition-shadow` where it sets `data-surface`; otherwise they stay with the classes that paint what they ease (`transition-colors` where `data-corner` is set but none of those three). An arbitrary `transition-[…]` goes when every property it lists is one the attributes ease; otherwise it stays, and so do `transition-(--var)` and `transition-none`. `transition-transform` and `transition-opacity` stay for what the element animates, unless every class that changes a transform (`translate-*`, `scale-*`, `rotate-*`, `skew-*`, `transform-*`) or opacity (`opacity-*`) is one the change removes: with `active:down`, `transition-transform active:scale-95` goes whole. `duration-*`, `ease-*` and `delay-*` go unless a transition class that eases something stays. Where one stays, the instruction says so in a line of its own: "`transition-transform` stays, but while it's there, the changes data-surface makes don't ease." Classes behind `motion-reduce:` are left alone, and a change of `data-density` alone lists none.
- CSS outside a layer loses too, even with `!important`. Only an inline `style` with `!important` wins.
- What no attribute owns stays with the classes: layout, spacing, `opacity-*`, `font-mono`, `font-medium` on `body` or `caption`, `uppercase`, `tabular-nums`, a border's width (`border-2` on a surface is 2px of its line), a background image (`bg-[url(…)]`), outlines.
- The attribute wins only on its own element. A child with `data-color="red"` inside a surface is red, and what the surface gives an element without an attribute (its ink, its line on `border`) is a default its classes change: `border-red-500` is red there.
- A word's rule weighs the same at rest and behind any prefix (a prefix's conditions go inside `:where()`), so order decides between two situations: each aspect's own rules, then its words at rest, then the prefixed tokens in Tailwind's order.
- Only titles own their weight, and only where they apply. A title declares it in the situations where it applies: `caption hover:heading` has the caption's own weight at rest and 600 on hover. No other role declares a weight, so a `font-*` class, an inline style, unlayered CSS, the bold of `<b>` and `<strong>` and the weight around apply as without the attribute: `<b data-text="caption hover:heading">` is 700 at rest, and inside a heading, `<b data-text="caption">` is 900 (bolder than 600) and a caption with `style="font-weight:300"` is 300. Where a role that isn't a title wins over a title of the same attribute (`heading md:body` from `md`, `hover:heading md:caption` hovered from `md`), the title's weight goes: the element has its `font-*` class's (`font-medium`, 500) or the weight around it, and an inline style, unlayered CSS or the bold of `<b>` don't come back there. `heading hover:body` with `font-medium` is 500 on hover, 400 without the class. An ink alone, at rest or behind a prefix, is the role around it, so inside a title it has the title's weight, whatever `font-*` it has. Only prefixed values declare no weight until one applies. Titles are whole words: `group-hover/title:` names a group, not a title.
- An ink alone inside a title takes container style queries. Without them (Firefox doesn't run them yet, Safari has them from 18), it keeps a weight of its own if it has one (a `font-*` class, an inline style, the bold of `<b>`), and otherwise inherits the title's, so `<span data-text="muted">` in a heading looks the same.
- Without the plugin, the classes still on an element apply again, with no error: a migration can stop halfway.

## Painted for you

Nothing to write for these:

- `<body>` is the ground and has the `body` text role: interface text needs no attribute.
- A surface paints its own fill, ink, line and shadow, and the text on it takes its ink: the one, dark or light, that keeps more contrast on its fill (switching at a relative luminance of 0.179, a neutral fill's L of 0.5637), moved toward black or white near the switch. It's found on every frame for the fill painted then, from that fill's exact luminance, and it's dark or light, never a gray between: body text keeps 4.5:1 on every tone at every dimmer, on colored and tinted surfaces too. Swept at the default settings over the 17 colors and their tints at raised, raised-2, flat, sunken and sunken-3, nested and in a ghost, on 10 places at 37 dimmers, text keeps 4.581:1 or more (black and white reach 4.58:1 at most at the switch), muted text, marks and rings 3.05:1, and faint text 2.10:1.
- A move never takes a fill across the switch: near the switch the tone moves less. A move toward it stops the fill where the ink the surface has at rest still keeps 4.6:1: `raised hover:up` at dimmer 45 stops its fill at L 0.5627 instead of 0.578, where its white text keeps 4.60:1. A solid color's fill never crosses it, whatever changes it ([Color](#color)). Where a neutral or tinted fill does, the ink changes side on that frame, and black and white both keep 4.58:1 there: with a position behind a prefix (a tab's `flat aria-selected:raised`), or on a still surface that sits on a moving one. A moving ghost's text is an ink found for whichever of what's behind it at rest and its fill leaves less contrast, so it reads on both: the soft destructive ghost, hovered or pressed, and the field with an error, focused, keep 4.58:1 or more. Over every move from every position and from a ghost, every position behind a prefix and every still surface on a moving one, read every 10ms there and back: on neutral surfaces, at whole dimmers and every 0.00001 within 0.0005 of each switch, text keeps 4.583:1 or more, muted 3.146:1 and faint 2.136:1; on colored and tinted ones (accent, yellow, red-tint and teal-tint, at dimmers 0, 45, 50 and 100 and next to each switch), 4.57:1, 3.15:1 and 2.11:1.
- On glass, what's behind isn't known, so every ink is found for the worst that could be there. It keeps two thirds of what it does on a solid fill. Swept over black and over white, at the default clarity, over six positions, neutral, accent, yellow and red-tint, with each kind of surface on them: at rest, at every whole dimmer, text keeps 3.12:1 or more, muted text 2.32:1, marks and rings 2.12:1 and faint text and placeholders 1.83:1, and on a solid piece on the sheet 4.58:1, 3.15:1, 3.09:1 and 2.14:1; on every frame of a move, a new position and a new material, at 29 dimmers, text 3:1, muted text 2.20:1, marks 2.12:1 and faint text 1.66:1, but for the limits below.
- The limits left, each with the worst measured, at the default settings unless named:
  - `data-text` inside a resting ghost, inside a surface whose fill crosses the switch, eases after that surface: under 4.5:1 for about 200ms, down to 1.00:1, muted and faint with it (a caption in a ghost in `flat data-picked:raised` at dimmer 48). Inside a surface that only moves, 3.69:1.
  - Text, SVG content and native checkboxes with `data-color` off a surface, inside a surface whose fill crosses the switch, ease as a color and cross their fill for about a frame: 1.00:1 read every 5ms, 2.27:1 for text and 1.84:1 for a mark in real frames (a red link in a still raised child of `raised hover:up` at dimmer 40.75).
  - A new dimmer: the page's own text, on `<body>` and not on a surface, eases across the page's fill for 3 to 5 frames. From 100 to 0, body text falls to 1.65:1 and `data-text` to 1.01:1; text on a surface keeps its floor.
  - A surface's own ring, and an outline or a checkbox in a resting ghost, on a parent that moves or changes position: 2.43:1 for the first 2 or 3 frames, since the ring is found for where the parent lands.
  - A ghost that moves on a sheet as a prefix closes it (`hover:up` in `data-material="glass data-open:solid"`): it takes at once the ink for where the sheet lands, so its text is at 2.83:1 on glass and 2.63:1 on liquid on the first frame, over the worst there could be, and at 3:1 within 8ms. Its ring is found for the closed sheet too: down to 1.00:1 there, and at 2:1 within 24ms.
  - Mid-transition frames can leave sRGB: a channel by up to 0.045 (a solid ghost's text), and 0.091 at the corners of the settings.
  - With `surface-step` 0.15, a ghost's `up-3/100` near white (dimmer 60 to 85) lands darker than the page with white text, and crosses its fill easing back: 1.00:1 read every 10ms, 1.22:1 in real frames.
  - Near the switch, a press on flat or a ghost moves the tone 2% to 24% of its step, so it shows mostly in its shallow recess (dimmer 49.5 to 55).
- Borders and dividers without a color class (`border`, `divide-y`) draw the line of the surface they're on.
- Placeholders take the faint ink where they are (a tint's color on a tint), kept at 2:1 on the fill; a `placeholder:` color class still wins.
- Native checkboxes, radios and ranges take the accent, and so do outlines, kept at 3:1 on the fill they're drawn on: a surface's own ring on what it sits on, whatever its color (a primary button's ring in a raised red card keeps 3.14:1 or more, a neutral button's in a sunken pink well 3.15:1). A focus or selection ring is `outline-2`, with no color class. With `data-color`, a control's mark is that color's, at 3:1.
- A mark that isn't a surface (an icon, a chart point, a bar) takes `data-color` and paints with `currentColor`: `bg-current`, `fill-current`, `stroke-current`. SVG content keeps 3:1, like a control's mark; anything else keeps 4.5:1, like text.
- Every tone follows the dimmer: there's no dark palette to write. The page eases to a new one with every surface on it.
- What a prefix changes on an attribute eases over `surface-motion`, on the element that has the attribute (see "Precedence"), and nothing eases under `prefers-reduced-motion`.
- In forced colors (a high-contrast theme), which drops shadows and paints fills in the system's colors, a surface's edge is an outline in the system's text color (`CanvasText`) instead: a pixel wide wherever it shows its paint, one more while it moves, and none for a ghost at rest. With keyboard focus (`:focus-visible`) it's the system's focus ring, a 2px `Highlight` outline, over any focus style of the element's own (`outline-none`, a ring).

## Lint

In the same read of the code that generates the CSS, every `data-<aspect>` attribute is checked against "Attributes":

| What it catches | Example | Severity | Code |
| --- | --- | --- | --- |
| A value that doesn't exist, or a space in it that HTML doesn't take as one (a no-break space) | `data-surface="rasied"` | error | `unknown-value` |
| A suffix where it doesn't fit | `data-surface="flat-2"`, `data-color="neutral-tint"` | error | `suffix-misfit` |
| Suffixes that exclude one another | `data-text="caption-muted-faint"` | error | `suffixes-exclude` |
| Two values in one situation, its prefixes in any order: on `data-surface`, two positions or two moves | `data-surface="flat raised"`, `data-corner="0 md:1 md:2"` | error; a token written twice, its prefixes in any order, a warning | `two-values` |
| A move without a prefix | `data-surface="raised up"` | error | `move-without-prefix` |
| A share on anything but a move | `data-surface="raised/50"` | error | `share-on-position` |
| A share that isn't a whole number from 0 to 100 | `data-surface="hover:up/150"` | error | `bad-share` |
| A prefix that repeats the value at rest: it changes nothing | `data-surface="raised hover:raised"`, `data-color="accent hover:accent"` | warning | `repeats-rest` |
| A prefix that isn't a Tailwind variant, a `@custom-variant` or a plugin's variant in any CSS file that loads surfacent's plugin | `data-surface="hovr:raised"` | error; a warning when none of them knows it and one didn't load whole | `unknown-prefix` |
| A variant that styles something other than the element: `*:`, `**:`, `before:`, `after:`, `placeholder:`, `file:`, `marker:`, `selection:`, `backdrop:`, `first-letter:`, `first-line:`, `details-content:`, or an arbitrary one like `[&>*]:` | `data-surface="before:raised"` | error | `target-variant` |
| A variant that needs a visited link (`visited`, `group-visited`, `peer-visited`, `has-visited`, `[&:visited]`, `[&:is(:visited)]`, or a project's own that's only `&:visited`): browsers take only a link's colors from `:visited`, and the attributes work through variables, so to them no link is visited and it never applies. A list that takes other links too (`[&:is(:link,:visited)]`) takes every link, which is fine | `data-color="visited:accent"` | error; a negation that tests `:visited`, however it's written (`not-visited`, `[&:not(:visited)]`, `[&:not(:visited,:hover)]`, `[&:not(:visited):not(:hover)]`, `[&:not(:is(:link,:visited))]`), a warning: every element passes its `:visited`. The warning says `is the same as "<the token without it>"` when only whole variants negate `:visited` (`, with no prefix` when nothing else is left), and otherwise names the dead negation: `tests :visited in a negation (:not(:visited, :hover)), which every link passes` | `target-variant` |
| A value a condition picks (a JSX ternary or `&&`, a template's, a class joiner's like `clsx` or `cx`, a server template's `if`: ERB's `<% if %>`, Twig's `{% if %}`, Handlebars' `{{#if}}`, PHP's `<?php if (…): ?> … <?php else: ?> … <?php endif; ?>` and its `{ }` form, Blade's `@if(…) … @else … @endif`, `@unless` and `@isset`, glued or spaced): write a prefix instead | `data-surface={on ? "raised" : "flat"}` | error | `conditional` |
| Tokens put together in code (`+`, a template glued to a word, a `join` on anything but a space): they get no CSS | `` data-surface={`${bp}:raised`} `` | warning | `dynamic` |

- **What it reads**: every live attribute, in a tag, as a props object's key, or in Pug, Slim and HAML, with its name in any case (`data-Surface`). Not one that prose names, a CSS selector, a comment, or a Markdown code block or span: their tokens still get CSS, as Tailwind reads classes there. A value passed through (`{surface}`, `${surface}`, `{{ surface }}`, `<?= $surface ?>`, `<%= surface %>`, `@Model.Surface`, `{@surface}`) is never reported; the words written beside it are, and so are the literal fallback of `??` and `||` and the arguments of a class joiner (`clsx`, `cx`, `cn`, `classNames`, `classnames`, `twMerge`, `twJoin`).
- **In a tag** includes an attribute after a server template's tag in the same tag (`<?php post_class(); ?>`, `<?= … ?>`, `<%= tag.attributes %>`, `{{ attributes }}`, `{% if %}…{% endif %}`, Blade's `@if(…) … @endif`) and one on a TSX element with a type argument (`<Select<Option> …>`). It includes one after a comment between a JSX tag's attributes (`// Pressed, it's in full ink.`, `/* it's */`), and one after braces whose JS string holds a brace or a quote (`title={"}"}`, `` title={`a ${b} }`} ``, `title={a /* } */}`): neither holds the tag's quotes or braces.
- **A comment** hides an attribute only in the language it's written in: JavaScript's `//` and `/* */` in JavaScript code (a `.js` or `.ts` file, a `<script>`, a JSX expression, Svelte's, Astro's and MDX's braces, Vue's `{{ }}`, a template's `${}`, between a JSX tag's attributes); CSS's `/* */` in a `<style>`, and `//` with `lang` scss, sass, less or styl; PHP's and EJS's comments inside their tags, and ERB's `<%# %>`; Pug's, Slim's and HAML's comment lines with what's indented under them; an HTML comment anywhere, in a JavaScript string or template literal too when it closes there. Markup text (HTML, Vue, Svelte, Astro, a Lit template, MDX prose, JSX text) never holds a JS comment: `<p>Use /* for globs</p>` hides nothing.
- **Markup inside a JavaScript string** or template literal (a Lit `html` template included) is read too, its value with the string's escapes, as the runtime reads it: in `'<div data-surface="flat\tmd:sunken">'`, `\t` is a tab, so that's two tokens. The build reads the same escapes, every one (`\n`, `\r`, `\t`, `\f`, `\v`, `\b`, `\0`, `\xHH`, `\uHHHH`, `\u{…}`, and a line continuation, one inside a token too), so a token there gets its CSS: `'<div data-surface="flat\fmd:sunken">'` gives `md:sunken` its CSS, and so does `\x6dd:sunken`. In a JSX attribute's string and in HTML, `\t` stays a backslash and a t, for the lint (the build may still find `md:sunken` there, which does no harm).
- **Where**: each token's problem at the line and column where the token is written, in a value over several lines too; a condition and tokens put together, at the attribute's name.
- **In development**, the Vite plugin shows them in the terminal as files change, and the errors on Vite's overlay too, unless the overlay is off (the plugin's `overlay` option, or Vite's `server.hmr.overlay: false`).
- **In `vite build`**, they're warnings: the build never fails on them.
- **In CI**, `surfacent lint [root]` runs the same check and exits with 1 while there's an error. It checks the prefixes against every CSS file under the root that loads the plugin; one that imports through a bundler's alias loads only in part there, so its unknown prefixes are warnings.
- **In the browser**, while the toolbar is open, it marks every element with a problem the toolbar can know in its rendered value, errors and warnings: what the attribute shows by itself, a prefixed token with no CSS on the page, and the lint's warning on a token the build compiles (a negated `:visited`: `data-surface: "not-visited:raised-3" is the same as "raised-3", with no prefix: …`), which the dev server gives (`/__surfacent/css` answers `{ css, problems, warnings }`). Each is marked with a red outline and a (!) at its corner, and the reasons under its attributes when you hover it. It checks again as the page changes. For a token with no CSS it asks the dev server: when the build refused the token, the note is the lint's own message (`data-surface: "hovr" in "hovr:raised" isn't a Tailwind variant or one of this project's. Did you mean "hover"?`); only a token the build compiles but never saw (put together in code, or in a file the build doesn't read) gets "write it out in the attribute". Without a dev server, the note on a token with no CSS says it's one or the other, and that `npx surfacent lint` says which, and the warnings on tokens the build compiles aren't known. A condition, or a value put together in code, is the code's: only the lint in the terminal and in CI sees it. The marks, the hover label, the picker and the prompt give the same notes. On the element opened in the picker it also checks what the CSS can't see around it (padding set outside classes or as a percentage, a rounded parent that isn't a shape, a parent painted by a class instead of a surface, like a `bg-gray-900` sidebar or a background class on `<body>` or `<html>`) and writes it into the prompt.

## Variables

What a component reads, with any Tailwind prefix: `h-(--density-control)`, `size-(--density-control)`, `min-h-(--density-control)`, `px-(--density-inset)`.

| Variable | Is | Use |
| --- | --- | --- |
| `--density-control` | The height of every control where it's used: `density-control` steps of the spacing scale, so density scales it. | `h-(--density-control)`, or `size-(--density-control)` when square |
| `--density-inset` | A control's padding inside where it's used: a third of its height. | `px-(--density-inset)` |

Heights are never chosen: a part that divides a control's surface (a segmented control's items) is `h-full`, and a mark inside a control (a slider's track, a checkbox) is sized like an icon. Tailwind's own `--spacing` and `--text-*` follow density too, so `p-4`, `gap-3` and `text-sm` scale with it; they're Tailwind's, not surfacent's (`--tw-spacing` and `--tw-text-*` under `prefix(tw)`).

## Configuration

Written once for the page, never read in a component. Each setting is a `@plugin "surfacent/tailwind"` option, and its value is on `:root` as `--config-<option>`, which the toolbar's design panels (Surface, Corners, Rhythm) edit live and save back to the block.

| Variable | `@plugin` option | Toolbar | Range | Default |
| --- | --- | --- | --- | --- |
| `--config-surface-dimmer` | none: the app writes it on `<html>` | The toolbar's dimmer slider | 0 to 100 | 100, or 0 on a dark system or with a `dark` class or `data-theme="dark"` on `<html>` |
| `--config-paint` | none: the app writes it on `<html>` | none | 0 or 1 | 1 |
| `--config-strict` | `strict` | Settings · Strict | 0 or 1 | 0 |
| none: it names Tailwind's own prefix | `prefix` | none: written by hand | lowercase letters, as in `prefix(tw)` | none |
| `--config-surface-ground-min` | `surface-ground-min` | Surface · Ground (darkest) | 0 to 1 | 0.17 |
| `--config-surface-ground-max` | `surface-ground-max` | Surface · Ground (lightest) | 0 to 1 | 0.97 |
| `--config-surface-step` | `surface-step` | Surface · Step | 0 to 0.15 | 0.03 |
| `--config-surface-chroma` | `surface-chroma` | Surface · Tint chroma | 0 to 0.06 | 0.008 |
| `--config-surface-hue` | `surface-hue` | Surface · Tint hue | 0 to 360 | 260 |
| `--config-surface-highlight` | `surface-highlight` | Surface · Highlight | 0 to 1 | 0.6 |
| `--config-surface-light` | `surface-light` | Surface · Light (a pad: where the light is around the surface) | 0 to 359deg, counterclockwise from the right: 90 above, 0 the right, 180 the left, 270 below | 90deg |
| `--config-surface-shadow` | `surface-shadow` | Surface · Light (its strength: the handle on the light) | 0 to 2 | 1 |
| `--config-surface-shadow-distance` | `surface-shadow-distance` | Surface · Light (how far the light is from the surface) | 0 to 40px, the farthest cast layer per level | 16px |
| `--config-surface-motion` | `surface-motion` | Surface · Motion | 0 Fast (80ms), 1 Moderate (160ms), 2 Slow (240ms, a little bounce) | 1 |
| `--config-color-accent-hue` | `color-accent-hue` | Surface · Accent (hue) | 0 to 360 | 262 |
| `--config-color-chroma` | `color-chroma` | Surface · Accent (chroma) | 0 to 0.37 | 0.19 |
| `--config-color-tone` | `color-tone` | Surface · Accent (tone) | 0 to 1 | 0.58 |
| `--config-color-step-scale` | `color-step-scale` | Surface · Step scale | 0 to 2 | 0.5 |
| `--config-color-tint` | `color-tint` | Surface · Tint strength | 0 to 1 | 0.15 |
| `--config-material-clarity` | `material-clarity` | Surface · Clarity, of every material at once | 0 to 1: 0 makes every surface solid | 1 |
| `--config-material-glass-clarity` | `material-glass-clarity` | Surface · Glass clarity | 0 to 1, of what its text can spare | 1 |
| `--config-material-glass-blur` | `material-glass-blur` | Surface · Glass blur | 0 to 40px, at the ground's level, and as much again per level above it | 4px |
| `--config-material-glass-bend` | `material-glass-bend` | Surface · Glass bend | 0 to 2, with the import of [Glass that bends](#glass-that-bends) | 1 |
| `--config-material-liquid-clarity` | `material-liquid-clarity` | Surface · Liquid clarity | 0 to 1, of what its text can spare | 1 |
| `--config-material-liquid-blur` | `material-liquid-blur` | Surface · Liquid blur | 0 to 40px, at the ground's level, and as much again per level above it | 0.5px |
| `--config-material-liquid-bend` | `material-liquid-bend` | Surface · Liquid bend | 0 to 2, with the import of [Glass that bends](#glass-that-bends) | 1 |
| `--config-corner-radius` | `corner-radius` | Corners · Radius | 0 to 32px | 12px |
| `--config-corner-min` | `corner-min` | Corners · Minimum | 0 to 1 | 0.66 |
| `--config-density-base` | `density-base` | Rhythm · Base density | 0.75 to 1.25 | 1 |
| `--config-density-step` | `density-step` | Rhythm · Density step | 0 to 0.5 | 0.25 |
| `--config-density-control` | `density-control` | Rhythm · Control height | 6 to 14 spacing steps | 9 (36px) |
| `--config-text-size` | `text-size` | Rhythm · Text size | 10 to 20px | 14px |
| `--config-text-hierarchy` | `text-hierarchy` | Rhythm · Text hierarchy | 1.05 to 1.5 | 1.2 |

- **A material an app names** has the same three settings, `material-<name>-clarity`, `material-<name>-blur` and `material-<name>-bend`, with glass's ranges, and what the block leaves out is glass's. One of them in the block is what makes the name: `material-fog-blur: 30` makes `data-material="fog"`, and its variable is `--config-material-fog-blur`.
- **On `<html>`.** A setting's variable holds its CSS value, which `<html style>` can set for the page over the block, as the toolbar does while it previews: a number as the option takes it (`--config-surface-step: 0.04`), with its unit where it has one (`--config-corner-radius: 12px`, `--config-text-size: 14px`, `--config-surface-light: 90deg`, `--config-surface-shadow-distance: 16px`, `--config-material-glass-blur: 4px`, `--config-material-liquid-blur: 0.5px`), and for `surface-motion` a duration and an easing (`--config-surface-motion: 240ms ease-out`), not the option's number, which would turn every transition off. `--config-strict` only says what the build did, since Tailwind reads `strict` when it builds the CSS: on `<html>` it changes nothing.
- **The dimmer.** There's no light and dark theme: the page sits anywhere between its darkest ground (0, `surface-ground-min`) and its lightest (100, `surface-ground-max`), and every other tone follows it. `<html style="--config-surface-dimmer: 40">` sets it, and wins over a dark system and a `dark` class. An app that also uses `dark:` utilities sets the `dark` class and `color-scheme` while the ground is below 0.5637, where the page's ink turns light, as the toolbar's dimmer does.
- **A region's own theme.** `data-surface="ground"` with a `light` or `dark` class (or `data-theme`) on the same element has a ground of its own, whatever theme the page has: the lightest or the darkest, or anywhere between with `style="--config-surface-dimmer: 40"` beside the class. Everything in it follows that ground, and so does its `color-scheme`. A region without the class follows the page. What a library portals out of it to `<body>` follows the page too: portal it into the region, or give it the same class and ground.
- **Paint.** `<html style="--config-paint: 0">` turns off what surfaces, colors and corners paint, for the whole page: a wireframe of it, its attributes kept. Every surface rests like a ghost on its parent's level, with no fill, line or shadow, every color is the neutral and every corner is square. Text keeps its roles and inks, legible on the ground behind it; density keeps its scale, borders and dividers without a color class the hairline, and the page its ground and dimmer. Focus rings and the marks of native controls without `data-color` keep the accent. At 1, the default, everything paints again, easing over `surface-motion`.
- **A Tailwind prefix.** With `@import "tailwindcss" prefix(tw)`, Tailwind's scale is `--tw-spacing`, and a plugin can't see the import: write `prefix: tw;` in the `@plugin` block too, so density rescales it and `tw:p-4` follows. Without it, `--density-control`, `--density-inset` and concentric corners still work, but Tailwind's own classes keep their size in a dense region. The Vite plugin and `surfacent lint` say when the block's prefix isn't Tailwind's. The attributes never take it.

## Strict

`strict: 1` turns off Tailwind's scales that the attributes replace, `--shadow-*`, `--inset-shadow-*`, `--color-*`, `--radius-*` and `--text-*`, so classes like `bg-red-500`, `rounded-lg`, `text-sm` and `shadow-md` generate nothing and can't come back. Every named color goes with the palette, the ones no attribute replaces too: `bg-white`, `text-white`, a scrim's `bg-black/40`, a gradient's `from-*`, `via-*` and `to-*`, ring, outline, fill and stroke colors. Arbitrary values still work (`bg-[#0b1220]`, `rounded-[7px]`, `text-[13px]`, `shadow-[0_1px_2px_black]`), and so do `bg-transparent`, `bg-current`, `rounded-none`, `rounded-full` and `shadow-none`; the drop and text shadows (`drop-shadow-*`, `text-shadow-*`) stay, without their colors. Turn it on once nothing uses them.

## Examples

Whole elements, with every situation in the attribute. Classes only lay out: size, padding and gaps.

**A page and a card.** `<body>` needs nothing: it's the ground, with the `body` role.

```html
<body>
  <article data-surface="raised" data-corner="1" class="p-6">
    <h2 data-text="heading">Projects</h2>
    <p data-text="prose-muted">Everything you made this month.</p>
  </article>
</body>
```

**Buttons.** The primary one, and a ghost, which is a menu item too: no position, so no paint until it moves.

```html
<button data-surface="raised hover:up active:down" data-color="accent" data-corner="concentric"
        class="h-(--density-control) px-(--density-inset)">Publish</button>
<button data-surface="hover:up active:down" data-corner="concentric"
        class="h-(--density-control) px-(--density-inset)">Cancel</button>
```

**Fields.** One that turns red with an error, and one with an icon, whose wrapper rises while the input inside has focus.

```html
<input data-surface="sunken focus:up" data-color="aria-invalid:red-tint" data-corner="concentric"
       class="h-(--density-control) px-(--density-inset)" placeholder="Your name">
<label data-surface="sunken focus-within:up" data-corner="concentric" class="flex items-center gap-2 px-(--density-inset)">
  <svg …/>
  <input class="h-(--density-control)" placeholder="Search">
</label>
```

**A switch and a slider's thumb**, with a library's parts (Base UI's here). The knob is two steps up, since one would bring it back to the tone around the track, and neutral on the accent. The thumb stays pressed while it's dragged, even where the pointer isn't on it.

```tsx
<Switch.Root data-surface="sunken" data-color="data-checked:accent" data-corner="pill" className="h-6 w-10 p-0.5">
  <Switch.Thumb data-surface="raised-2" data-color="neutral" data-corner="pill" className="aspect-square h-full" />
</Switch.Root>
<Slider.Thumb data-surface="raised-2 hover:up active:down data-dragging:down" data-color="neutral" data-corner="pill" className="size-4" />
```

**Tabs**, or a segmented control: the control has the height, and its items fill it. The picked one still rises on hover.

```html
<div role="tablist" data-surface="sunken" data-corner="1" class="flex h-(--density-control) p-1">
  <button role="tab" data-surface="hover:up active:down aria-selected:raised" data-corner="concentric"
          data-text="caption-muted aria-selected:caption" class="h-full px-3">Month</button>
</div>
```

**Navigation**, with the current page marked.

```html
<a data-surface="hover:up active:down aria-[current=page]:raised" data-text="muted aria-[current=page]:body">Projects</a>
```

**Parts that answer to their row or card.** A thumbnail that rises, and an icon that takes the accent.

```html
<a class="group flex items-center gap-3">
  <div data-surface="raised group-hover:up" data-corner="1" class="size-12"></div>
  Report
  <svg data-color="neutral group-hover:accent" stroke="currentColor" …/>
</a>
```

**A featured card**, which rises twice as far as everything else.

```html
<article data-surface="raised hover:up-2 active:down" data-corner="1" class="p-6">Featured</article>
```

**Breakpoints.** A sidebar that's tight until `lg`, and a section flush with the screen's edges on phones and rounded from `md`.

```html
<aside data-density="tight lg:same">Filters</aside>
<section data-surface="raised" data-corner="0 md:1">Activity</section>
```

**Glass.** A header that turns to glass once the page scrolls under it (`data-scrolled` is the app's own), and a toolbar over a map.

```html
<header data-surface="raised" data-material="data-scrolled:glass" class="sticky top-0 px-6 py-3">Markets</header>
<div role="toolbar" data-surface="raised-2" data-material="glass" data-corner="pill" class="absolute bottom-4 flex p-1">
  <button data-surface="hover:up active:down" data-corner="concentric" class="size-(--density-control)">+</button>
</div>
```

**Color for meaning.** A status badge, a link, a status word and a chart's bar, which paints with `currentColor`.

```html
<span data-surface="flat" data-color="red-tint" data-text="caption" data-corner="pill" class="px-2">Failed</span>
<a data-color="accent">View invoices</a>
<p data-color="green">Ready</p>
<svg><rect data-color="blue" fill="currentColor" /></svg>
```

**The dimmer**, set by the visitor.

```html
<html style="--config-surface-dimmer: 40">
```

**A region that stays dark**, whatever theme the page has.

```html
<footer class="dark" data-surface="ground"><p data-text="muted">Everything here follows the dark ground.</p></footer>
```

## Setup

The README has the short version of this, to paste into an agent or to follow by hand.

### Requirements

- **Tailwind CSS v4**, configured in CSS (`@import "tailwindcss"`), with `@tailwindcss/node`, which `@tailwindcss/vite` already brings: prefixes are compiled with it.
- **React 19**, for the toolbar.
- **Vite**, for the prefixed tokens, the lint while you work, the toolbar's Save and for finding the MCP server by itself. Without it only values at rest get CSS (see [Without Vite](#without-vite)).
- **Node 20** or later, for the MCP server and `surfacent lint`.
- **Browsers**: Chrome and Edge 138+, Safari 16.4+, Firefox 128+, for `@property`, `oklch()`, relative colors, `color-mix()` and CSS math (`pow()`, `sqrt()`, `round()`, `sign()`, `abs()`, `cos()`, `sin()`), and `backdrop-filter` for glass: `sign()` and `abs()` set the least Chrome and Edge. Safari eases from 17.2, which brings `linear()`; before it, nothing eases. An ink alone inside a title takes the title's weight through container style queries (Chrome 111+, Safari 18+, not yet Firefox); without them it looks the same unless it has a weight of its own.

It's a development dependency (`npm install -D surfacent`, `bun add -d surfacent`): the plugins run when your CSS is built, and the toolbar and the MCP server only run in development.

### The Tailwind plugin

Add it after Tailwind, in the CSS file that imports Tailwind:

```css
@import "tailwindcss";
@plugin "surfacent/tailwind";
```

Settings go in the block, and the toolbar's Save writes them there:

```css
@plugin "surfacent/tailwind" {
  surface-ground-min: 0.17;
  surface-ground-max: 0.97;
  surface-step: 0.03;
  corner-radius: 12;
}
```

Every setting is in [Configuration](#configuration), and naming a material is one too: `material-fog-blur: 30;` makes `data-material="fog"` ([Material](#material)). Settings also become CSS variables on `:root`, `--config-<key>`, which is how the toolbar previews a change before you save it. A page can set one on `<html>` over the block: the variable holds the CSS value, a number with its unit where it has one (`--config-corner-radius: 12px`, `--config-text-size: 14px`, `--config-surface-light: 90deg`, `--config-surface-shadow-distance: 16px`), and for the motion a duration and an easing (`--config-surface-motion: 240ms ease-out`), not the option's number. `strict: 1` turns off the Tailwind scales the attributes replace ([Strict](#strict)); `--config-strict` only says what the build did, so writing it on `<html>` changes nothing.

If Tailwind has a prefix (`@import "tailwindcss" prefix(tw)`), repeat it in the block, `prefix: tw;`: a plugin can't see the import, and density rescales Tailwind's scale by its name, `--tw-spacing`. The attributes never take the prefix. The Vite plugin and `surfacent lint` tell you when the block's prefix isn't Tailwind's.

### The Vite plugin

```ts
// vite.config.ts
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { surfacent } from "surfacent/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [surfacent({ css: "src/index.css" }), react(), tailwindcss()],
});
```

It does these things:
- **Prefixed CSS.** It reads your code for tokens with a prefix and adds their CSS to the CSS file that loads the Tailwind plugin, compiled with that file's Tailwind, its `@custom-variant`s and plugins included, and read through Vite's aliases as Tailwind's Vite plugin reads it. In development a token you write applies without a restart. It reads the files Tailwind reads: from the Vite root, following the CSS's `@source`, `@source not` and `source()` (a package outside the root too) and links, and skipping the folders Tailwind skips (`node_modules`, `.git`, `.next`, `.svelte-kit`, `.turbo`, `.vercel` and the like) and what `.gitignore` ignores; build output is read unless `.gitignore` leaves it out.
- **Lint.** In the same read, it checks every `data-*` attribute ([Lint](#lint)), its prefixes against every CSS file that loads the plugin: in development in the terminal, and errors on Vite's overlay unless it's off; in `vite build` as warnings. `surfacent lint` is the check that fails, for [CI](#ci).
- **Settings.** It lets the toolbar read and save the settings in the `@plugin` block.
- **Preview.** It compiles the tokens a preview needs that the code doesn't have yet, all of a value's at once in Tailwind's order, so the toolbar previews them at once.
- **MCP.** It tells the toolbar where the MCP server is and how to start it, and adds surfacent's MCP server to `.mcp.json` at the project root, so Claude Code offers it in this project. An existing `surfacent` entry and other servers are left as they are.

The prefixed CSS and the lint run in the build too; the rest only in development.

| Option | Default | |
| --- | --- | --- |
| `css` | `"src/index.css"` | The CSS file with the `@plugin "surfacent/tailwind"` block, relative to the Vite root: where Save writes. |
| `mcpPort` | `SURFACENT_PORT`, else `4848` | The MCP server's port, if you run it on another one. |
| `mcpConfig` | `true` | Add the MCP server to the project's `.mcp.json`. |
| `overlay` | Vite's `server.hmr.overlay` | Show the lint's errors on Vite's error overlay in development. |

### The toolbar's component

Render it next to your app, in development only:

```tsx
import { Surfacent } from "surfacent";

export function Root() {
  return (
    <>
      <App />
      {import.meta.env.DEV && <Surfacent />}
    </>
  );
}
```

Open it with the button at the bottom right, or ⌘⇧F. Useful props:

| Prop | |
| --- | --- |
| `appName` | Your app's name, included in copied prompts. |
| `endpoint` | The MCP server's URL. Only needed without the Vite plugin. |
| `onCopy` | Called with the prompt whenever you copy one. |
| `open`, `onOpenChange` | Drive the drawer from your page: given `open`, the toolbar follows it, and its button, Esc, its × and ⌘⇧F ask through `onOpenChange`. |
| `pickOnOpen` | Whether opening the drawer starts picking, a click on the page picking the element under it. Defaults to `true`; with `false` the page stays usable until the drawer's pick button or P starts picking, and Esc stops it. |
| `onPlacementChange` | Called with where the drawer opens: the `side` its button is on, and whether it's `docked` beside the page, which it pushes, or floats over it. |

The exact JSX line of a picked element comes from React's development build, so the agent edits the right element.

### Glass that bends

CSS blurs what's behind an element, but can't bend it. Glass and liquid look as Apple's do with one import, once, in the app's client entry:

```ts
// src/main.tsx
import "surfacent/material";
```

It draws the sheets of every material with a bend (`material-glass-bend`, 1 by default) with WebGL, in the numbers of iOS 27's glass:

- **The edge is a lens.** It shows what's further in, pushed outwards, on a sheet above its parent; what's around it on one below; nothing bent on a flat one. The setting is how much a raised sheet on the page bends, 1 as much as Apple's; `raised-2` bends half as much again and `raised-3` twice as much, up to three quarters of the sheet's shorter side.
- **The edge is lit from above and below**, wherever `surface-light` is, as Apple's is, and a dark hairline goes along its left and right. `surface-highlight` says how strong that light is. The shadow still falls away from `surface-light`.
- **The tone is the glass's.** What shows through is lifted off black and kept off white, and a neutral sheet adds next to nothing of its own fill, so on a dark page glass is lighter than a solid surface. A colored one keeps its color (`data-color="accent-tint"`). A move still shows: `hover:up` brightens it, `active:down` darkens it.
- **Text keeps its floors.** Each point is held to the tone the ink was found for, keeping its hue: where Apple's would leave white text on white, this is darker.
- **Small glass turns light or dark** by what's behind it, as Apple's bars and buttons do, and its text and everything on it with it: a neutral sheet up to 88px on its shorter side. On a dark page it's light only over what's nearly white. On a light one it's dark where white text reads better on what shows through than black: over navy for liquid, over what's nearly black for glass, which frosts it lighter. It turns back later than it turned, so what scrolls behind it doesn't make it flicker, and nothing the element does turns it: only what's behind it. A larger sheet, one of a color and everything on a sheet that turned keep the side they have.

And about the import:


- **It loads when it's needed.** The import is about 1 KB; what draws, about 28 KB gzipped, loads once a sheet on the page bends.
- **Without it, glass is a plain blur** over its own fill, unbent, with the line and the light of any surface: on the server and until it loads, without WebGL2, in Safari before 17, on paper, and always for a field, what scrolls and a sheet that's rotated.
- **It paints the page under the sheet by itself**, so it shows what it can read: not what's inside an `<iframe>`, nor an image or a video from another site that doesn't allow it (CORS: the console names each), and an element's `filter`, `mask` and `mix-blend-mode` are left out. Keep the bend for what floats over the app's own content.
- **What it adds to the page**: a canvas in each of those sheets, in a closed shadow root, where neither the app's selectors nor its framework see it. An element that can't have one (`<button>`, `<a>`, `<label>`, `<li>`) gets it as its first child, so `first:` doesn't match the app's own there.

### The MCP server

The toolbar hands notes to your agent through surfacent's MCP server. With the Vite plugin, the project's `.mcp.json` already has it: Claude Code asks once to approve it. Commit that file so everyone on the project gets it. To connect Claude Code once for every project instead:

```bash
claude mcp add surfacent -s user -- npx -y surfacent mcp
```

Other agents (Cursor, Windsurf, and others) take the same command in their MCP config:

```json
{
  "mcpServers": {
    "surfacent": { "command": "npx", "args": ["-y", "surfacent", "mcp"] }
  }
}
```

The agent starts the server, and the toolbar connects to it by itself. In a project that has surfacent installed, `npx` runs that version, so the server and the toolbar always match.

Then ask your agent to **listen**, for example: "listen for surfacent notes". It calls `surfacent_listen` and picks up every note you send while it listens.

To run only the toolbar's side of the server, without an agent: `npx surfacent mcp --http-only`.

### CI

```bash
npx surfacent lint
```

It checks every `data-*` attribute in the files Tailwind reads, from the current folder (or the one you pass) and wherever the CSS's `@source` points, against the variants of every CSS file there that loads the plugin, prints each problem with its file, line and column, and exits with 1 while there's an error; warnings alone exit with 0. The dev server and `vite build` only warn, so this is the check that keeps a wrong attribute out of `main`. It can't see Vite's config: a CSS that imports through an alias loads only in part, and its unknown prefixes are warnings.

### Without Vite

The toolbar works in any React 19 app. In Next.js, for example, it's a client component: render it when `process.env.NODE_ENV === "development"`.

Without the Vite plugin, three things change:
- **Prefixes:** only the values at rest get CSS, from the Tailwind plugin; tokens with a prefix (`hover:up`, `md:sunken`) get none. `surfacent lint` still checks every attribute.
- **The MCP server:** pass its URL, as in `<Surfacent endpoint="http://127.0.0.1:4848" />`.
- **Save:** the design panels still preview live, but saving needs the plugin. Copy the values into your `@plugin` block yourself.

## The toolbar

### Picking intents

The toolbar's button sits in a corner of the window: drag it to another one and it stays there. It opens a drawer on its side, docked against the window's edge: the page narrows to make room, so the drawer covers nothing (only elements the page fixes to the window stay under it). With Settings → **Drawer mode** on, it floats over the page instead, which stays usable beside it. Tabs run along the drawer's top (the element, Notes, Surface, Corners, Rhythm, Settings), with the parts of the one picked under them.

Click an element and the Element tab opens on it:
- **Style** has one row per aspect. Hovering a value previews it on the page at once, and clicking picks it. On a scale, like Corners, dragging the slider picks. Without the attribute a row says Not set, or, where that's one of its values, that value: density is Same, and a surface is Solid unless it's part of a sheet of glass. Picking that value removes the attribute.
- **States** lists what the element does in each state (below).
- **Note** takes your own words, for anything the attributes don't say.

While an element is picked, the bar at the drawer's foot names it, walks to its parent or child, and opens its source in your editor. Apply there, or a click anywhere on the page, records the note.

The preview stays on the page, across reloads, until the agent writes the attribute into your source, so you never wait for the agent to see the result. Esc or Cancel undoes it, the CSS it needed too. Closing the toolbar (the drawer's ×, or ⌘⇧F) undoes every preview no note owns yet: the value picked, an option the pointer is over, the element's mark and the CSS fetched for it. A note's preview stays until the agent applies it. Esc on a saved note closes it, taking away the option the pointer is over and keeping the note's value. With no note open, Esc closes the drawer.

A row edits the value at rest and leaves the prefixed tokens as they are: picking raised on `flat md:sunken` gives `raised md:sunken`. States lists the states the element responds to, a row each with what it changes in words (Focus: Up · Faint), read from its attributes: none until one is written. Add state offers the states of the element's kind (a text field: Hover, Focus, Invalid, Disabled, Read-only, Empty; a toggle: Hover, Focus, Press, Checked, Disabled), written with the prefix its library uses (`data-checked:` on Base UI, `aria-checked:` otherwise). Hover and Focus start rising (`hover:up`, `focus:up`) and Press sinking (`active:down`); the others start with nothing. A row opens to the same controls as the value at rest, for that state alone: Same keeps what it is at rest, and the surface adds its move (Up or Down). Text offers only its ink in a state, and density and corners nothing: a state that changes a size moves what's around it, and one that changes a shape is rare. The attributes still take them behind any prefix (`data-corner="0 data-checked:1.25"`), listed under their aspect as written. Hovering a row shows the element in that state; × takes the state away, its tokens in every attribute. A token your code doesn't have yet still previews: the dev server compiles every prefixed token of the value at once, so they apply in Tailwind's order as the build will, for the previewed element only. If the dev server drops the connection, the next preview asks again.

While the toolbar is open, clicks select instead of interacting. Other keys:
- The arrows in the foot bar (⌥↑/⌥↓ from the note field) walk to the parent or back, since surfaces are usually containers.
- ⌘-click (Ctrl-click) picks the element under an overlay.

The toolbar flags what the CSS can't see with a red (!) beside the aspect's label, and the prompt tells the agent what to fix. Examples: a rounded parent that isn't a shape, padding set outside Tailwind classes or as a percentage, or a parent painted by a class instead of a surface (a `bg-gray-900` sidebar, a background class on `<body>` or `<html>`), which a raised card inside doesn't see.

While it's open, the toolbar also marks every element on the page whose attribute the lint would refuse, whose prefixed token has no CSS, or whose token the build compiles with a lint warning (a negated `:visited`, which the dev server reports): a red outline with a (!) at its corner, and the reasons under its attributes when you hover it. It checks again as the page changes. For a token with no CSS it asks the dev server why. When the build refused it, the note is the lint's own message (`"hovr" in "hovr:raised" isn't a Tailwind variant or one of this project's. Did you mean "hover"?`). Only a token the build compiles but never saw, put together in code or in a file the build doesn't read, gets "write it out in the attribute". Without a dev server the note says it's one or the other, and that `npx surfacent lint` says which. The marks, the hover label, the picker and the prompt give the same note.

### Sending to your agent

The MCP side has one state, with the same name and color everywhere: the dot on the corner button and the status beside the drawer's title.

| State | Meaning |
| --- | --- |
| **Not connected** (red) | No MCP server. Copy your notes, or connect an agent ([The MCP server](#the-mcp-server)). |
| **Not listening** (yellow) | A server, but no agent listening. Ask your agent to listen. |
| **Listening** (purple) | An agent is in listening mode: your notes go to it. |

Notes stay in the toolbar until an agent listens:
- **Auto send** (on by default, in Settings): each note goes to the listening agent as you make it, along with any made before.
- **Auto send off:** a Send button joins the drawer's header, and sends them all at once.
- **Copy (C) and Clear (X):** they appear while there are notes no agent has. Copying gives you a prompt to paste into any agent.

A note an agent took turns its marker purple with a bot, and the note says an agent is on it. When the agent resolves it, the marker leaves. If you change a note after that, it goes back to the agent. Deleting a note the agent already applied keeps what your code renders.

### Suggestion mode

Press **S** (it needs a listening agent). The toolbar scans the page for two kinds of elements: ones that still carry classes an aspect replaces, and interactive ones that don't move. It sends them to the agent with the full guide: the philosophy, why each aspect exists, and when each value fits.

The agent answers with intents. They come back as dashed markers, previewed on the page, and your code doesn't change. In the review bar above the drawer's tabs:
- ← → walk through the suggestions: each step scrolls to the element and opens it in the element tab;
- Before shows the page without them;
- you accept or reject each one, or all at once.

Accepted suggestions become ordinary notes, sent like any other.

### Design settings

The drawer's Surface, Corners and Rhythm tabs hold every setting, as sliders and switches, a part per group (Surface, Color and Material; Density and Text), with a control for each setting of the materials the app names. A setting's label shows what it does on hover and on keyboard focus: Tab reaches it. Changes apply to the page live, and Save writes them into your `@plugin` block, each where it already is and the new ones at the end, leaving your comments. A changed setting's label stays blue until saved.

The dimmer, at the drawer's foot, moves the page between its darkest ground (0) and its lightest (100): the control a visitor would get. It's kept in this browser and never saved to the block. See [Configuration](#configuration).

### Migrating an app

Settings → **Copy migration prompt** gives your coding agent everything it needs to move an app to surfacent:
- install, the `@plugin` block (with the settings you tuned), the Vite plugin, and what changes as soon as it's installed;
- every attribute, how the app's classes and their states map to them, and the order to convert in;
- searches for what's left, `surfacent lint`, and a section for the app's AGENTS.md or CLAUDE.md.

The suggestions you accepted are listed as already decided. [MIGRATION.md](../../../../MIGRATION.md) is the same prompt, with the default settings.

## Agents (MCP)

One process does two jobs. `npx surfacent mcp` serves the toolbar over HTTP on `127.0.0.1:4848`, and the agent's tools on stdio. An agent that starts while another surfacent server holds the port uses that one, so two agents see the same notes.

| Command | |
| --- | --- |
| `surfacent mcp` | Both sides: what an agent's MCP config runs. |
| `surfacent mcp --http-only` | Only the toolbar's side, e.g. from a terminal. |
| `surfacent mcp --mcp-only` | Only the tools, on a server already running. |
| `--port <n>` | Another port (default 4848, or `SURFACENT_PORT`). |
| `--store <file>` | Where notes are kept (default `~/.surfacent/annotations.json`). |
| `surfacent lint [root]` | Checks every attribute under the root (default: the current folder) and exits with 1 on an error ([Lint](#lint)). |

| Tool | What it does |
| --- | --- |
| `surfacent_guide` | The philosophy, how each attribute is written, what each aspect and value means (why it exists, when it fits), and how to apply a note. |
| `surfacent_listen` | Listening mode. It waits for work and returns it: the notes sent to it, which it marks as being worked on (the purple marker), and suggestion requests, with the guide to answer them. Notes made in a row come together. While it waits, and for 15 s after (the gap before the next call), the toolbar shows Listening. |
| `surfacent_resolve`, `surfacent_dismiss` | A note applied, with a summary (the toolbar drops its preview and the marker leaves), or declined, with a reason. A note that only asks a question is answered in the agent's reply, then resolved. |
| `surfacent_suggest` | Answers a suggestion request: intents for the candidates that need them, each with a reason, checked the way the lint checks attributes. |

**The listening loop:**
1. Call `surfacent_listen`.
2. Apply each note it returns, then resolve it.
3. Answer each suggestion request with `surfacent_suggest`, with no code changes.
4. Call `surfacent_listen` again.

Notes outlive the agent: the store file is written atomically and flushed when the process exits. A store that can't be read is moved aside, never overwritten.

**Security:** the server only answers this machine.
- Requests from another address, or with a Host header that isn't local (what a DNS-rebinding page sends), get a 403.
- Browsers only get CORS headers on dev origins: localhost, `*.localhost`, private network addresses, `.local`, `.test` and `.internal`.

What the toolbar sends becomes instructions for an agent, so other sites can't add to it.

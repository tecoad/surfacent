# Surfacent

Say what an element is, not what it looks like. Instead of picking colors, radii and sizes for each element, you mark it with an intent, like `data-surface="raised"`, `data-corner="1"` or `data-text="caption-muted"`. A Tailwind CSS plugin then derives the CSS from a few global settings, relative to where the element sits. A raised card inside a raised card is one step lighter again, and a button inside a card follows the card's corner. States, interaction and breakpoints go in the same attribute, with Tailwind's prefixes: `data-surface="raised hover:up active:down"`.

Picking intents happens on the page itself. A toolbar lets you click an element, choose its intents and see them live. The notes then go to your coding agent over MCP, and the agent writes the attributes into your source.

> **Built for Tailwind CSS v4.** Surfacent started as a Tailwind plugin, and Tailwind v4 is what it needs today. The attributes and the CSS they generate are plain CSS, but three things lean on how v4 works:
>
> - **Density** rescales the `--spacing` variable that every v4 spacing utility is computed from.
> - **Concentric corners** reads the padding that the `p-*` classes publish.
> - **Prefixes** are Tailwind's own variants, compiled by your project's Tailwind, so `@custom-variant`s work too.
>
> Plain CSS can't read another element's padding, and its sizes don't share one variable. Without Tailwind v4, those would need conventions of their own. Other stacks may come later.

## How it works

The tool is built in layers called **aspects**. Each one owns one attribute, its values, its settings and the CSS it generates:

| Attribute | Says |
| --- | --- |
| `data-surface` | How an element sits on what's below it (`flat`, `raised`, `sunken`, `ground`), and how it moves when people point at it or press it (`up`, `down`). Attention brings it closer, a press pushes it in. |
| `data-color` | What it's made of: the `accent`, a hue for meaning (`red`, `green`…), solid or as a tint (`red-tint`). |
| `data-corner` | Its radius: `concentric` with the shape it sits in, or its own, on a scale. |
| `data-density` | How much room a region takes, relative to its context: `tight`, `loose`… |
| `data-text` | What a piece of text is: `title`, `prose`, `caption`… (`<body>` has `body`), with an optional ink (`caption-muted`, `caption-faint`), also alone (`muted`). |

Every intent is relative to its context: an element reads its nearest ancestor in the same aspect, and nothing renders a fixed color or size.

Every situation goes in the attribute, with Tailwind's prefixes: `data-surface="flat md:sunken aria-selected:raised hover:up"` says what the element is at rest, from `md` on, while it's selected and while the pointer is over it. Any variant works, a new state needs nothing new, and nothing is chosen in JSX. See [States, breakpoints and interaction](#states-breakpoints-and-interaction).

The attribute wins: what it owns on its element (a surface's fill, ink, line and shadow, a radius, a text's size and ink) ignores every class, whatever its variant, even with `!important`. Moving to surfacent is adding attributes; the classes they replace stop doing anything. See [Precedence](#precedence).

Every name carries its aspect's, and its shape says what it's for: `data-<aspect>` is what an element is, in every situation, and `--<aspect>-<name>` what a component reads (`h-(--density-control)`). Settings are `--config-<aspect>-<name>` (with `--config-strict` and `--config-paint`, the two without an aspect), and the rest is internal, `--_<aspect>-<name>`. There are no classes, and what a surface or a color already paints (fills, inks, lines, shadows) has no name at all. The mental model and every name, with every value, are in [packages/core/src/aspects/AGENTS.md](packages/core/src/aspects/AGENTS.md).

The CSS comes from two places:
- **The Tailwind plugin** writes the CSS of every value at rest, always, so a value passed through a prop works.
- **The Vite plugin** reads your code for the tokens with a prefix (`hover:up`, `md:sunken`), the way Tailwind reads it for classes, and adds their CSS in Tailwind's order. In the same read it checks every attribute ([Lint](#lint)).

## Requirements

- **Tailwind CSS v4**, configured in CSS (`@import "tailwindcss"`), with `@tailwindcss/node`, which `@tailwindcss/vite` already brings: prefixes are compiled with it.
- **React 19**, for the toolbar.
- **Vite**, for the prefixed tokens, the lint while you work, the toolbar's Save and for finding the MCP server by itself. Without it only values at rest get CSS (see [Without Vite](#without-vite)).
- **Node 20** or later, for the MCP server and `surfacent lint`.
- **Browsers**: Chrome and Edge 138+, Safari 16.4+, Firefox 128+, for `@property`, `oklch()`, relative colors, `color-mix()` and CSS math (`pow()`, `sqrt()`, `round()`, `sign()`, `abs()`, `cos()`, `sin()`): `sign()` and `abs()` set the least Chrome and Edge. Safari eases from 17.2, which brings `linear()`; before it, nothing eases. An ink alone inside a title takes the title's weight through container style queries (Chrome 111+, Safari 18+, not yet Firefox); without them it looks the same unless it has a weight of its own.

## Install

```bash
npm install -D surfacent
```

With bun: `bun add -d surfacent`.

It's a development dependency. The plugins run when your CSS is built, and the toolbar and the MCP server only run in development.

## Setup

### 1. The Tailwind plugin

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

Every setting is listed with its aspect [below](#aspects). Settings also become CSS variables on `:root`, `--config-<key>`, which is how the toolbar previews a change before you save it. A page can set one on `<html>` over the block: the variable holds the CSS value, a number with its unit where it has one (`--config-corner-radius: 12px`, `--config-text-size: 14px`, `--config-surface-light: 90deg`, `--config-surface-shadow-distance: 16px`), and for the motion a duration and an easing (`--config-surface-motion: 240ms ease-out`), not the option's number. `strict: 1` turns off the Tailwind scales the attributes replace ([Strict](#strict)); `--config-strict` only says what the build did, so writing it on `<html>` changes nothing.

If Tailwind has a prefix (`@import "tailwindcss" prefix(tw)`), repeat it in the block, `prefix: tw;`: a plugin can't see the import, and density rescales Tailwind's scale by its name, `--tw-spacing`. The attributes never take the prefix. The Vite plugin and `surfacent lint` tell you when the block's prefix isn't Tailwind's.

### 2. The Vite plugin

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
- **Lint.** In the same read, it checks every `data-*` attribute ([Lint](#lint)), its prefixes against every CSS file that loads the plugin: in development in the terminal, and errors on Vite's overlay unless it's off; in `vite build` as warnings. `surfacent lint` is the check that fails, for CI (step 5).
- **Settings.** It lets the toolbar read and save the settings in the `@plugin` block.
- **Preview.** It compiles the tokens a preview needs that the code doesn't have yet, all of a value's at once in Tailwind's order, so the toolbar previews them at once.
- **MCP.** It tells the toolbar where the MCP server is and how to start it, and adds surfacent's MCP server to `.mcp.json` at the project root, so Claude Code offers it in this project (step 4). An existing `surfacent` entry and other servers are left as they are.

The prefixed CSS and the lint run in the build too; the rest only in development.

| Option | Default | |
| --- | --- | --- |
| `css` | `"src/index.css"` | The CSS file with the `@plugin "surfacent/tailwind"` block, relative to the Vite root: where Save writes. |
| `mcpPort` | `SURFACENT_PORT`, else `4848` | The MCP server's port, if you run it on another one. |
| `mcpConfig` | `true` | Add the MCP server to the project's `.mcp.json`. |
| `overlay` | Vite's `server.hmr.overlay` | Show the lint's errors on Vite's error overlay in development. |

### 3. The toolbar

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

### 4. Your coding agent (MCP)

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

### 5. CI

```bash
npx surfacent lint
```

It checks every `data-*` attribute in the files Tailwind reads, from the current folder (or the one you pass) and wherever the CSS's `@source` points, against the variants of every CSS file there that loads the plugin, prints each problem with its file, line and column, and exits with 1 while there's an error; warnings alone exit with 0. The dev server and `vite build` only warn, so this is the check that keeps a wrong attribute out of `main`. It can't see Vite's config: a CSS that imports through an alias loads only in part, and its unknown prefixes are warnings.

## Using the toolbar

### Picking intents

The toolbar's button sits in a corner of the window: drag it to another one and it stays there. It opens a drawer on its side, docked against the window's edge: the page narrows to make room, so the drawer covers nothing (only elements the page fixes to the window stay under it). With Settings → **Drawer mode** on, it floats over the page instead, which stays usable beside it. Tabs run along the drawer's top (the element, Notes, Surface, Corners, Rhythm, Settings), with the parts of the one picked under them.

Click an element and the Element tab opens on it:
- **Style** has one row per aspect. Hovering a value previews it on the page at once, and clicking picks it. On a scale, like Corners, dragging the slider picks.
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
| **Not connected** (red) | No MCP server. Copy your notes, or connect an agent (setup step 4). |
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

The drawer's Surface, Corners and Rhythm tabs hold every setting, as sliders and switches, a part per group (Surface and Color, Density and Text). A setting's label shows what it does on hover and on keyboard focus: Tab reaches it. Changes apply to the page live, and Save writes them into your `@plugin` block. A changed setting's label stays blue until saved.

The dimmer, at the drawer's foot, moves the page between its darkest ground (0) and its lightest (100): the control a visitor would get. It's kept in this browser and never saved to the block. See [The dimmer](#the-dimmer).

### Migrating an app

Settings → **Copy migration prompt** gives your coding agent everything it needs to move an app to surfacent:
- install, the `@plugin` block (with the settings you tuned), the Vite plugin, and what changes as soon as it's installed;
- every attribute, how the app's classes and their states map to them, and the order to convert in;
- searches for what's left, `surfacent lint`, and a section for the app's AGENTS.md or CLAUDE.md.

The suggestions you accepted are listed as already decided. [MIGRATION.md](MIGRATION.md) is the same prompt, with the default settings.

## Aspects

### Surface

`data-surface` says how an element sits on the surface below it, its **position**:

- `flat`: the tone of what it sits on, separated by a hairline.
- `raised`: one step lighter than what it sits on, casts a shadow.
- `sunken`: one step darker than what it sits on, inner shadow.
- `ground`: back to the page tone, wherever it is nested, inside a colored surface too (`data-color` on the ground itself keeps its color).

Everything is relative to the nearest surface ancestor, never a fixed color: `flat` inside a `raised` card is the card's tone, and a `raised` popover inside it is one more step. A step suffix takes more than one: `raised-2`, `sunken-3` (Steps in the picker: − and +, shown only on `raised` and `sunken`). One step the other way comes back to the tone around the parent: a `raised` fill in a `sunken` track, or a `sunken` footer flush with a `raised` card. That's fine while the parent's padding keeps them apart, like an input in a card. Where the element reaches its parent's edge, the two meet in the same tone, so it needs a second step. The toolbar's picker notes these elements and suggests the step, so nothing is inferred and the attribute always says how far it is.

A position is always measured from the parent, at rest or behind a prefix: `flat md:sunken` is one step below the parent from `md` on, not one below flat, and `flat hover:sunken` is sunken on hover, one step below the parent, with no move.

A surface is relative to where it is in the DOM: a menu or popover portaled to `<body>` sits on the ground, not on the dialog that opened it. Portal it into its opener (libraries take a `container`), or, where that can't be done, give it one more step: `data-surface="raised-2"`.

#### Moves

How a surface answers to people is part of the same attribute, as **moves**: `up` and `down`, only after a prefix. One physical law for every element: attention brings it closer, force pushes it in.

```html
<button data-surface="raised hover:up active:down">Deploy</button>
<input data-surface="sunken focus:up">
<label data-surface="sunken focus-within:up"><svg …/><input></label>
<article data-surface="raised hover:up-2 active:down">Featured</article>
<button data-surface="hover:up active:down">Cancel</button>
```

A move starts from wherever the element is, and a prefix replaces only the part it writes, its position or its move: `raised hover:up` stays raised on hover and rises from there, and a tab with `aria-selected:raised` still rises with `hover:up`. Prefer moves for interaction: a position behind `hover:` replaces the position instead, measured from the parent with no move.

Every element moves alike: without a share, `up` and `down` travel 60% of a level, so `up` rises 0.6 of a level. `-2` and `-3` travel two and three times as far (`hover:up-2` rises 1.2), and a share after `/`, from 0 to 100, sets the part for one token: `hover:up-2/50` rises 1 level and `active:down-3/100` sinks 3. Write one only where an element must move differently from the rest.

When two moves apply at once, the one Tailwind applies last wins: `active:` comes after `hover:`, so a press sinks. `hover:` only applies on devices that hover, so a tap leaves nothing raised, and a move never applies to a disabled element (`disabled`, `aria-disabled="true"`), nor to anything inside one: a part of a disabled button, an item of an `aria-disabled` menu, anything in a disabled fieldset but its first legend, which HTML leaves enabled (a checkbox there can turn the fieldset on). A part a library marks while it's dragged keeps its move with `data-dragging:down` (Base UI, React Aria), like a slider's thumb, even where the pointer isn't on it.

A move only changes the element's level, and its tone follows from the level, whatever moved it. Above the parent, the top-edge light and the cast shadow grow with its height, whatever the position: a raised surface's as it rises, shrinking as it's pushed in, and a flat one that rises casts like a raised one at the level it reaches. Below the parent it casts nothing and is a recess as deep as it is: a sunken surface's deepens as it sinks and fades as it rises, and a raised one pushed in past its parent, or flat pressed, sinks into one. Flat keeps its line. An element with only prefixed tokens, no position, is a ghost: on its parent's level with no fill, line or shadow, as if it had no attribute, and its text keeps the color around it. While it moves it shows its fill and its line at its new level, as flat draws them, lighter risen and darker pressed, faded in with the move; risen, it casts the shadow of the level it reaches too. Its text eases to an ink that reads on both what's behind it and its fill, and back to the color around it with the fill when the move ends, never at once. Ghost buttons, menu items and list rows: `data-surface="hover:up active:down"`. A prefixed position paints it in that state: `hover:up active:down aria-[current=page]:raised`.

#### Light and motion

Light comes from one direction, `surface-light`: above by default. Besides the tone, each surface carries its elevation above the ground (+1 per raised level, −1 per sunken, reset by `ground`). The higher a surface, the closer to the viewer: more light catches the edge facing the light (scaled by `surface-highlight`) and its cast shadow reaches further from the light and softens, while a crisp contact shadow stays at the edge. What it casts is five layers, as the Figma plugin Beautiful Shadows layers them: each further, softer and fainter than the last. The farthest falls `surface-shadow-distance` away per level (16px by default, up to 6 levels), the others 1/25, 4/25, 9/25 and 16/25 of it, by the square of their place, so the near ones bunch up under the edge and the far ones spread out; their blur grows from 0.088 to 0.28 of that distance; their strength falls in an S, so the far ones fade out; all as dark as `surface-shadow`. The light's direction, its distance and its strength are one control in the Design panel: drag the light around the surface, and the handle on it for its strength. A thin surface's far layers show apart, as a long shadow does. With the light at 0, the right, a card's right edge is lit and its shadow falls left; a recess's shade sits under the edge facing the light and its lit lip across from it. That shade follows the same light, closer: a sixteenth of `surface-shadow-distance` away and an eighth of it soft for each level of depth (1px and 2px at the default), as dark as `surface-shadow`. The fill is never touched, and the light is drawn on the edge line. Every value draws that line inside its box, so a surface keeps its size and curve whatever its value. On a dark fill a raised surface has no edge line, which would light its whole outline: the top-edge light alone outlines it, as in Tailwind's docs (`inset 0 1px 0 0` white over a slightly lighter fill). Only the shadows of a surface above its parent fall outside, on what's below. A child flush with the edge that paints its own background (a sticky header) covers the line: inset it by 1px (`mx-px mt-px`). A card at z=1 gets a faint top edge and a soft shadow, a menu on it (z=2) twice both, and a raised button that gets attention rises 0.6 of a level, its light and shadow growing with it. A flat button rises too, and casts the shadow of the level it reaches: a flat stepper with `hover:up` in a raised card is at z=1.6 hovered and casts a 25.6px drop (its farthest layer), while at rest it casts nothing. Sunken surfaces get no highlight or cast shadow, only an inner shadow and a lit lower lip, unless a move takes them above their parent. A surface owns `box-shadow` whole: Tailwind's rings and inset shadows don't show on it, and a focus ring there is an outline. In forced colors (a high-contrast theme), which drops shadows and repaints fills, the edge is an outline in the system's text color instead, a pixel wider while the surface moves, and with keyboard focus it's the system's focus ring, a 2px `Highlight` outline, whatever the element's own focus style.

What a prefix changes on an attribute eases, timed by `surface-motion`: a move, a surface's new paint, a color's or a text's new ink, a new radius, and the dimmer, which eases the page with every surface on it. An element eases only what its own attributes paint: a class that changes something else (`hover:bg-blue-700` on a `data-corner` button) changes it at once, as without the attribute. Each element eases its own paint and they all start together, so what sits on a moving surface keeps its level on it at every frame. Sizes change at once, and under `prefers-reduced-motion` nothing eases. Easing costs a restyle of every element that eases, on every frame: in headless Chrome on the test machine, 40 surfaces moving at once take about 18ms a frame, and a new dimmer on a page of 400 surfaces with text 200 to 400ms a frame. A transition class on an element with an attribute (`transition-colors`, `duration-*`, `ease-*`, `delay-*`) would replace that easing: remove it ([Precedence](#precedence) says which go and which stay). Text, lines and shadows derive from the resolved tone, and what sits on a surface takes them without a class: its text the ink, borders and dividers without a color class (`border`, `divide-y`) the hairline, placeholders the faint ink.

#### The dimmer

There's no light and dark theme. The page sits anywhere between its darkest ground and its lightest, like a light on a dimmer, and every other tone is relative to the ground, so it follows: a component built with intents works at any level. `--config-surface-dimmer` on `<html>` sets it, from 0 (`surface-ground-min`) to 100 (`surface-ground-max`):

```html
<html style="--config-surface-dimmer: 40">
```

Without it, a dark system starts at 0 and a light one at 100 (`prefers-color-scheme`), and a `dark` class or `data-theme="dark"` on `<html>` pins it to 0. A value on `<html>` wins over both, so an app can give its visitors the slider, adjusted to the light around them instead of a choice between two themes. Ink and native controls follow the ground: below 0.5637, where the page's ink turns light, it's a dark page. An app that also uses `dark:` utilities sets the `dark` class and `color-scheme` while the ground is below that, as the toolbar's dimmer does.

#### Paint

`--config-paint` on `<html>` turns the paint off for the whole page, a wireframe of it, with every attribute kept: at 0, each surface rests like a ghost on its parent's level (no fill, line or shadow), each color is the neutral and each corner is square. Text keeps its roles and inks, legible on the ground behind it, density keeps its scale, borders and dividers keep the hairline, and the page keeps its ground. At 1, the default, everything paints again.

```html
<html style="--config-paint: 0">
```

Settings (`@plugin` options, also `--config-<key>` on `:root`):

| Key | Meaning |
| --- | --- |
| `surface-ground-min`, `surface-ground-max` | The page tone with the dimmer at 0 and at 100, 0 black to 1 white: the darkest and the lightest the page gets. One range in the Design panel (Ground). |
| `surface-step` | One level of elevation. |
| `surface-chroma` | Chroma of neutral fills and inks, held inside sRGB at any tint hue: under 0.168 × L toward black and 0.46 × (1 − L) toward white. |
| `surface-hue` | Hue of the neutral tint. |
| `surface-highlight` | The highlight on the edge facing the light, per level of elevation, 0 (off) to 1. |
| `surface-light` | Where the light comes from, 0 to 359 degrees counterclockwise from the right: 90 (the default) above, 0 the right, 180 the left, 270 below. The lit edge faces it and every shadow falls away from it; the variable holds the unit (`--config-surface-light: 90deg`). With the next two, the Light pad in the Design panel: where the light is around the surface. |
| `surface-shadow` | How dark shadows are, the light's strength, cast and inside a recess: 0 (none) to 2, 1 by default. The handle on the light in the pad. |
| `surface-shadow-distance` | How far the light is: how far the farthest cast layer falls per level of height, 0 to 40px (`--config-surface-shadow-distance: 16px`). Every layer's blur grows with it, so a far light casts a long, soft shadow and a close one a short, crisp one. The light's distance from the surface in the pad. |
| `surface-motion` | How what the attributes paint eases when it changes: 0 fast (80ms), 1 moderate (160ms, the default), 2 slow (240ms, a little bounce). Springs as CSS `linear()` curves; the variable holds the duration and the curve (`--config-surface-motion: 160ms linear(…)`). |

Math borrowed from Ariakit Tailwind: OKLCH relative tones and a lift for raising near-black parents (below 0.13 L steps are hard to see). Ariakit reads the parent layer through even/odd contexts and style container queries; here `nestingChain()` uses exact-depth slots, which need neither: surfaces stay relative 11 deep, shapes 7 and density regions 4 (with the text a region inherits), and an element deeper still measures from the level before the last.

The ink is picked by WCAG contrast on the fill, not by a lightness threshold: the side that keeps more contrast, moved toward black or white near the switch, so body text keeps 4.5:1 on every tone. It's found on every frame for the fill painted then, from its exact luminance, and it's dark or light, never a gray between. A move never takes a fill across the switch: near the switch the tone moves less. A raised `hover:up` at dimmer 45 stops its fill at L 0.5627 instead of 0.578, where its white text keeps 4.60:1. Where a fill does cross the switch, which a position behind a prefix (a tab's `flat aria-selected:raised`) or a still surface on a moving one can do, the ink changes side on that frame, and black and white both keep 4.58:1 there. Over every move, every position behind a prefix and every still surface on a moving one, text keeps 4.583:1 or more on neutral surfaces, near each switch and over whole dimmers, muted 3.146:1 and faint 2.136:1. On colored and tinted ones (accent, yellow, red-tint and teal-tint, at dimmers 0, 45, 50 and 100 and next to each switch), it keeps 4.53:1, muted 3.12:1 and faint 2.10:1.

The limits left, each with the worst measured, at the default settings unless named:

- `data-text` inside a resting ghost, inside a surface whose fill crosses the switch, eases after that surface: under 4.5:1 for about 200ms, down to 1.00:1, muted and faint with it. Inside a surface that only moves, 3.69:1.
- Text, SVG content and native checkboxes with `data-color` off a surface, inside a surface whose fill crosses the switch, ease as a color and cross their fill for about a frame: 1.00:1 read every 5ms, 2.27:1 for text and 1.84:1 for a mark in real frames.
- A solid colored ghost while its fill fades in or out: its text 4.40:1 (orange at dimmer 50). Tint ghosts keep 4.58:1 or more.
- A new dimmer: the page's own text, on `<body>` and not on a surface, eases across the page's fill for 3 to 5 frames. From 100 to 0, body text falls to 1.65:1 and `data-text` to 1.01:1; text on a surface keeps its floor.
- A surface's own ring, and an outline or a checkbox in a resting ghost, on a parent that moves or changes position: 2.43:1 for the first 2 or 3 frames.
- A new color behind a prefix on a surface: text 4.22:1 and muted 2.96:1 mid-transition.
- Mid-transition frames can leave sRGB: a channel by up to 0.045 (a solid red ghost's text), and 0.091 at the corners of the settings.
- With `surface-step` 0.15, a ghost's `up-3/100` near white (dimmer 60 to 85) lands darker than the page with white text, and crosses its fill easing back: 1.00:1 read every 10ms, 1.22:1 in real frames.
- Near the switch, a press on flat or a ghost moves the tone 2% to 24% of its step, so it shows mostly in its shallow recess (dimmer 49.5 to 55).

### Color

`data-color` says what an element is made of:

- `accent`: the brand color.
- `red`, `orange`, `amber`, `yellow`, `lime`, `green`, `emerald`, `teal`, `cyan`, `blue`, `indigo`, `violet`, `purple`, `fuchsia`, `pink`, `rose`: hue colors, for meaning (danger, warnings, success, information) and for categories, tags and chart series that need a color of their own, instead of a palette.
- `neutral`: back to the neutral material, inside a color.

The hue colors are computed from the accent: its chroma, tone and step scale at fixed hues (red 25°, orange 50°, amber 70°, yellow 90°, lime 130°, green 150°, emerald 165°, teal 190°, cyan 215°, blue 255°, indigo 275°, violet 290°, purple 300°, fuchsia 320°, pink 350°, rose 15°), so every color has the same weight and moves with elevation the same way. They have no settings of their own. In the picker, values that are colors show as swatches.

Each color comes solid (the pigment, the default) or as a **tint**, a suffix after the value: `data-color="red-tint"`. A tint is the color as a dye: the neutral tone in its spot leaning toward the solid color there by `color-tint`, with that share of the color's chroma, and text in the color, kept at 4.5:1 on the tint at every dimmer (near the middle of the dimmer, close to black or white). It follows elevation like a neutral surface, and mixing after the neutral's white ceiling keeps it tinted on white cards. At 0 it's the neutral, at 1 the solid. Status badges, callouts and soft buttons are tints; a solid button inside a tint callout starts its own color in the light there.

A material has a tone on the page plane and a share of the light: each level up moves it that share of a step lighter, each level down darker, relative to what it sits on. Where the material changes, it starts from its own page-plane tone, moved by its share of how far the neutral tone there is from the ground (`--_surface-n`, the neutral tone in every spot, rides the nesting chain with the material number). The neutral is the page itself: the ground tone, a full step per level. The accent is `color-tone` on the page plane, so a flat accent on the page, or an accent `ground` (a brand section), is exactly the brand color, and it follows the light by `color-step-scale`. At 0.5, a badge on a raised card is half a step lighter than on the page, a raised primary button half a step lighter than a badge beside it, a `sunken` count inside the button half a step darker, and its moves change it the same way. A lower share keeps high elevations from washing the brand out to white. Its ink is the one, dark or white, that keeps more contrast on the fill, found on every frame for the fill painted then, and a press doesn't take the fill across the switch: with the default accent (tone 0.58), a primary button's text is dark, and with the default chroma and hue a raised accent surface takes dark text from a tone of 0.5565 up. Every fill and ink stays inside sRGB at any hue, so its contrast is what any screen shows: a tone takes `color-chroma` where sRGB holds it at its hue, and where it doesn't, 90% or more of the chroma sRGB holds at its lightness (80% or more with an accent hue from 107° to 109°, just before yellow). At the shared tone 0.58, sRGB holds 0.100 for teal, 0.119 for yellow, 0.160 for green and 0.191 for blue, where a solid takes 0.099, 0.118, 0.157 and 0.19, and more than 0.19 for red and the default accent: with `color-chroma` 0.19, a solid teal or yellow is less vivid than red.

On an element without `data-surface` (links, icons, labels), `data-color` only colors the ink, legibility first: the color lying on the fill below, moved as little as it takes to keep 4.5:1 there (muted 3:1, faint 2:1), darker on light fills and lighter on dark ones. It keeps its exact hue, with 90% or more of the chroma sRGB holds at that lightness, up to `color-chroma` (80% or more with an accent hue from 107° to 109°). Near the middle of the dimmer, where neither black nor white gets far past 4.5:1, text is close to black or white: red text in a raised card has chroma 0.190 at dimmer 100, 0.079 at 50, 0 at 45 and 0.190 at 0. With `data-text` on the element or inside it, the text takes that ink, softened by its own: a `caption-muted` inside `data-color="green"` is green. On a ghost, the color is its text at rest and its fill while it moves. `data-color="neutral"` on a surface returns to the neutral material, at the tone elevation gives it there: a knob on an accent track keeps its usual tone.

```html
<button data-surface="raised hover:up active:down" data-color="accent">Deploy</button>
<button role="switch" data-surface="sunken" data-color="aria-checked:accent">
  <span data-surface="raised-2" data-color="neutral"></span>
</button>
<input data-surface="sunken focus:up" data-color="aria-invalid:red-tint">
<a data-color="accent">View invoices</a>
<p data-color="green">✓ Ready</p>
<span data-surface="flat" data-color="red-tint">Failed</span>
<button data-surface="hover:up active:down" data-color="red-tint">Delete</button>
```

Native controls (checkboxes, radios, ranges) and outlines take the accent where they are, kept at 3:1 on the fill they're drawn on, with no class: a focus or selection ring is `outline-2`, on a surface too, where it's drawn on what the surface sits on, whatever its color (a primary button's ring in a raised red card keeps 3.13:1 or more). Marks keep 3:1 (WCAG 1.4.11), so they keep more of their color than text: a checkbox, radio, range or progress with `data-color="red"` has a red mark (a checkbox on the page at dimmer 50 has chroma 0.122, where red text on the page has 0.027), and so does SVG content with `data-color`. Anything else painted with a color that isn't a surface (a chart mark, an icon's fill) takes `data-color` on it, which sets its text color, and paints with `currentColor`: `<svg data-color="blue" fill="currentColor">` keeps 3:1, `<span data-color="blue" class="bg-current">` 4.5:1, like text.

| Key | Meaning |
| --- | --- |
| `color-accent-hue` | Hue of the brand color. Hue colors keep their own hues. |
| `color-chroma` | Chroma of the accent and the hue colors, where sRGB holds it at their hue; elsewhere 90% or more of what it holds (80% or more with an accent hue from 107° to 109°). |
| `color-tone` | Lightness of the accent and the hue colors on the page plane. From 0.5565 up, a raised accent surface's text is dark. |
| `color-step-scale` | Step scale: how much a level changes the tone of colored materials, as a multiple of `surface-step`, 0 to 2. 1 as much as a neutral surface, 0 their page-plane tone everywhere. |
| `color-tint` | Tint strength: the share of the color a tint takes, 0 (the neutral) to 1 (the solid). |

### Corners

Only `data-corner` gives an element a radius: `data-surface` never does, so an element without `data-corner` keeps whatever its `rounded-*` classes say. Every element with `data-corner` is a shape. A `concentric` one follows the curve of the shape it sits in: that shape's radius minus the padding between them. Any other value is a radius of its own, and the shapes inside follow it: the tree starts over there.

`data-corner` takes these values. The toolbar shows `concentric` as a switch and, while it's off, the others as a slider that starts at Not set (no attribute); turning the switch off picks `1`, the base radius:

- `concentric`: follows the curve of the shape it sits in.
- `0`: square.
- `0.25`, `0.5`, `0.75`, `1`, `1.25`, `1.5`, `2`: that many times the base radius.
- `pill`: fully round ends; concentric shapes inside stay pills.

A breakpoint or a state switches the radius with a prefix: `data-corner="0 md:1"` is flush on phones and rounded from `md` on. With only prefixed values (`data-corner="md:1"`), the shape is `concentric` until one applies. `data-corner` owns `border-radius`, all four corners: on its element it wins over every `rounded-*` class, whatever its variant, so a preview shows before the agent removes them.

```html
<div data-surface="raised" data-corner="1" class="p-1">        <!-- 12px, its own -->
  <button data-surface="flat" data-corner="concentric">Item</button> <!-- 12 − 4 = 8px -->
</div>
```

A concentric radius is `max(R − d, R × corner-min)`, where `R` is the parent's radius and `d` its padding (the largest side). Near the edge that's the parent's curve, so the gap between the two edges stays even around the corner; far from it, Minimum × the parent's radius. It takes the larger of the two, so it never jumps. A shape with no shape around it sits on the page, a shape of the base radius with no padding, so a concentric one there takes the base radius.

The padding comes from Tailwind classes. CSS can't read another element's padding, so the plugin hooks Tailwind's padding utilities (`p-*`, `px-*`, `py-*`, `ps-*`, `pe-*`, `pbs-*`, `pbe-*`, `pt-*`, `pr-*`, `pb-*`, `pl-*`): `p-1` keeps its padding and also publishes it to the shapes inside, variants and arbitrary values included, so `p-1 md:p-3` changes the child's radius at `md`. The classes are Tailwind's, so surfacent still adds none. Padding set any other way (inline styles, custom CSS) is invisible, and so is a percentage (`p-[5%]`, `px-[3%]`): it's a share of the width of the shape's containing block (what the shape sits in), which the shapes inside can't read, so use a length (`p-12`, `p-[48px]`) where the curve should follow it. Elements without `data-corner` don't take part: a wrapper that adds padding between two shapes hides that space, and a rounded element without `data-corner` is invisible to the shapes inside; give them `data-corner` (a wrapper has no paint, so its radius never shows). A child flush with a shape's edge that paints its own background, like a sticky header or an image, follows the shape's curve with `data-corner="concentric"`. Borders aren't counted yet.

The toolbar checks what the CSS can't see. When a concentric element sits in a rounded element that isn't a shape, behind a padded wrapper, or in a shape whose padding isn't in classes or is a percentage, the picker flags it with a red (!) beside the Corners label (its tooltip says what to check) and the prompt tells the agent what to change.

Ariakit Tailwind's `ak-frame` computes the same radius, with radius and padding declared together (`ak-frame-xl/4`), and blends to a declared radius far from the edge. Here a shape says only whether it follows the curve or has a radius of its own; a concentric one derives the rest from the base radius, the padding classes and the minimum.

| Key | Meaning |
| --- | --- |
| `corner-radius` | Base radius: the radius of top-level shapes, and the unit of `data-corner` (`1` is this). |
| `corner-min` | The least a concentric shape keeps of its parent's radius when it sits too far from the edge to follow its curve. 1 keeps the parent's radius, 0 lets it go square. |

### Density

`data-density` says how much room a region takes, relative to its context: its padding, gaps, control sizes and text. It's a context, not a size: set it on a toolbar, a sidebar, a card or a form, and everything inside follows. A button doesn't choose its size: the same button is smaller in a tight toolbar and larger in a loose hero.

- `tighter`, `tight`: one or two steps denser than the context. Toolbars, sidebars, menus, dense tables.
- `same` (the default, without the attribute): as dense as the context.
- `loose`, `looser`: one or two steps roomier. Forms, settings, heroes, empty states.

Components don't take a size prop: each has one size, and density scales it. A group of small buttons sits in a `tight` region, and a single control that should recede or stand out takes `data-density="tight"` or `"loose"` itself. With the default step (0.25) a 36px button is 28.8px tight and 45px loose. A breakpoint switches it with a prefix, relative to the context like the value at rest: `data-density="tight lg:same"`. With only prefixed values (`data-density="lg:tight"`), a region is as dense as its context until one applies.

#### Heights

Nothing chooses a height, so every component lands on the same scale. Three kinds of thing:

- **Controls** (buttons, fields, selects, segmented controls, tabs, menu items, list and nav rows, icon buttons) have one height, `h-(--density-control)` (`size-(--density-control)` when square): `density-control` steps of the spacing scale, 36px by default. Their padding inside is a third of it, `px-(--density-inset)` (12px). There are no small and large sizes: a smaller or larger control is `data-density` on it or its region.
- **Fills**: a part that divides a control's surface (a segmented control's items, a button inside a field) takes `h-full`, so the control's padding sets its size. `h-(--density-control) p-1` leaves 28px items, as concentric corners subtract the same padding from the radius.
- **Marks**: what a control draws inside its box without filling it (a slider's track and thumb, a checkbox, a radio, a switch, an icon) follows the text, like an icon: `size-4` beside body text. The box still has `h-(--density-control)`, so a slider lines up with a field beside it and keeps a full-height target, while its track stays thin.

Cards, panels, badges and chips in text have no height: their content and padding make it. The picker notes a control whose height isn't the control height.

#### Spacing

Gaps and paddings stay Tailwind classes: they're layout, not an intent. Density keeps them consistent, since every spacing class scales with it. What keeps them from drifting is choosing by relation, from a few steps of the scale:

| Between | Class |
| --- | --- |
| The parts of one thing (an icon and its text, a label and its field) | `gap-1.5`, `gap-2` |
| The items of a set (buttons, fields, cards in a row) | `gap-3` (`gap-x-6` side by side) |
| The groups of a section | `gap-6` |
| The sections of a page | `gap-12` |

A container's padding is larger than the gap inside it, so its children read as closer to each other than to its edge. Inside a control the padding is `px-(--density-inset)`.

Steps are relative: `tight` inside a `tight` sidebar is tighter. Each step multiplies the context's density by `1 + density-step` or divides it, between 0.5 and 2. The page itself has `density-base`.

```html
<aside data-density="tight">   <!-- its paddings, gaps, h-(--density-control) buttons and text all shrink one step -->
  …
</aside>
```

It owns no property and replaces no classes. Tailwind v4 resolves each spacing utility where it's used, as `calc(var(--spacing) * n)`, and each text size as `var(--text-*)`, so a region only redefines `--spacing` and the `--text-*` sizes, from Tailwind's own values read on `:root` (`--tw-spacing` and `--tw-text-*` with `prefix(tw)`, once the `@plugin` block says `prefix: tw`). Padding, margins, gaps, heights, widths, insets and icons on the spacing scale follow, and so does text, by the square root of the density: a tight region's spacing is ×0.8, its text ×0.89, so text shrinks less than the room around it. The text a region inherits is the role around it at the region's density, and a class on the region still wins: plain text in a `tight` region is `data-text="body"` there, 13px in whole pixels (14 × √0.8 = 12.52, rounded like a role), 11px in `tighter`, 16px in `loose` and 18px in `looser`. Text a class sized around the region keeps its distance from that role, rescaled by the square root of the change: `text-3xl` (30px, 16px over the body) around a `tight` region is 13 + 16 × √0.8 = 27.31px, where a `text-3xl` class inside it is 26.83px. `same` changes nothing. Line height follows as a ratio; letter spacing stays as inherited. Four regions deep, the text stops changing too, like the spacing. The padding the corners read follows too, so concentric radii stay right. Arbitrary values (`p-[13px]`, `text-[11px]`) and widths from other scales (`max-w-sm`) stay as written; the toolbar lists the fixed sizes inside a region it edits. Widths on the spacing scale (`w-60`) scale with it.

| Key | Meaning |
| --- | --- |
| `density-base` | Base density: the density the whole app starts from. 1 is Tailwind's scale as written, above 1 roomier (1.1 makes everything 10% bigger), below 1 denser: space and controls, and text by the square root. Regions step from it. |
| `density-step` | Density step: how much one `tight` or `loose` changes a region. |
| `density-control` | Control height, in steps of the spacing scale: 9 is `h-9`, 36px at density 1. Where it's used it's `--density-control` (`h-(--density-control)`, `size-(--density-control)`), and its padding inside `--density-inset`, a third of it (`px-(--density-inset)`). |

### Text

`data-text` says what a piece of text is, not how big it is. Each role is a whole style, so a size never gets paired with a line height by hand:

| Role | What it is | Default |
| --- | --- | --- |
| `display` | The page title, or a hero line. | 36/40, 600, tight |
| `figure` | A number that is the point: a total, a stat, a price. | 24/32, 600, tight |
| `title` | The title of a section or a dialog. | 20/28, 600, tight |
| `heading` | The title of a card, a group or a list item. | 15/22.5, 600, tight |
| `body` | The app's text, which `<body>` has: controls, fields, menus, table cells. | 14/20 |
| `prose` | Paragraphs: descriptions, help text longer than a line. | 14/24 |
| `caption` | Secondary text: hints, metadata, timestamps, badges. | 12/16 |

Sizes come from one scale: `text-size` (the body size) times `text-hierarchy` once per step, rounded to whole pixels. With 14px and 1.2 the roles land on the sizes above. Line height is a ratio of the size and titles track tight (−0.025em), so both follow when the scale or density changes. Roles follow density by its square root: interface text in a tight toolbar is smaller, and the caption next to it shrinks in proportion.

How much the text stands out is part of it too: no suffix is full ink, `-muted` is secondary text and `-faint` tertiary, after a role (`data-text="caption-muted"`) or alone, keeping the role around it (`data-text="muted"`). Both are shares of the ink where the text is, its surface's or the color around it (70% and 48%), so on a colored badge they soften its color, and muted inside muted is the same muted. They stay legible: where the share would fall under 3:1 against the fill the text is on (2:1 for faint), as on an accent button or a mid-tone page, the ink takes more of the full ink. The browser blends text with its fill channel by channel in sRGB's encoding, so a lighter ink's share is found from both colors' channels, and no far hue or vivid fill takes it under its floor, at any setting in its range (at `color-chroma` 0.37 and `color-tone` 0.45, muted colored text on a fill of another hue keeps 3.17:1, faint 2.12:1). One ink at most: `caption-muted-faint` is a lint error. The aspect declares them as one suffix group, and the picker shows them under the roles as Ink: Muted and Faint chips, one on at most. A state switches the role and the ink with a prefix, and a role without an ink is full ink: a tab is `data-text="caption-muted aria-selected:caption"`, a nav link `data-text="muted aria-[current=page]:body"`. An ink alone behind a prefix is the role around it with that ink: `data-text="caption hover:muted"` is the role around it, muted, on hover. A new ink eases over `surface-motion`, through its share, and is worked out on every frame from the surface it's on, so it follows a surface whose fill crosses the switch, but not through a resting ghost between them (a limit in [The dimmer](#the-dimmer)); sizes change at once.

A role is inherited: set it on a container and everything inside has it until another `data-text`. `<body>` has `body`, so interface text needs nothing; a typical app sets `heading` on section titles, `prose` on their descriptions, `figure` on stats and `display` on the page title. The role owns font size, line height, letter spacing, the text color and the weight of titles: classes for those do nothing on its element, and a color comes from `data-color` on it or around it. Only titles own their weight, and only where they apply: no other role declares one, so a `font-*` class, an inline style, the bold of `<b>` and the weight around apply as without the attribute. `<b data-text="caption hover:heading">` is bold at rest and 600 on hover, `heading hover:body` with `font-medium` is 500 on hover (400 without the class), and an ink alone inside a title has the title's weight (where the browser runs container style queries; elsewhere it looks the same unless it has a weight of its own). `font-mono`, `font-medium` on body or caption, `uppercase`, `tabular-nums` and truncation stay as classes. The toolbar lists the text sizes set by hand inside an element it edits, which win over its role there.

Tailwind's own text scale (`text-xs` … `text-9xl`) stays available, so an interface can move to roles gradually. Once nothing uses it, [`strict`](#strict) turns it off, with the palette, the radii and the shadows.

| Key | Meaning |
| --- | --- |
| `text-size` | Text size: body and prose text; every other role is steps of the hierarchy from it. |
| `text-hierarchy` | Text hierarchy: how far titles and captions move away from body text, as how much bigger each step is. |

## States, breakpoints and interaction

Every attribute takes its situations as prefixes, Tailwind's own variants, so every library's state attributes work, a new state needs nothing new, and nothing is conditional in JSX:

```tsx
<button role="switch" data-surface="sunken" data-color="aria-checked:accent">
<a data-surface="hover:up active:down aria-[current=page]:raised" data-text="muted aria-[current=page]:body">
<div data-surface="raised group-hover:up" data-corner="1">
<nav data-density="tight md:same">
<section data-surface="raised" data-corner="0 md:1">
```

- **Any variant, stacked as in a class:** `md:`, `hover:`, `aria-selected:`, `aria-[current=page]:`, `data-[state=open]:`, `data-checked:`, `group-hover:`, `group-hover/card:`, `peer-checked:`, `has-checked:`, `not-first:`, `max-md:`, `@md:`, `dark:`, `md:aria-selected:`, and your project's `@custom-variant`s and plugin variants. Not your Tailwind `prefix()`: with `prefix(tw)` the attribute still says `hover:up`. Not a variant that styles something else (`*:`, `before:`): the attribute speaks for its own element. Not one that needs a visited link (`visited:`) either: browsers take only a link's colors from `:visited`, so to the attributes no link is visited.
- **Each situation is whole.** What it doesn't say goes back to the default, not to the value at rest: in `data-surface="raised-2 aria-selected:raised"` the selected element is one step up, in `data-text="caption-muted hover:caption"` the hover is full ink, and in `data-text="heading hover:body"` the hover gives up the title's weight. On `data-surface`, the position and the move are separate parts, and a prefix replaces only the one it writes.
- **Two at once:** the one Tailwind applies last wins, in Tailwind's class order (the order of the CSS it writes), whatever the specificity a class with the same variants would have. `flat aria-selected:raised md:sunken` is sunken when it's selected at `md`, because `md:` comes after `aria-*:`, where classes would let the `aria-selected:` one win; stack the prefixes to say it outright, `md:aria-selected:raised`.
- **Order and spaces don't matter:** the order of the tokens, the order of a situation's prefixes (`md:aria-selected:` is `aria-selected:md:`), and line breaks or extra spaces in the attribute. Any other space, like a no-break space, is a lint error.
- **Nothing at rest:** with only prefixed tokens, the element keeps what its context gives until a prefix applies: a surface is a ghost, a color the one around it, a corner `concentric`, a density `same`, a text the role and ink around it.
- **Written whole:** values at rest always have CSS, so `data-surface={surface}` with `surface="raised"` from a prop works. A prefixed token gets its CSS where it's written whole in the code, the way Tailwind finds classes, so `<Tab surface="aria-selected:raised">` works too, while one put together (`` `${bp}:raised` ``) gets none. A value a condition picks (`data-surface={on ? "raised" : "flat"}`) gets its CSS, but it's a lint error: write the state's prefix.

Interaction isn't a state: it's a move, `hover:up` or `active:down`, which keeps the element's position ([Moves](#moves)).

## Precedence

Each attribute owns a few properties, declared `!important` in `@layer base`:

| Attribute | Owns |
| --- | --- |
| `data-surface` | `background-color`, `color`, `border-color`, `box-shadow` |
| `data-color` | On a surface, the same, through the surface's paint. Off a surface, `color` (unless `data-text` paints the color's ink) and `accent-color` |
| `data-corner` | `border-radius`, all four corners |
| `data-text` | `font-size`, `line-height`, `letter-spacing`, `color`, and `font-weight` on `display`, `figure`, `title` and `heading` |
| `data-density` | Nothing: it changes the scale (`--spacing`, Tailwind's `--text-*`) that `p-*`, `gap-*`, `text-*` and `--density-control` read |

On its element, an owned property wins over any class, whatever its variant (`hover:bg-gray-100`, `dark:bg-black`, `md:rounded-xl`), even with `!important` (`bg-red-500!`, or Tailwind's `important` option), and over third-party CSS outside a layer; only an inline `style` with `!important` beats it. So a preview, a half-done migration or a component library's stylesheet never fights an attribute. A brand color goes too, `bg-indigo-600 text-white` on a surface or `text-indigo-600` on a role: one the element keeps is `data-color` on it. A surface owns `box-shadow` whole, so a ring there (`ring-2`, `focus-visible:ring-2`, `inset-ring-*`, `ring-offset-*`) or an inset shadow doesn't show: a focus or selection ring on a surface is an outline, `outline-2`. Everything else stays with the classes: layout, spacing, `opacity-*`, `font-mono`, `font-medium`, `uppercase`, `tabular-nums`, a border's width (`border-2` keeps the surface's line), a background image (`bg-[url(…)]`) and outlines.

An element eases only what its own attributes paint, in one transition over `surface-motion`: `data-surface` its fill, ink, line and shadow, `data-color` (where a value applies) its ink and a control's mark, `data-text` its ink, `data-corner` its radius, and `data-density` nothing. A class's change to anything else doesn't ease, as without the attribute. What an element keeps from around it follows that color frame to frame at rest, without easing after it: a ghost's text, and the ink of `data-color="aria-checked:accent"` until it's checked. When its value stops applying (unchecked, or a ghost leaving its move), its text eases back to the color around it over `surface-motion`, and text with `data-text` inside eases with it; only a native control's mark (`accent-color`) comes back at once.

A transition class on the element replaces that easing, and the toolbar's instructions list the ones to remove with the classes the attribute owns: `transition` and `transition-all`; `transition-colors` with `data-surface`, `data-color` or `data-text`, and `transition-shadow` with `data-surface` (otherwise they stay with the classes that paint what they ease); a `transition-[…]` that lists only what the attributes ease; and `duration-*`, `ease-*` and `delay-*`, unless a transition that eases something stays. `transition-transform` and `transition-opacity` stay for what the element animates, with a line that says what that costs: "`transition-transform` stays, but while it's there, the changes data-surface makes don't ease." They go only when the change removes every class that changes what they ease (`active:scale-95`, which `active:down` replaces).

The attribute wins only on its own element: what a surface gives the elements inside it (its ink, its line on `border`) is a default their classes change. Without the plugin, the classes still on an element apply again, with no error, so a migration can stop halfway.

## Lint

In the same read of the code that generates the prefixed CSS, the Vite plugin checks every `data-*` attribute against the values each aspect takes:

| What it catches | Example |
| --- | --- |
| A value that doesn't exist, or a space HTML doesn't take as one (a no-break space) | `data-surface="rasied"` |
| A suffix where it doesn't fit | `data-surface="flat-2"`, `data-color="neutral-tint"` |
| Suffixes that exclude one another | `data-text="caption-muted-faint"` |
| Two values in one situation, its prefixes in any order (on `data-surface`, two positions or two moves) | `data-surface="flat raised"`, `data-corner="0 md:1 md:2"` |
| A move without a prefix | `data-surface="raised up"` |
| A share on anything but a move, or one that isn't 0 to 100 | `data-surface="raised/50"` |
| A prefix that repeats the value at rest (a warning: it changes nothing) | `data-surface="raised hover:raised"` |
| A prefix that isn't a variant of your Tailwind, in any CSS file that loads the plugin | `data-surface="hovr:raised"` |
| A variant that styles something else | `data-surface="before:raised"` |
| A variant that needs a visited link, from which browsers take only a link's colors; a negation that tests `:visited`, however it's written (`not-visited:`, `[&:not(:visited,:hover)]:`), is a warning that names it | `data-color="visited:accent"` |
| A value a condition picks: in JSX, a template, a class joiner like `clsx` or a server template | `data-surface={on ? "raised" : "flat"}` |
| Tokens put together in code (a warning: they get no CSS) | `` data-surface={`${bp}:raised`} `` |

It reads every live attribute: in a tag, as a props object's key, in any format (HTML, JSX, Vue, Svelte, Astro, MDX, server templates), its name in any case. In a tag includes after a server template's tag (`<div <?php post_class(); ?> data-surface="raised">`), on a TSX element with a type argument (`<Select<Option> …>`), after a comment between a JSX tag's attributes, and after braces whose string holds a brace (`title={"}"}`). Not one prose names, a CSS selector, a comment or a Markdown code block, whose tokens still get CSS, as Tailwind reads classes there. A comment hides only in its own language: JavaScript's `//` and `/* */` in JavaScript code, CSS's in a `<style>`, an HTML comment anywhere; in markup text, `<p>Use /* for globs</p>` hides nothing. In a JavaScript string or template literal (a Lit template too), a value is read with the string's escapes, as the runtime reads it, and the build reads them too, so a token there gets its CSS (`'<div data-surface="flat\fmd:sunken">'` gives `md:sunken` its CSS). A value passed through (`{surface}`, `${surface}`, `{{ surface }}`, `<?= $surface ?>`) is never reported; the words written beside it are, and so are the literal fallback of `??` and `||` and a class joiner's arguments.

- **In development** the terminal shows each problem with its file, line and column as you save (each token where it's written), and errors show on Vite's overlay, unless it's off (`overlay: false`).
- **`vite build`** only warns.
- **In CI**, `npx surfacent lint` makes the same check and exits with 1 while there's an error (setup step 5).
- **In the browser**, while the toolbar is open, it marks every element whose value the lint would refuse, whose prefixed token has no CSS on the page, or whose token the build compiles with a lint warning (a negated `:visited`, from the dev server): a red outline with a (!) at its corner, and the reasons when you hover it. For a token the build refused, the reason is the lint's own message, from the dev server; only one the build never saw, put together in code or passed in from somewhere it can't follow, is to write out in the attribute.

## Strict

Once nothing uses them, `strict: 1` in the `@plugin` block (or Strict in the toolbar's settings) turns off Tailwind's scales that the attributes replace: `--color-*`, `--radius-*`, `--text-*`, `--shadow-*` and `--inset-shadow-*`. Classes like `bg-red-500`, `rounded-lg`, `text-sm` and `shadow-md` stop existing, so they can't come back. Every named color goes with the palette, the ones no attribute replaces too: `bg-white`, `text-white`, a scrim's `bg-black/40`, a gradient's `from-*`, `via-*` and `to-*`, ring, outline, fill and stroke colors. Arbitrary values still work (`bg-[#0b1220]`, `rounded-[7px]`, `text-[13px]`), and so do `bg-transparent`, `bg-current`, `rounded-none`, `rounded-full` and `shadow-none`; the drop and text shadows (`drop-shadow-*`, `text-shadow-*`) stay, without their colors.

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

## Without Vite

The toolbar works in any React 19 app. In Next.js, for example, it's a client component: render it when `process.env.NODE_ENV === "development"`.

Without the Vite plugin, three things change:
- **Prefixes:** only the values at rest get CSS, from the Tailwind plugin; tokens with a prefix (`hover:up`, `md:sunken`) get none. `surfacent lint` still checks every attribute.
- **The MCP server:** pass its URL, as in `<Surfacent endpoint="http://127.0.0.1:4848" />`.
- **Save:** the design panels still preview live, but saving needs the plugin. Copy the values into your `@plugin` block yourself.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md): running the demo and playground, the repository's layout, adding an aspect, and releases.

## License

MIT, except the toolbar (`packages/tool`, published as the package's `dist/index.js`), which is licensed under the PolyForm Shield License 1.0.0. See [LICENSE](LICENSE) and [packages/tool/LICENSE](packages/tool/LICENSE).

# Surfacent

**Say what an element is, not what it looks like.** Mark it as raised, sunken, a title or part of a tight toolbar, and surfacent works out its color, shadow, corners, spacing and type from where it sits.

### [See it working → surfacent.vercel.app](https://surfacent.vercel.app)

- Press <kbd>T</kbd> to open the toolbar, then <kbd>P</kbd> to pick any element and change what it is.
- Drag the slider at the toolbar's foot, from the darkest page to the lightest.
- Press <kbd>A</kbd> to see [the same page without its paint](https://surfacent.vercel.app/?mode=wireframe).

## What it is

```html
<!-- What it looks like -->
<button class="rounded-lg border border-gray-200 bg-white shadow-sm
               hover:bg-gray-50 active:bg-gray-100 dark:border-gray-700
               dark:bg-gray-800 dark:hover:bg-gray-700">Save</button>

<!-- What it is -->
<button data-surface="raised hover:up active:down" data-corner="concentric">Save</button>
```

It's three things that work together:

- **Six attributes** for Tailwind CSS v4, below.
- **A toolbar** on your own page, in development: click an element, choose what it is, see it at once.
- **A link to your coding agent**, which writes what you chose into your code.

| Attribute | Says | For example |
| --- | --- | --- |
| `data-surface` | How it sits on what's below it, and how it moves | `raised`, `sunken`, `flat`, `hover:up` |
| `data-color` | What color it is | `accent`, `red`, `green-tint` |
| `data-material` | What it's made of | `glass`, `liquid`, `solid`, or one you name |
| `data-corner` | How round it is | `concentric`, `1`, `pill` |
| `data-density` | How much room a region takes | `tight`, `loose` |
| `data-text` | What a piece of text is | `title`, `prose`, `caption-muted` |

## Why it exists

A design system is a family. What makes its parts belong together is how they relate: when two similar components have different paddings, few people can name the mistake, but everyone feels it.

Those relations are easy to draw and hard to keep. A class like `bg-white`, `rounded-lg` or `h-8` fixes a value, and a value doesn't know where it is. So a card in a dialog is the same gray as a card on the page, a button's corner ignores the card around it, every component invents its own hover, and dark mode is a second set of classes.

surfacent writes the relations down as laws, like physics. Light comes from one direction. Attention brings an element closer, and a press pushes it in. A curve follows the curve around it. Text keeps its contrast on any surface. **The law is fixed; the value follows from where the element is.** Change a setting, and the whole app follows.

This matters more now that agents write so much of the interface. A token called `background` tells them what a color is for, not why it was chosen. Here they get a short list of words and the reason behind each, so they can decide the way you would. A wrong word is reported with its file and line.

## Start

You need [Tailwind CSS v4](https://tailwindcss.com), and this works best with Vite and React 19 ([other setups](https://github.com/tecoad/surfacent/blob/main/packages/core/src/aspects/AGENTS.md#without-vite)).

### 1. Ask your agent to set it up

Paste this into Claude Code, Cursor or any coding agent, in your project:

```text
Set up surfacent in this project: follow "Set it up by hand" in
https://raw.githubusercontent.com/tecoad/surfacent/main/README.md
Then run the app and check that it still looks right. Don't convert
any component yet. Tell me what changed, and how to open the toolbar.
```

<details>
<summary><b>Set it up by hand</b></summary>

<br>

Install it:

```bash
npm install -D surfacent
```

Add the plugin to the CSS file that imports Tailwind:

```css
@import "tailwindcss";
@plugin "surfacent/tailwind";
```

Add the Vite plugin, with the path of that CSS file:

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

Render the toolbar next to your app, in development only:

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

Start the dev server. It adds surfacent's MCP server to the project's `.mcp.json`, which Claude Code reads. In another agent, add the command `npx -y surfacent mcp` to its MCP servers.

The page takes surfacent's background, text color, text size and border color at once. Everything else changes only where you set an attribute.

</details>

### 2. Pick an element

Open your app and press the round button at the bottom right (⌘⇧F, or Ctrl+Shift+F). Click an element, and point at a value to see it on the page before you choose it. It's a preview: your code hasn't changed.

### 3. Let your agent write it

Start a new session of your agent, so it finds surfacent (Claude Code asks once to allow it), and tell it:

```text
Listen for surfacent notes.
```

Each choice you make now goes to it with the file and line of the element. It edits your code, and the marker leaves the page. Without a connected agent, press <kbd>C</kbd> to copy your choices as a prompt.

### 4. Convert the rest

One page at a time: while the agent listens, press <kbd>S</kbd> in the toolbar, and it suggests what each element is, for you to accept or reject on the page.

Or the whole app, with the [migration guide](https://github.com/tecoad/surfacent/blob/main/MIGRATION.md), which is written for agents:

```text
Convert this app to surfacent, following this guide in order:
https://raw.githubusercontent.com/tecoad/surfacent/main/MIGRATION.md
Start with the shared components, then stop so I can check them.
```

You can stop halfway: what isn't converted keeps its classes. `npx surfacent lint` checks every attribute, in CI too.

## How it works

1. **Everything is relative.** An element reads the nearest one around it with the same attribute and steps from there. On a dark page with a lightness of 0.17, a raised card is 0.20, and a raised menu in that card 0.23.
2. **Two plugins write the CSS.** The Tailwind plugin has every value (`raised`). The Vite plugin reads your code and adds the ones behind a prefix (`hover:up`, `md:sunken`, `aria-selected:raised`: any Tailwind variant works), and checks every attribute.
3. **The attribute wins.** What it paints, no class overrides, so converting an element is adding the attribute, then deleting the classes it replaced.
4. **A few settings drive it all**: your brand color, the base radius, the light, the text size. You tune them live in the toolbar, and Save writes them into your CSS.
5. **The toolbar talks to your agent** through a small server on your machine, over MCP.

## Read more

The [reference](https://github.com/tecoad/surfacent/blob/main/packages/core/src/aspects/AGENTS.md) has every value, rule and number. It's long, and not meant to be read from top to bottom: go to the part you need.

| You want to | Read |
| --- | --- |
| Copy a button, a field, tabs, a switch | [Examples](https://github.com/tecoad/surfacent/blob/main/packages/core/src/aspects/AGENTS.md#examples) |
| Know what a value does, or which one to use | [Attributes](https://github.com/tecoad/surfacent/blob/main/packages/core/src/aspects/AGENTS.md#attributes) |
| Use glass, or make a material of your own | [Material](https://github.com/tecoad/surfacent/blob/main/packages/core/src/aspects/AGENTS.md#material) |
| Write states, hovers and breakpoints | [Syntax](https://github.com/tecoad/surfacent/blob/main/packages/core/src/aspects/AGENTS.md#syntax) |
| Know which classes an attribute replaces | [Precedence](https://github.com/tecoad/surfacent/blob/main/packages/core/src/aspects/AGENTS.md#precedence) |
| Change how the whole app looks | [Configuration](https://github.com/tecoad/surfacent/blob/main/packages/core/src/aspects/AGENTS.md#configuration) |
| Learn everything the toolbar does | [The toolbar](https://github.com/tecoad/surfacent/blob/main/packages/core/src/aspects/AGENTS.md#the-toolbar) |
| Check browsers, options, CI, or use it without Vite | [Setup](https://github.com/tecoad/surfacent/blob/main/packages/core/src/aspects/AGENTS.md#setup) |
| See the agent's tools and commands | [Agents (MCP)](https://github.com/tecoad/surfacent/blob/main/packages/core/src/aspects/AGENTS.md#agents-mcp) |
| Work on surfacent itself | [CONTRIBUTING.md](https://github.com/tecoad/surfacent/blob/main/CONTRIBUTING.md) |

Your agent doesn't need any of it pasted in: once connected, it asks surfacent for its own guide.

## License

MIT, except the toolbar, which is under the PolyForm Shield License 1.0.0: you can't use it to build a product that competes with it. See [LICENSE](https://github.com/tecoad/surfacent/blob/main/packages/surfacent/LICENSE).

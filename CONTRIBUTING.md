# Contributing

## Run

```bash
npm install
npm run dev             # the demo on http://localhost:5287/, the materials on /material/, the UI playground on /toolbar/
npm run mcp             # surfacent's server on :4848 for the toolbar, without an agent
npm run css             # print the CSS the Tailwind plugin adds: the settings on `:root`, each aspect's own and every word at rest, then the easing
npm run typecheck       # strict tsc for every package and the demo
npm run check:snippets  # every playground code example compiles
npm run lint            # oxlint: correctness rules as errors, unused code included
npm run knip            # knip: unused files, exports and dependencies across the workspaces
npm run test            # node --test for core and the MCP server, vitest (jsdom) for the toolbar, then test:browser
npm run test:browser    # what the attributes do, measured in headless Chrome, through the real Tailwind and Vite plugins
npm run package         # build the published package into packages/surfacent/dist
npm run check:package   # pack it, install it in an empty project and use each entry
```

You can run the scripts with `bun run <script>` or `npm run <script>`. Note that `bun test` is bun's own test runner, not this suite. `npm run test:browser` (`packages/core/test/browser/`) runs vitest in the Chrome installed on the machine, so it needs Chrome; each test measures computed styles in a page built from `fixtures/*.css`, and the Vite plugin adds the CSS of the prefixed tokens it finds in that folder (its config passes `surfacent({ overlay: false })`, since vitest turns `server.hmr` off). `toolbar.test.ts` there drives the toolbar's own preview and page check against the real `/__surfacent/css`, and `bend.test.ts` reads the pixels of the sheets `packages/material` draws, for which Chrome needs WebGL2: with no GPU it draws them in software, slower. One node test needs Chrome too: `packages/core/test/environment.test.ts` builds and serves real Vite projects and opens them with Playwright. `vite.test.ts` runs the Vite plugin's lint, overlay, aliases and endpoint in dev and build, and `packages/mcp/test/lint.test.ts` checks `surfacent lint`'s exit codes. `packages/core/test/size.test.ts` keeps the plugin's CSS without prefixes within a budget (minified and gzip). That CSS grew past what it weighed before the attributes (4,702 B gzip), which was accepted: the test says what it weighs now, so mind the budget when an aspect's CSS grows. `npm run lint` is oxlint on this repo's code; surfacent's own lint, which checks an app's attributes, runs from source with `node packages/mcp/src/cli.ts lint <folder>` (`apps/demo`, for instance).

While developing, connect Claude Code to this repo's server source, not the published package:

```bash
claude mcp add surfacent -s user -- node <this repo>/packages/mcp/src/cli.ts mcp
```

The toolbar's Settings → Agent shows that command with this machine's path.

## Layout

| Path | What |
| --- | --- |
| `packages/core` (`surfacent-core`) | The aspect registry, the attribute's syntax, the Tailwind v4 plugin (`src/tailwind.ts`), the build engine and the prompt helpers. TypeScript that runs as-is: Node strips the types when Tailwind loads the plugin, and Vite compiles it for the browser. |
| `packages/core/src/aspects/` | One file per aspect (surface, color, material, corner, density, text): values, suffixes, moves, settings, CSS and agent rules. `AGENTS.md` there lists every name an app can use. |
| `packages/core/src/syntax.ts` | How an attribute is read: its tokens, prefixes, suffixes, moves and shares, and the lint's checks that need no Tailwind. It runs in the browser too: the toolbar edits and checks attributes with it. |
| `packages/core/src/engine/` (`surfacent-core/engine`) | Node only, never in the toolbar: compiles prefixes with the project's own Tailwind (`variants.ts`, through the bundler's resolvers when it gives them), finds tokens and attributes in the code where Tailwind would (`scan.ts`), writes the prefixed CSS in Tailwind's order (`generate.ts`) and lints against every CSS file that loads the plugin (`lint.ts`). |
| `packages/core/src/chain.ts` | `nestingChain()`, which lets an element read the value of its nearest ancestor in the same aspect. |
| `packages/core/src/names.ts` | The values an app names itself, for an aspect that takes them (`named`): `material-fog-blur` in the `@plugin` block makes the material `fog`. `aspectsFor(options)` is the registry as an app has it, with those: whatever works for an app (the plugin, the build, the lint, the migration) reads that one, and the toolbar `pageAspects()`, from the names the plugin lists on `:root`. |
| `packages/core/src/edge.ts` (`surfacent-core/edge`) | What a surface draws along its edge, as CSS that both the surface and what draws a bent sheet use. |
| `packages/core/src/gamut.ts` | What a hue's chroma stays under to keep a color inside sRGB, as CSS that works out any hue: a line toward black (`dark`) and, toward white, a curve that leaves white at the hue's slope (`light`) and passes through the cusp, sRGB's most vivid color (`curve`). A new hue needs nothing of its own. `packages/core/test/gamut.test.ts` checks that every color stays inside sRGB at every hue in steps of 0.1°, and keeps 90% of the chroma sRGB holds or more at every whole hue (80% from 107° to 109°). |
| `packages/core/src/philosophy.ts` | The philosophy the agent guide and the migration prompt open with. |
| `packages/ui` (`surfacent-ui`) | The toolbar's UI: [ui-sdk](https://ui-sdk.dev/) parts in a compact dark look (the corner button and drawer, panels, rows, sliders, swatches, chips, menus, scroll areas) and its stylesheet (`styles.css`, Tailwind v4). |
| `packages/tool` (`surfacent-tool`) | The toolbar, `<Surfacent />`: the aspect picker, previews, the design panels and aspect-aware prompts are in `src/design/`. Licensed under PolyForm Shield 1.0.0 (`LICENSE`). |
| `packages/material` (`surfacent-material`, published as `surfacent/material`) | Draws the sheets of glass whose edge bends what's behind them, with WebGL: `src/index.ts` waits for one on the page and then loads `engine.ts`, which draws the page under it (`capture/`) and bends, softens, tones and lights it (`render/`), in the numbers of Apple's regular and clear glass (`optics.ts`). What keeps text legible is the aspect's: the fill, how much of it has to stay and every ink, whose numbers it reads from the element. Based on `@glass-hq/liquid-glass` (MIT, `LICENSE`). |
| `packages/tool/vite.ts` | The Vite plugin apps use. It adds the CSS of the prefixed tokens in the code to the CSS that loads the Tailwind plugin and lints the attributes, in development and in the build. In development it also serves `/__surfacent/settings`, which reads and writes the `@plugin` block, `/__surfacent/css`, the CSS of one or several tokens of one aspect (`?aspect=surface&token=…`, `token=` repeated) in one `@layer base` block in Tailwind's order, with the tokens that don't compile and why, for the toolbar's preview, and `/__surfacent/mcp`: whether the MCP server runs, and the commands that start it. A dev server started before an update answers the settings but not `/__surfacent/css`, and writes no prefixed token: the toolbar's notes then say to restart it. |
| `packages/tool/dev.ts`, `styles.ts` | The toolbar's stylesheets, compiled to strings for its shadow root: SCSS modules, and the Tailwind UI (`src/design/ui.css`) as `virtual:surfacent-ui-css`. The demo compiles them on the fly with `surfacentSource()`; the package build compiles them once. |
| `packages/mcp` (`surfacent-mcp`) | The MCP server: the toolbar's HTTP routes and the `surfacent_*` tools. Also `surfacent lint` (`src/lint.ts`). |
| `packages/surfacent` | The published package. tsup bundles the workspaces into `dist/`: the toolbar and what draws a bent sheet for the browser (`index.js`, `material.js`), and the Tailwind plugin, the Vite plugin and the CLI for Node. The app's own Tailwind (`tailwindcss`, `@tailwindcss/node`) stays outside, as a peer dependency. |
| `apps/demo` | Three pages: the demo at `/` (`src/demo/`), a board of cards to paint with the toolbar; `/material` (`src/material/`), each material at each level, over something and cut from the side, drawn from the numbers the page has at that moment; `/toolbar` (the playground, `src/playground/`), every part of the toolbar's UI in every state, with its code. |

The workspace packages are private, and only `packages/surfacent` is published. The demo uses the sources: `surfacentSource()` compiles the toolbar, and its CSS points at `packages/core/src/tailwind.ts` by relative path, because Tailwind only hot-reloads plugins imported that way. The demo's Vite config loads its own copy of the registry, though: an edit to an aspect's `rules` reaches the words at rest live, and the prefixed tokens after a dev server restart.

## The toolbar's UI

The toolbar renders in its own shadow root with its own stylesheet. `src/design/ui.css` is compiled with Tailwind, whether or not the app uses Tailwind, and the toolbar puts its `@property` rules in the page's head, since they don't work in a shadow root. The SCSS still used for markers and outlines sits in a `legacy` layer, between Tailwind's preflight and its utilities.

To see the UI's parts, open `/toolbar`, pick one in the sidebar, then a state. Code shows each state as code that compiles.

## The migration prompt

The prompt is generated from the aspect registry, so it follows the code:
- `MIGRATION.md` is the copy with the default settings. Write it again after an aspect's texts change, with `npm run --silent migration > MIGRATION.md`: `packages/core/test/texts.test.ts` fails while it's stale, and checks that every example in it, the README, AGENTS.md and the guides is a value the lint takes.
- The toolbar's **Copy migration prompt** copies it with the settings on the page.
- From code, `migrationPrompt({ settings, elements })` returns it. `elements` are the elements already decided: the toolbar passes the suggestions you accepted, by page.

It opens with the philosophy (`PHILOSOPHY`), then explains the attribute's syntax once. Every aspect says why it exists (`why`) and every value, suffix and move when it fits (`when`): the same text the agent gets from `surfacent_guide` and with each suggestion request (`suggestGuide()`). It ends with `npx surfacent lint`, for the app's CI.

Each aspect brings its part through `agent`:
- `global`: what installing changes, before any attribute;
- `replaces`: the classes it replaces;
- `migrate`: how classes, and their states and breakpoints, map to its values and prefixes;
- `find`: a pattern for the classes it replaces: what the migration searches for once it's done, what suggestion mode flags on an element without the attribute, and what the toolbar's instructions list for removal (with the classes that paint what it `eases`);
- `notes`: how to apply it, for the guide.

## Adding an aspect

1. Create `packages/core/src/aspects/<key>.ts` with `defineAspect({ key, label, description, why, values, settings, css, rules, agent })`. Each value needs a `when`.
   - `css(context)`: the aspect's CSS whatever its tokens (chains, paint, defaults), on `context.selector`, `[data-<key>]`.
   - `rules(value, context)`: the declarations of one word, applied at rest as `[data-<key>~="<word>"]` and behind a prefix under the prefix's conditions. `value` says its `part` (a value or a move), `base`, `suffix` and `share`. Each word is whole: it declares everything any other word of its part declares, so a later situation replaces an earlier one. Keys starting with `&` are rules on the same element (`&[data-surface]`). What the attribute owns is `!important`, so it wins over classes.

   Optional fields:
   - `swatch`: on values that are colors.
   - `ordered`: the values form a scale, so the picker shows a slider.
   - `tiles`: the values paint the element itself, its fill, line and shadow, like the surface's positions. The picker shows each as a tile on a tilted plane, painted the way that value paints the selected element where it sits (read from a hidden stand-in beside it), the plane like what it sits on.
   - `switchValue`: a value that stands apart, like corners' `concentric`. The picker shows it as a switch, and the other values only while it's off.
   - `switchOffValue`: with a switch value, what turning the switch off picks, like corners' `1`.
   - `defaultValue`: what an element is without the attribute. The picker shows it in place of Not set, and picking it removes the attribute.
   - `defaultHolds`: with a default, whether it's what this element is where it sits, read from the page. Without the attribute a surface is solid, but one that's part of a sheet of glass is glass: there the picker keeps Not set.
   - `named`: an app can name more values, each like this one but for the settings it changes, like the material's `glass`: with `material-fog-blur: 30` in the `@plugin` block, `fog` is a value. The settings a named value can have are this one's, `<key>-<value>-<name>`, `rules` takes any name, and the aspect has no suffixes or moves, which a name could read as.
   - `layer`: the pseudo-element it paints the element's fill on, when that isn't the element's own box, like a sheet of glass, on `::before`. The picker's tiles read the paint there.
   - `restDefault`: what an element is while its attribute has only prefixed tokens, like corners' `concentric` and density's `same`. Without one, it keeps what its context gives.
   - `suffixes`: what follows a value after a hyphen and adjusts it, like `raised-2`, `red-tint`, `caption-muted`. A value takes one at most.
   - `suffixGroups`: suffixes that exclude one another, like the text's ink: the picker shows chips, one on at most, or a switch for a group of one, like the color's tint. With `appliesTo`, they only go with those values, and the picker shows them only then, like the surface's steps with `raised` and `sunken`. With `ordered`, they form a scale after none (`noneLabel` names it), and the picker steps through it with − and +.
   - `suffixesAlone`: suffixes can stand without a value and keep the one around them, like `data-text="muted"`.
   - `inStates`: what the toolbar's States offer of the aspect: the whole of it when omitted, `"suffixes"` for its suffixes alone (the text's ink: a state changes how text paints, never its size), `"none"` for nothing (density, whose spacing a state shouldn't change, and corners, whose shape rarely does), `"conditions"` for the whole of it only in the states the element is in a while, not in an interaction (the color and the material: an error, a pick or a scrolled header, not a hover). The states themselves, the kinds of component and what each state starts with are the toolbar's, in `packages/tool/src/design/states.ts`.
   - `moves`: values that only come after a prefix and move the element from wherever it is, like the surface's `up` and `down`. Their `suffixes` are the distance (`up-2`); `share` is the part of that distance every move travels without `/`, a whole number from 0 to 100; `when` is the selector an element must match for a move to apply (not disabled); `presets` are whole tokens, like `hover:up`, that show where each move usually goes in the lint's and the agents' examples. A move is a part of its own: a prefix that writes a move keeps the element's value.
   - `toggle`: on settings that are on or off. The panel shows a switch.
   - `colorFields`: settings that are one color's OKLCH channels. The panel shows them as one hex field.
   - `rangeFields`: two settings that are a range's low and high end, like the ground's darkest and lightest tone. The panel shows them as one slider with two thumbs.
   - `lightFields`: three settings that are one light, its direction (in degrees, `unit: "deg"`), its distance and its strength, like the surface's. The panel shows them as one pad: the light dragged around a surface for its direction and distance, a handle on it for its strength.
   - `utilityHooks`: Tailwind classes that also publish their value, like `p-*` for corners.
   - `variables`: the public CSS variables a component reads, named `--<key>-<name>`, like density's `--density-control` (`h-(--density-control)`). The aspect's CSS declares them; everything else it declares or reads is internal, `--_<key>-<name>`, or a setting's `--config-<key>-<name>`.
   - `eases`: the CSS properties its paint eases over surface-motion when a value changes, a prefixed one taking effect: a surface's `background-color`, a corner's `border-radius`. Never a custom property: those go in `easesThrough`. An element eases what its own attributes ease, and only that: each aspect's attribute sets its own variable (`--_<key>-eases`, not inherited), which one transition reads, so a class's change to anything else doesn't ease. The toolbar's instructions list the classes on an element that paint what the aspect eases (`bg-indigo-600` on a surface) and the transition classes that would replace its easing (`transition-colors`): ownership and prompts read `eases`, the paints.
   - `easesThrough`: for a paint it works out on every frame, the internal variables that ease in its place (registered, `--_<aspect>-<name>`): a surface's `color` through the tone it paints now, how much of a position shows and the full ink a ghost at rest passes down (`--_surface-l-now`, `--_surface-position-now`, `--_surface-shown-now`, `--_surface-ink-kept`), a text's through its share and floor (`--_text-ink`, `--_text-floor`). An aspect can ease another's variable: the color's `color` eases `--_surface-ink-kept` too, so the full ink inside follows its ink where that eases. Worked out from what's painted on that frame, an ink never disagrees with its fill, so text never eases across it where a fill crosses the ink switch. Eased as a color, a descendant that reads an animated value from an ancestor would restart its transition on every frame in Chrome.
   - `keepsAround`: of what it eases, what an element keeps from around it while none of its values applies, like a ghost's text color or a color's ink and mark before its prefix applies. There it follows what's around it on every frame. A kept `color` is painted through keptColor(key) (`color: var(--_<key>-color)`): a registered color, not inherited, that starts at `currentcolor` and eases in `color`'s place. The aspect sets it where it paints an ink of its own, to a color or `currentcolor`, never a color-mix() with `currentcolor`, which Chrome doesn't interpolate. So the text follows the color around it at rest, and a return to no value eases back to it. Anything else kept (a color's `accent-color`) eases only where a value applies, so it comes back at once. The reason: Chrome eases an inherited color after its parent's on a link, inside one, or through a color-mix() with `currentColor`.
   - `strictTheme`: the Tailwind theme namespaces it replaces (`color`, `radius`, `text`, `shadow`, `inset-shadow`), which the plugin's `strict` option turns off.
   - `inspect`: what the toolbar should tell the agent about the element's context.

   `defineAspect` checks the names (lowercase letters, digits and dots, in parts joined by hyphens), that every word reads back only one way, that suffix groups and `appliesTo` name real suffixes and values, that every move has its share in a setting between 0 and 100, that every preset is one move after a prefix, that `eases` names CSS properties, each once, that `keepsAround` names some of them, each once, that `named` is a value with settings of its own on an aspect with no suffixes or moves, and that `easesThrough` maps some of them to internal variables, `--_<aspect>-<name>`.
2. Add it to `aspects` in `packages/core/src/index.ts`.
3. List it in `packages/core/src/aspects/AGENTS.md`: its attribute, values, suffixes and moves, every word, what it owns, and its variables and settings, every value spelled out, and update the mental model if the aspect changes a rule. `packages/core/test/inventory.test.ts` fails while one is missing, while the list names one that's gone, or while a name breaks the taxonomy.

Setting keys are global (they become `@plugin` options and `--config-<key>`), so they start with the aspect's key: `defineAspect` throws otherwise. Use `nestingChain()` for anything relative to the parent, like concentric radii. The picker row, the settings group, the previews, the prefixed CSS, the lint and the prompt rules all follow from the registry, with no other change.

The whole project is TypeScript. Code under `packages/core`, `packages/mcp` and `packages/tool/*.ts` runs in Node without a build step, so it follows three rules, which `tsc` enforces with `erasableSyntaxOnly` and `verbatimModuleSyntax`:
- only erasable syntax (no enums or namespaces);
- `import type` for types;
- explicit `.ts` extensions on relative imports.

## Releasing

Releases run by themselves. On every push to `main`, `.github/workflows/release.yml` runs semantic-release. It reads the commits since the last tag, as [Conventional Commits](https://www.conventionalcommits.org/):

| Commit | Release |
| --- | --- |
| `fix:` | patch |
| `feat:` | minor |
| `BREAKING CHANGE:` | major |

From there it:
1. builds `packages/surfacent` (its `prepack`);
2. publishes it to npm through trusted publishing (OIDC, with no token, and with provenance);
3. tags `vX.Y.Z` and writes the GitHub release.

CI (`.github/workflows/ci.yml`) runs every check and `npm run check:package` on each push and pull request.

### The first release (once)

npm only lets a package trust a workflow once the package exists. So:
1. Publish 0.1.0 by hand: run `npm login`, then `npm publish` in `packages/surfacent` (it builds first).
2. On npmjs.com, open surfacent → Settings → Trusted Publisher, and add GitHub Actions: repository `tecoad/surfacent`, workflow `release.yml`.
3. On GitHub, open the repository's Settings → Secrets and variables → Actions → Variables, and add `RELEASE_ENABLED` = `true`. Until then, the release workflow is skipped.

The `v0.1.0` tag is on the initial commit, so the next release counts from it.

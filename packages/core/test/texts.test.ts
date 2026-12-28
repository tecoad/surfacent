import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { lintSource, loadEngine } from "../src/engine/index.ts";
import type { Engine } from "../src/engine/index.ts";
import {
  aspects,
  aspectsFor,
  colorFields,
  cssContext,
  describeChanges,
  getAspect,
  LIGHT_FILL_L,
  migrationPrompt,
  parseAttribute,
  lightFields,
  rangeFields,
  resolveSettings,
  restRules,
  settings,
  settingsToVars,
  suggestGuide,
  toCss,
  transitionRules,
} from "../src/index.ts";
import type { Aspect, AspectChanges } from "../src/types.ts";

// What people and agents read about the API says what the code does: the
// README, the migration prompt, the guides the MCP serves, the MCP's own
// instructions and the project's CLAUDE.md.
// AGENTS.md's tables have their own test
// (inventory.test.ts); its prose is checked here too.

const repo = new URL("../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, repo), "utf8");

const README = read("README.md");
const AGENTS = read("packages/core/src/aspects/AGENTS.md");
const CONTRIBUTING = read("CONTRIBUTING.md");
/** The project's instructions for agents. */
const CLAUDE = read("CLAUDE.md");
/** How the MCP tells an agent to apply a note: the template literal in mcp.ts, as the agent reads it. */
const APPLYING = (() => {
  const source = read("packages/mcp/src/mcp.ts");
  const start = source.indexOf("const APPLYING = `") + "const APPLYING = `".length;
  return source.slice(start, source.indexOf("`;\n", start)).replaceAll("\\`", "`");
})();
/** The philosophy, every aspect's guide and how to suggest: what surfacent_guide and suggestion requests carry. */
const GUIDE = suggestGuide();
const MIGRATION = migrationPrompt();

/** Every text an agent reads from an aspect. */
const agentTexts = (aspect: Aspect) => [
  aspect.why,
  aspect.description,
  ...[...aspect.values, ...aspect.suffixes, ...(aspect.moves?.values ?? []), ...(aspect.moves?.suffixes ?? [])].flatMap((option) => [option.description, option.when]),
  ...aspect.settings.map((setting) => setting.description),
  aspect.agent.global ?? "",
  aspect.agent.replaces ?? "",
  ...(aspect.agent.notes ?? []),
  ...(aspect.agent.migrate ?? []),
];
const surface = getAspect("surface")!;
const SURFACE = agentTexts(surface).join("\n");
/** An aspect's notes for the guide, as one text. */
const notes = (key: string) => (getAspect(key)!.agent.notes ?? []).join("\n");
/** A setting's description. */
const described = (key: string) => settings.find((setting) => setting.key === key)!.description;
/** The CSS the Tailwind plugin adds with the default settings, as `npm run css` prints it: the settings, each aspect's CSS and words at rest, the easing. */
const PLUGIN_CSS = [
  toCss({ ":root": settingsToVars(resolveSettings()) }),
  ...aspects.map((aspect) => {
    const context = cssContext(aspect);
    return toCss(aspect.css(context)) + toCss(restRules(aspect, context));
  }),
  toCss(transitionRules()),
].join("");

/** A Markdown section: from its heading to the next one of the same level or above. */
function section(text: string, heading: string): string {
  const level = heading.match(/^#+/)![0].length;
  const start = text.indexOf(`\n${heading}\n`);
  assert.ok(start >= 0, `no "${heading}"`);
  const next = [...text.slice(start + heading.length + 2).matchAll(/^(#+) /gm)].find((match) => match[1]!.length <= level);
  return text.slice(start, next ? start + heading.length + 2 + next.index : undefined);
}
/** A Markdown text without one of its sections. */
const without = (text: string, heading: string) => text.replace(section(text, heading), "\n");

/** Every text, by name, for what all of them must say alike. */
const ALL: [string, string][] = [
  ["README.md", README],
  ["AGENTS.md", AGENTS],
  ["CLAUDE.md", CLAUDE],
  ["the MCP's APPLYING", APPLYING],
  ["the guide", GUIDE],
  ["the migration prompt", MIGRATION],
];

let engine: Engine;
before(async () => {
  // A project's CSS that loads whole, so an unknown prefix is an error, as in an app.
  engine = await loadEngine(fileURLToPath(new URL("browser/fixtures/main.css", import.meta.url)));
});
/** What the lint reports for one attribute, written in a JSX file. */
const lint = (attribute: string) => lintSource([engine], "example.tsx", `<div ${attribute} />`);

test("MIGRATION.md is the migration prompt the registry writes: regenerate it after a text changes", () => {
  assert.equal(read("MIGRATION.md"), MIGRATION, "npm run --silent migration > MIGRATION.md");
});

test("every example in the texts is a value the lint takes without a word", () => {
  // The lint's own tables show what it catches: those examples are wrong on purpose.
  const texts: [string, string][] = [
    ["README.md", README],
    ["AGENTS.md", without(AGENTS, "## Lint")],
    ["CONTRIBUTING.md", CONTRIBUTING],
    ["CLAUDE.md", CLAUDE],
    ["the MCP's APPLYING", APPLYING],
    ["the guide", GUIDE],
    ["the migration prompt", MIGRATION],
    ["the settings", [...settings, ...colorFields, ...rangeFields, ...lightFields].map((entry) => entry.description).join("\n")],
  ];
  // The material the texts name in their `@plugin` block, as the fixture's does.
  const own = aspectsFor({ "material-fog-blur": 30 });
  let count = 0;
  for (const [name, text] of texts) {
    for (const [, key, value] of text.matchAll(/data-(surface|color|material|corner|density|text)="([^"]*)"/g)) {
      count++;
      const { problems } = parseAttribute(own.find((aspect) => aspect.key === key)!, value!);
      assert.deepEqual(problems, [], `${name}: data-${key}="${value}"`);
      assert.deepEqual(lint(`data-${key}="${value}"`), [], `${name}: data-${key}="${value}"`);
    }
  }
  assert.ok(count > 100, `${count} examples`);
});

test("brand colors on an element that gets data-surface or data-text belong to the attribute, and the instruction lists them", () => {
  // The attribute owns the fill, ink, line and shadow: a brand fill there does nothing, so it's listed with the rest.
  assert.deepEqual(describeChanges({ surface: "raised hover:up active:down" }, "rounded-md bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm px-3 py-2"), [
    'Set data-surface="raised hover:up active:down" and remove `bg-indigo-600` `text-white` `hover:bg-indigo-700` `shadow-sm`.',
  ]);
  // A fill or a stroke for an SVG isn't the surface's; a border's width stays.
  assert.deepEqual(describeChanges({ surface: "flat" }, "border border-red-200 bg-red-50 text-red-700 rounded-full px-2 fill-red-500"), [
    'Set data-surface="flat" and remove `border-red-200` `bg-red-50` `text-red-700`.',
  ]);
  // A text role owns the ink, not a fill.
  assert.deepEqual(describeChanges({ text: "caption" }, "text-indigo-600 bg-indigo-50 font-medium"), ['Set data-text="caption" and remove `text-indigo-600`.']);
  // Each class once, under the first attribute that owns it.
  assert.deepEqual(describeChanges({ surface: "raised", color: "accent" }, "bg-indigo-600 text-white"), [
    'Set data-surface="raised" and remove `bg-indigo-600` `text-white`.',
    'Set data-color="accent".',
  ]);
  // An attribute that paints no color leaves the colors alone.
  assert.deepEqual(describeChanges({ corner: "1" }, "bg-indigo-600 rounded-lg"), ['Set data-corner="1" and remove `rounded-lg`.']);
  const notes = (surface.agent.notes ?? []).join("\n");
  for (const [name, text] of [
    ["the MCP's APPLYING", APPLYING],
    ["the surface's notes", notes],
    ["CLAUDE.md", CLAUDE],
  ] as const) {
    assert.doesNotMatch(text, /brand colors (?:stay )?unless/i, name);
    assert.match(text, /brand [^.]*data-color[^.]*same element/i, name);
  }
});

test("the texts teach the shapes of the variables' names", () => {
  for (const [name, text] of [
    ["AGENTS.md", AGENTS],
    ["CLAUDE.md", CLAUDE],
  ] as const) {
    assert.ok(text.includes("`--config-<aspect>-<name>`"), `${name}: --config-<aspect>-<name>`);
    assert.ok(text.includes("`--_<aspect>-<name>`"), `${name}: --_<aspect>-<name>`);
    assert.ok(text.includes("`--config-strict`"), `${name}: --config-strict, the one setting without an aspect`);
  }
});

test("the Vite plugin and surfacent lint follow the CSS's @source, as Tailwind does", () => {
  assert.doesNotMatch(AGENTS, /doesn't read `@source`/);
  for (const heading of ["### The Vite plugin", "### CI"]) {
    assert.match(section(AGENTS, heading), /`@source`/, heading);
  }
});

test("two situations at once follow Tailwind's order, whatever the specificity a class would have", () => {
  assert.doesNotMatch(AGENTS, /applies last wins\**,? as with classes/i);
  assert.match(AGENTS, /applies last wins[^\n]*specificity/i);
});

test("a value a condition picks is an error, in every text", () => {
  assert.match(section(AGENTS, "## Syntax"), /condition[^\n]*lint error/);
  assert.match(MIGRATION, /condition picks[^\n]*exits with an error/);
});

test("a menu in a portal goes into its opener, or one step higher", () => {
  for (const [name, text] of [
    ["the surface's notes", (surface.agent.notes ?? []).join("\n")],
    ["the migration prompt", MIGRATION],
    ["AGENTS.md", section(AGENTS, "## The mental model")],
  ] as const) {
    assert.match(text, /portal/i, name);
    assert.match(text, /container/, name);
    assert.match(text, /raised-2/, name);
  }
});

test("suggestions give a shape inside a rounded one a concentric corner", () => {
  assert.doesNotMatch(GUIDE, /corner: leave it unset unless/);
  assert.match(GUIDE, /- corner: [^\n]*concentric[^\n]*inside a rounded one/);
});

test("a setting written on <html> takes its CSS value, and strict is the build's", () => {
  const text = section(AGENTS, "## Configuration");
  // The settings with a unit hold it, and the motion holds a duration and an easing.
  for (const setting of settings.filter((entry) => entry.unit)) assert.ok(text.includes(`--config-${setting.key}: ${setting.default}${setting.unit}`), setting.key);
  assert.match(text, /--config-surface-motion: \d+ms /, "the motion's duration and easing");
  assert.match(text, /`--config-strict`[^\n]*(?:build|written once)/, "strict is read when the CSS is built");
});

test("moves are what interaction prefers, and a position behind hover: is measured from the parent", () => {
  for (const [name, text] of ALL) assert.doesNotMatch(text, /never (?:a|with a) position (?:behind|under)/, name);
  assert.doesNotMatch(SURFACE, /never a position (?:behind|under)/);
  assert.ok(section(AGENTS, "### Surface").includes("`flat hover:sunken`"), "the example of a position behind hover:");
  for (const [name, text] of [
    ["AGENTS.md", section(AGENTS, "### Surface")],
    ["the surface's notes", (surface.agent.notes ?? []).join("\n")],
    ["the MCP's APPLYING", APPLYING],
    ["CLAUDE.md", CLAUDE],
  ] as const) {
    assert.match(text, /prefer/i, name);
  }
});

test("a role without a title's weight behind a prefix gives the weight up", () => {
  assert.doesNotMatch(AGENTS, /keeps 600/);
  assert.match(section(AGENTS, "## Precedence"), /`heading hover:body`/);
});

test("transitions: a transition class on an element with an attribute takes surfacent's easing away, and the instruction lists it", () => {
  // A transform's transition stays, with the timing it uses, and replaces the attribute's easing: the instruction says so.
  assert.deepEqual(describeChanges({ surface: "raised hover:up active:down" }, "bg-white transition-colors duration-300 ease-out transition-transform"), [
    'Set data-surface="raised hover:up active:down" and remove `bg-white` `transition-colors`.',
    "`transition-transform` stays, but while it's there, the changes data-surface makes don't ease.",
  ]);
  // Density eases nothing: its region keeps its own transitions.
  assert.deepEqual(describeChanges({ density: "tight" }, "transition-all duration-300"), ['Set data-density="tight".']);
  const migrate = (surface.agent.migrate ?? []).join("\n");
  for (const name of ["transition-*", "duration-*", "ease-*", "delay-*"]) {
    assert.ok(migrate.includes(name), `the surface's migrate: ${name}`);
    assert.ok(surface.agent.replaces?.includes(name), `the surface's replaces: ${name}`);
  }
  assert.match(section(AGENTS, "## Precedence"), /`transition-colors`/);
  // Every text that tells an agent which transition classes go says the timing goes too, and a transform's transition stays.
  for (const [name, text] of [
    ["AGENTS.md", section(AGENTS, "## Precedence")],
    ["the MCP's APPLYING", APPLYING],
    ["CLAUDE.md", CLAUDE],
    ["the migration prompt", MIGRATION],
    ["the surface's texts", SURFACE],
  ] as const) {
    assert.match(text, /delay-\*/, `${name}: delay-*`);
    assert.match(text, /transition-transform/, `${name}: a transform's transition stays`);
  }
});

test("the level drives the tone; light and cast shadow come from the level above the parent, and a moving ghost draws a line", () => {
  for (const [name, text] of [
    ["AGENTS.md", AGENTS],
    ["the surface's texts", SURFACE],
  ] as const) {
    assert.doesNotMatch(text, /Tone, light and shadow follow from the level/, name);
    assert.doesNotMatch(text, /so its light and shadow grow with it/, name);
    assert.doesNotMatch(text, /never (?:an edge|a line) or a shadow/, name);
    assert.match(text, /fill and (?:its |the )?(?:edge )?line[^.]*as flat/i, `${name}: a moving ghost`);
    // D8: a move up casts the shadow of the level it reaches, from any position.
    assert.doesNotMatch(text, /(?:and|with) no cast shadow/i, `${name}: a ghost that rises casts`);
    assert.doesNotMatch(text, /only a raised surface's shadows fall outside/i, name);
    assert.match(text, /level it reaches/, `${name}: flat or a ghost a move takes up`);
  }
  assert.doesNotMatch(read("packages/core/src/aspects/surface.ts"), /follow\s*\/\/? ?from the level, the same whatever moved it/);
});

test("D14: a surface's ink is found on every frame for the fill painted then; near the switch a move changes the tone less", () => {
  for (const [name, text] of [
    ["AGENTS.md", AGENTS],
    ["the surface's texts", SURFACE],
  ] as const) {
    assert.match(text, /near the (?:ink )?switch[^.]*(?:moves|changes the tone) less/i, name);
    // Round 2 decided the side at rest and eased the ink as a color: gone.
    assert.doesNotMatch(text, /decided (?:at rest|by the tone at rest)/i, name);
    assert.doesNotMatch(text, /never flips (?:while the surface moves|mid-press)/i, name);
    assert.doesNotMatch(text, /aimed at 4\.55:1/, name);
    // M7 is fixed: a still surface on a moving one is no longer a limit.
    assert.doesNotMatch(text, /text on a still surface that sits on a moving one/i, name);
  }
  const text = section(AGENTS, "## Painted for you");
  assert.match(text, /on every frame/);
  // Where a fill does cross the switch (a position behind a prefix, a still surface on a moving one), black and white both keep 4.58:1.
  assert.match(text, /4\.58:1/);
  assert.match(text, /aria-selected:raised/);
  // The limits left, in one list with the worst measured: data-text inside a resting ghost eases after its surface (about 200ms,
  // not a frame), colored text and marks ease as a color, and so on. A move's level is no longer said to move fully.
  const painted = section(AGENTS, "## Painted for you");
  const limits = painted.slice(painted.indexOf("- The limits left"));
  assert.ok(limits.length < painted.length, "Painted for you lists the limits left");
  assert.match(limits, /resting ghost[^\n]*about 200ms[^\n]*1\.00:1[^\n]*muted and faint/);
  assert.match(limits, /`data-color`[^\n]*marks?[^\n]*for about a frame|`data-color`[^\n]*for about a frame[^\n]*marks?/);
  for (const part of [/new dimmer[^\n]*1\.65:1/, /ring[^\n]*2\.43:1/, /leave sRGB[^\n]*0\.045/, /`surface-step` 0\.15/, /press on flat or a ghost[^\n]*shallow recess/]) {
    assert.match(limits, part);
  }
  for (const [name, text] of [
    ["AGENTS.md", AGENTS],
    ["the surface's texts", SURFACE],
    ["the text's notes", notes("text")],
  ] as const) {
    assert.doesNotMatch(text, /4\.405:1|lags it by up to a frame|muted and faint keep their floors/, name);
    assert.doesNotMatch(text, /level and (?:its )?shadows? move fully/, name);
    assert.doesNotMatch(text, /Two limits remain/, name);
  }
});

test("moves don't apply in a disabled fieldset, but in its first legend, which HTML leaves enabled", () => {
  for (const [name, text] of [
    ["AGENTS.md", section(AGENTS, "### Surface")],
    ["the surface's notes", notes("surface")],
  ] as const) {
    assert.doesNotMatch(text, /(?:anything|a field) in a disabled fieldset(?! but)/, name);
    assert.match(text, /disabled fieldset but its first legend/, name);
  }
});

test("rings: a surface owns box-shadow whole, so a ring there is an outline", () => {
  for (const [name, text] of [...ALL, ["the surface's texts", SURFACE] as [string, string]]) {
    assert.doesNotMatch(text, /rings?[^.]*show over (?:a surface's|its) shadow/i, name);
    assert.doesNotMatch(text, /Keep focus-visible outlines and rings/, name);
  }
  assert.match(section(AGENTS, "## Precedence"), /`ring-2`[^\n]*outline/);
  assert.match(SURFACE, /ring[^.]*outline-2/);
});

test("ink: the threshold is where contrast turns, not Ariakit's lightness", () => {
  const descriptions = settings.map((setting) => setting.description).join("\n");
  for (const [name, text] of [...ALL, ["the settings", descriptions] as [string, string]]) assert.doesNotMatch(text, /0\.645/, name);
  for (const [name, text] of [
    ["AGENTS.md", AGENTS],
    ["the surface's texts", SURFACE],
  ] as const) {
    assert.ok(text.includes(String(LIGHT_FILL_L)), `${name}: the ground below which the page is dark`);
  }
});

test("text on a solid color: white, or dark past a tone of 0.7, and nothing the element does changes it", () => {
  for (const [name, text] of [
    ["AGENTS.md", section(AGENTS, "### Color")],
    ["the color's notes", notes("color")],
    ["color-tone's description", described("color-tone")],
  ] as const) {
    assert.match(text, /white[^.]*(?:up to|past)[^.]*0\.7|white, or dark[^.]*past 0\.7/, name);
    assert.doesNotMatch(text, /takes the ink, dark or white|accent has dark text/, name);
  }
});

test("forced colors: keyboard focus is the system's focus ring, whatever the element's own", () => {
  assert.doesNotMatch(AGENTS, /Keyboard focus keeps its own ring/);
  assert.match(AGENTS, /Highlight/);
});

test("strict takes every named color with it, and leaves drop and text shadows", () => {
  const text = section(AGENTS, "## Strict");
  for (const part of ["`bg-white`", "`bg-black/40`", "`from-*`", "`bg-[#", "`drop-shadow-*`", "`text-shadow-*`"]) assert.ok(text.includes(part), part);
});

test("a percentage padding doesn't count for the shapes inside: it's a share of its containing block's width, not the shape's", () => {
  assert.match(section(AGENTS, "### Corner"), /`p-\[5%\]`/);
  for (const [name, text] of [
    ["AGENTS.md", section(AGENTS, "### Corner")],
    ["the corner's notes", notes("corner")],
    ["the toolbar's note (corner.ts)", read("packages/core/src/aspects/corner.ts")],
  ] as const) {
    assert.doesNotMatch(text, /(?:share|percentage) of (?:the shape's|its)(?: own)? width/, name);
    assert.match(text, /containing block/, name);
  }
});

test("the old interaction API is gone from the project's instructions, and the rules that still hold are there", () => {
  assert.doesNotMatch(CLAUDE, /data-response|aria-selected:surface-|data-checked:color-|aria-selected:text-/);
  assert.doesNotMatch(CLAUDE, /response's|modifierGroups|modifiersAlone|<aspect>-<value>` classes/);
  assert.match(CLAUDE, /hover:up active:down/);
  for (const part of ["TypeScript only", "npm run lint", "npm run knip", "nestingChain()", "PolyForm Shield", "npm run check:package", "Conventional Commits", "surfacent_suggest", "ScrollArea", "ResetButton", "fv:", "Fast Refresh", "npm run check:snippets"]) {
    assert.ok(CLAUDE.includes(part), `CLAUDE.md: ${part}`);
  }
});

test("easing: an element eases what its own attributes paint, and only that", () => {
  assert.doesNotMatch(AGENTS, /Text that isn't a surface changes its ink at once/);
  for (const [name, text] of [
    ["AGENTS.md", AGENTS],
    ["the surface's texts", SURFACE],
    ["the color's notes", notes("color")],
  ] as const) {
    assert.doesNotMatch(text, /Every element with an attribute eases what the attributes paint/, name);
    assert.doesNotMatch(text, /Whatever a prefix changes(?: eases)?, on any attribute/, name);
    assert.doesNotMatch(text, /every change(?: eases)?, on any attribute/i, name);
    assert.doesNotMatch(text, /eases every change itself/, name);
  }
  assert.doesNotMatch(described("surface-motion"), /How surfaces move|on any attribute/);
  // A class's change to what no attribute on the element paints doesn't ease, as without the attribute.
  const text = section(AGENTS, "## Precedence");
  assert.match(text, /only what its own attributes paint/);
  assert.match(text, /as without the attribute/);
  // What an element keeps from around it isn't eased: it follows the color around it.
  assert.match(AGENTS, /frame by frame/);
  // Each attribute's own section says what it eases, and density that it eases nothing.
  for (const aspect of aspects) {
    const title = `### ${aspect.key[0]!.toUpperCase()}${aspect.key.slice(1)}`;
    const own = section(AGENTS, title);
    assert.match(own, aspect.eases.length ? /eases/ : /eases nothing/, `${title}: what it eases`);
  }
});

test("npm run css: CONTRIBUTING says what it prints, in its order", () => {
  const line = CONTRIBUTING.split("\n").find((entry) => entry.startsWith("npm run css"));
  assert.ok(line, "CONTRIBUTING lists npm run css");
  assert.match(line, /settings on `:root`[^\n]*each aspect's own[^\n]*every word at rest[^\n]*eas/);
});

test("the migration prompt names every CSS feature the plugin relies on, and only those, and what happens without the optional ones", () => {
  const requirements = section(MIGRATION, "## 1. Requirements");
  const features: [used: RegExp, named: RegExp][] = [
    [/@property /, /@property/],
    [/\boklch\(/, /oklch\(\)/],
    [/\boklch\(from /, /`oklch\(from …\)`/],
    [/\bcolor\(from /, /`color\(from …/],
    [/\bcolor-mix\(/, /color-mix\(\)/],
    [/\bpow\(/, /pow\(\)/],
    [/\bsqrt\(/, /sqrt\(\)/],
    [/\bround\(/, /round\(\)/],
    [/\bsign\(/, /sign\(\)/],
    [/\babs\(/, /abs\(\)/],
    [/\bcos\(/, /cos\(\)/],
    [/\bsin\(/, /sin\(\)/],
    [/\blinear\(/, /linear\(\)/],
    [/@container style\(/, /container style queries/],
    [/:has\(/, /:has\(\)/],
    [/backdrop-filter:/, /backdrop-filter/],
  ];
  for (const [used, named] of features) {
    const uses = used.test(PLUGIN_CSS);
    assert.equal(named.test(requirements), uses, `${named.source}: ${uses ? "the CSS uses it, so the prompt names it" : "the CSS doesn't use it"}`);
  }
  // Where a browser lacks linear() or style queries, the prompt says what happens.
  assert.match(requirements, /linear\(\)[^\n]*nothing eases/);
  assert.match(requirements, /container style queries[^\n]*[Ww]ithout them/);
  // A relative color's space, as the CSS writes it: text is read in sRGB.
  for (const [, space] of PLUGIN_CSS.matchAll(/color\(from \S+ ([a-z0-9-]+)/g)) assert.ok(requirements.includes(`color(from … ${space}`), `color(from … ${space})`);
  // sign() and abs() set the least Chrome and Edge: 138. AGENTS.md says the same.
  for (const [name, text] of [
    ["the migration prompt", requirements],
    ["AGENTS.md", section(AGENTS, "### Requirements")],
  ] as const) {
    assert.match(text, /Chrome and Edge 138\+/, name);
    assert.doesNotMatch(text, /Chrome and Edge 125\+/, name);
  }
});

test("only titles own their weight, and only where they apply", () => {
  for (const [name, text] of [
    ["AGENTS.md", section(AGENTS, "## Precedence")],
    ["the text's notes", notes("text")],
  ] as const) {
    assert.doesNotMatch(text, /own their weight, in every situation/, name);
    assert.doesNotMatch(text, /names a title anywhere/, name);
    assert.doesNotMatch(text, /inside a title, its weight/, name);
  }
  const precedence = section(AGENTS, "## Precedence");
  assert.match(precedence, /only where they apply/);
  assert.match(precedence, /`<b data-text="caption hover:heading">`/);
  assert.match(precedence, /`group-hover\/title:`/);
  assert.match(precedence, /container style queries/);
});

test("plain text in a density region is the body role there, and stops where density does", () => {
  const text = section(AGENTS, "### Density");
  assert.doesNotMatch(text, /12\.52px/);
  assert.match(text, /data-text="body"/);
  assert.match(text, /27\.31px/);
  assert.match(section(AGENTS, "### Density"), /4 deep[^\n]*text/);
  assert.match(notes("density"), /data-text="body"/);
});

test("colored ink: legible first, then as much of its color as sRGB holds; marks keep 3:1", () => {
  for (const [name, text] of [
    ["AGENTS.md", AGENTS],
    ["the color's notes", notes("color")],
  ] as const) {
    assert.doesNotMatch(text, /third of the colors' chroma/, name);
    assert.doesNotMatch(text, /never under 3:1/, name);
    // M11: the cap keeps 90% of what sRGB holds or more, not all of it.
    assert.doesNotMatch(text, /with as much chroma as sRGB holds/, name);
    assert.match(text, /90%[^.]*chroma sRGB holds|chroma sRGB holds[^.]*90%/, name);
    assert.match(text, /marks?\b[^.]*3:1/i, `${name}: a mark keeps 3:1`);
  }
  // The exception, stated: just before yellow's secondary.
  assert.match(section(AGENTS, "### Color"), /107°[^.]*109°/);
  const painted = section(AGENTS, "## Painted for you");
  assert.doesNotMatch(painted, /mark is that color's ink, at 4\.5:1/);
  // A surface's own ring keeps 3:1 on what it sits on, whatever its color.
  assert.match(painted, /ring[^.]*whatever its color/);
  // A tint's text keeps 4.5:1 on the tint.
  assert.match(section(AGENTS, "### Color"), /-tint`[^\n]*4\.5:1/);
  // Every color stays inside sRGB, and the settings say how much each hue holds.
  assert.doesNotMatch(described("color-chroma"), /get less vivid/);
  assert.match(described("color-chroma"), /sRGB holds/);
  assert.doesNotMatch(described("color-tone"), /about 0\.57/);
  // M9 and M10: muted and faint keep their floors on any fill and hue, at every setting in its range: the far-hue limit is gone.
  for (const [name, text] of [
    ["AGENTS.md", AGENTS],
    ["the text's notes", notes("text")],
  ] as const) {
    assert.doesNotMatch(text, /(?:One limit|can fall under its floor)/, name);
    assert.doesNotMatch(text, /is 2\.73:1|2\.73:1 at/, name);
  }
  assert.match(section(AGENTS, "### Text"), /channel by channel/);
  assert.match(AGENTS, /at every setting inside its range/);
});

test("the numbers the texts quote are the ones measured: the badge's least contrast, a checkbox against text where it is", () => {
  // X1: the badge dips to 4.5823:1 at dimmer 49.3215, not 4.67:1 or 4.585:1: a sampled least is no bound, so it's rounded down.
  assert.doesNotMatch(AGENTS, /4\.67:1|4\.585:1/);
  assert.match(section(AGENTS, "### Color"), /status badge[^\n]*4\.58:1 or more, its least near dimmer 49\.32/);
  // A primary button's ring in a raised red card: 3.1492:1 at least.
  assert.match(section(AGENTS, "## Painted for you"), /ring in a raised red card keeps 3\.14:1 or more/);
  // A red checkbox on the page is compared with red text on the page, not with red text in a raised card.
  assert.doesNotMatch(AGENTS, /where red text has 0\.050, 0\.025, 0 and 0\.079/);
  assert.match(section(AGENTS, "### Color"), /checkbox on the page[^\n]*?red text on the page/);
});

test("the MCP's instruction says which transition classes stay, as describeChanges keeps them", () => {
  // What the code does: transition-colors stays where data-corner is set but none of data-surface, data-color and data-text (data-density changes nothing there), transition-shadow where data-surface isn't, each with the line.
  for (const set of [{ corner: "1" }, { corner: "1", density: "tight" }] as AspectChanges[]) {
    assert.match(describeChanges(set, "transition-colors").join("\n"), /`transition-colors` stays, but while it's there, the changes data-corner makes don't ease\./);
  }
  assert.match(describeChanges({ color: "red" }, "transition-shadow").join("\n"), /`transition-shadow` stays/);
  assert.match(describeChanges({ text: "caption" }, "transition-shadow").join("\n"), /`transition-shadow` stays/);
  assert.doesNotMatch(APPLYING, /\(transition, transition-all, transition-colors, transition-shadow/);
  assert.match(APPLYING, /transition-colors[^.]*data-corner/);
  assert.match(APPLYING, /transition-shadow[^.]*without data-surface/);
  for (const [name, text] of [
    ["CLAUDE.md", CLAUDE],
    ["the migration prompt", section(MIGRATION, "## 5. From classes to attributes")],
  ] as const) {
    assert.match(text, /data-corner/, `${name}: transition-colors stays with data-corner`);
  }
  // Not with data-corner alone: with data-density too, as long as none of the three that paint colors is set.
  for (const [name, text] of [
    ["AGENTS.md", section(AGENTS, "## Precedence")],
    ["CLAUDE.md", CLAUDE],
    ["the MCP's APPLYING", APPLYING],
    ["the migration prompt", MIGRATION],
  ] as const) {
    assert.doesNotMatch(text, /data-corner`? alone/, name);
    assert.match(text, /data-corner`?(?: is set)? but none of/, name);
  }
});

test("CLAUDE.md's example of appliesTo is one the registry has", () => {
  assert.doesNotMatch(CLAUDE, /corners' slider only while Concentric is off/);
  // Every suffix group with appliesTo, named in the sentence that explains it.
  const sentence = CLAUDE.split(/(?<=\.) /).find((part) => part.includes("`appliesTo`"));
  assert.ok(sentence, "CLAUDE.md explains appliesTo");
  for (const aspect of aspects) {
    for (const group of aspect.suffixGroups.filter((entry) => entry.appliesTo)) {
      assert.match(sentence, new RegExp(`${aspect.key}'s ${group.label.toLowerCase()}`, "i"), `${aspect.key}'s ${group.label}`);
    }
  }
});

test("a ghost's text and a color's ink before its prefix: they follow the color around them at rest, and a return to no value eases back to it", () => {
  for (const [name, text] of [
    ["AGENTS.md", AGENTS],
    ["the surface's texts", SURFACE],
    ["the migration prompt", MIGRATION],
  ] as const) {
    assert.doesNotMatch(text, /Its text stays the ink around it/, name);
  }
  for (const [name, text] of [
    ["AGENTS.md", AGENTS],
    ["the color's notes", notes("color")],
  ] as const) {
    assert.doesNotMatch(text, /unchecked, it changes at once|its ink and mark change at once|changes its ink at once/, name);
    assert.match(text, /eases? (?:its text )?back/, `${name}: a return to no value eases back`);
  }
  assert.match(section(AGENTS, "## Precedence"), /`accent-color`\)? comes back at once|mark[^.]*comes back at once/, "only a native control's mark comes back at once");
});

test("adding an aspect: CONTRIBUTING describes easesThrough and how a kept color eases", () => {
  const adding = section(CONTRIBUTING, "## Adding an aspect");
  assert.match(adding, /`easesThrough`/);
  assert.match(adding, /`keepsAround`[^\n]*keptColor/);
  assert.match(adding, /color-mix\(\)/);
  // gamut.ts: three numbers per hue, a curve toward white through the cusp.
  assert.match(section(CONTRIBUTING, "## Layout"), /gamut\.ts`[^\n]*cusp/);
});

test("the CSS without prefixes grew past what it weighed before the attributes, and the texts say so, with its size", () => {
  for (const [name, text] of [
    ["CONTRIBUTING.md", CONTRIBUTING],
    ["CLAUDE.md", CLAUDE],
  ] as const) {
    assert.match(text, /size\.test\.ts/, name);
    assert.match(text, /grew[^.]*\d,\d{3} B gzip/, name);
  }
});

test("the lint reads attributes as the runtime does, and points out only a :visited that needs a visited link", () => {
  const lint = section(AGENTS, "## Lint");
  assert.match(lint, /[Mm]arkup text[^.]*never holds a JS comment/);
  assert.match(lint, /type argument/);
  assert.match(lint, /escapes/);
  assert.match(lint, /Blade's `@if/);
  assert.doesNotMatch(AGENTS, /(?:one|variant) that tests `:visited`/);
  assert.match(AGENTS, /needs a visited link/);
  // L4: any negation that tests :visited warns, however it's written.
  assert.match(AGENTS, /negation that tests `?:visited`?/);
  assert.match(lint, /`\[&:not\(:visited,:hover\)\]`/);
  assert.match(lint, /`\[&:not\(:is\(:link,:visited\)\)\]`/);
  // L2: an attribute after a comment between a tag's attributes, or after braces whose string holds a brace, is read.
  assert.match(lint, /title=\{"\}"\}/);
  // L1: the build reads a JS string's escapes too, so a token there gets its CSS.
  assert.match(lint, /gets its CSS/);
});

test("glass: what the texts say of its settings, its level and its import is what the code does", () => {
  const material = section(AGENTS, "### Material");
  // The settings a material an app names can have.
  const fog = aspectsFor({ "material-fog-blur": 30, "material-fog-clarity": 1, "material-fog-bend": 1 }).find((aspect) => aspect.key === "material")!;
  const parts = fog.settings.filter((setting) => setting.key.startsWith("material-fog-")).map((setting) => setting.key.slice("material-fog-".length));
  assert.deepEqual(parts.toSorted(), ["bend", "blur", "clarity"]);
  for (const part of parts) {
    assert.match(material, new RegExp(`three settings[^.]*\`${part}\``), part);
    assert.ok(section(AGENTS, "## Configuration").includes(`\`material-<name>-${part}\``), part);
  }
  // Its blur, and as much again for each level above the ground.
  const blur = settings.find((setting) => setting.key === "material-glass-blur")!.default;
  for (const [where, level] of [["flat", 0], ["raised one", 1], ["raised in a raised card", 2], ["`raised-3`", 3], ["hovered", 1.6]] as const) {
    const soft = Number((blur * (1 + level)).toFixed(2));
    assert.match(material, new RegExp(`${String(soft).replace(".", "\\.")}px on [^,]*${where}`), `${where}: ${soft}px`);
  }
  // Glass is for what floats over a page, in every text that says when it fits.
  for (const [name, text] of [["the guide", GUIDE], ["the material's texts", agentTexts(getAspect("material")!).join("\n")]] as const) {
    assert.match(text, /card on a plain page/i, name);
  }
  // What bends it is an entry of the published package.
  const { exports } = JSON.parse(read("packages/surfacent/package.json")) as { exports: Record<string, unknown> };
  assert.ok("./material" in exports);
  for (const [name, text] of [["AGENTS.md", section(AGENTS, "### Glass that bends")], ["the material's notes", notes("material")]] as const) {
    assert.ok(text.includes('import "surfacent/material"'), name);
  }
});

test("the toolbar: a token the build refused gets the lint's own message, and closing it undoes a preview no note owns", () => {
  for (const [name, text] of [
    ["AGENTS.md", section(AGENTS, "## Lint")],
    ["AGENTS.md's toolbar", section(AGENTS, "## The toolbar")],
  ] as const) {
    assert.match(text, /lint's own message/, name);
    // L3: a token the build compiles but the lint warns about (a negated :visited) is marked too.
    assert.match(text, /warning[^.]*(?:negated|negation)|(?:negated|negation)[^.]*warning/, name);
  }
  assert.match(section(AGENTS, "### Picking intents"), /Closing the toolbar/);
});

test("the README's and AGENTS.md's links lead to files and sections that exist", () => {
  const agents = "packages/core/src/aspects/AGENTS.md";
  const slug = (heading: string) => heading.toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/\s/g, "-");
  const anchors = new Set([...AGENTS.matchAll(/^#+ (.+)$/gm)].map(([, heading]) => slug(heading!)));
  const inRepo = [...README.matchAll(/https:\/\/(?:github\.com\/tecoad\/surfacent\/blob|raw\.githubusercontent\.com\/tecoad\/surfacent)\/main\/([\w./-]+)(?:#([\w-]+))?/g)];
  assert.ok(inRepo.length > 10);
  for (const [link, path, anchor] of inRepo) {
    assert.ok(existsSync(new URL(path!, repo)), link);
    if (anchor) assert.ok(path === agents && anchors.has(anchor), link);
  }
  for (const [link, anchor] of AGENTS.matchAll(/\]\(#([\w-]+)\)/g)) assert.ok(anchors.has(anchor!), link);
});

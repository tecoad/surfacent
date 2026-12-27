// The migration prompt: what an app's coding agent needs to move an interface
// to surfacent. It's generated from the aspect registry, like every other
// prompt, so a new aspect, value or setting shows up in it by itself.

import { PACKAGE, PREFIX, STRICT, agentGuide, aspects, aspectsFor, normalizeSetting, resolveSettings, strictTheme } from "./index.ts";
import { PHILOSOPHY } from "./philosophy.ts";
import type { SettingValues } from "./types.ts";

/** The `@plugin` block with these values, those of the values an app names too. */
function pluginBlock(values: SettingValues): string {
  const lines = aspectsFor(values).flatMap((aspect) => aspect.settings).map((setting) => `  ${setting.key}: ${normalizeSetting(setting, values[setting.key] ?? setting.default)};`);
  return [`@import "tailwindcss";`, "", `@plugin "${PACKAGE.plugin}" {`, ...lines, "}"].join("\n");
}

const attributes = () => aspects.map((aspect) => aspect.attribute).join(", ");

/** An element whose intents are already decided (a suggestion the person accepted), for the migration prompt. */
export interface MigrationElement {
  /** The page it's on. */
  page: string;
  /** How the toolbar names it, e.g. `button "Deploy"`. */
  element: string;
  /** path:line:column of its JSX, when known. */
  source?: string;
  /** The instruction for the element: the intents to set and the classes they replace. */
  instruction: string;
}

/**
 * The prompt a person gives their agent to migrate an app. `settings` are the
 * values to put in the `@plugin` block: the toolbar passes the ones on the
 * page; without them the defaults are used. `elements` are
 * elements already decided, by page: suggestions the person accepted.
 */
export function migrationPrompt(options: { settings?: SettingValues; elements?: MigrationElement[] } = {}): string {
  const values = { ...resolveSettings(), ...options.settings };
  const out: string[] = [];
  const add = (...lines: string[]) => out.push(...lines);

  add(
    "# Migrate this interface to surfacent",
    "",
    "You're moving this app's UI to surfacent. Instead of choosing colors, radii and sizes for each element, every element says what it is with a data attribute (`data-surface=\"raised\"`, `data-text=\"caption-muted\"`…), and surfacent's Tailwind plugin derives the CSS from a few settings, relative to where the element sits. A raised card inside a raised card is one step lighter again; a button inside a card follows the card's corner. States, interaction and breakpoints go inside the same attribute, with Tailwind's prefixes: `data-surface=\"raised hover:up active:down\"`. Work through this document in order.",
    "",
    PHILOSOPHY.trimEnd(),
    "",
    "## 1. Requirements",
    "",
    "- Tailwind CSS v4, configured in CSS (`@import \"tailwindcss\"`). surfacent is a Tailwind plugin: it doesn't work with Tailwind v3 or without Tailwind. If the app isn't on Tailwind v4, stop and say so: that comes first.",
    "- Browsers: Chrome and Edge 138+, Safari 16.4+, Firefox 128+. The CSS relies on @property, oklch(), relative colors (`oklch(from …)`, `color(from … srgb r g b)`), color-mix(), pow(), sqrt(), round(), sign(), abs(), cos() and sin(), and backdrop-filter for glass; sign() and abs() set the least Chrome and Edge. Two features only refine it: linear() easings (Safari 17.2+; without them nothing eases) and container style queries (Chrome and Edge 111+, Safari 18+, not yet Firefox), which only an ink alone inside a title uses. Without them, that ink keeps a weight of its own if it has one (a font-* class, an inline style, a <b>'s bold) and otherwise inherits the title's, so it looks the same.",
    "",
    "## 2. Install",
    "",
    "```bash",
    PACKAGE.install,
    "```",
    "",
    "In the CSS file that imports Tailwind, add the plugin with these settings:",
    "",
    "```css",
    pluginBlock(values),
    "```",
    "",
    "Keep the values as they are: people tune them later, live, from the toolbar's Design panel. There's no light and dark theme: the ground sits anywhere between `surface-ground-min` and `surface-ground-max`, set by `--config-surface-dimmer` on `<html>` (0 to 100), and every other tone follows it.",
    "",
    `If the import has a prefix (\`@import "tailwindcss" prefix(tw)\`), add \`${PREFIX.option}: tw;\` to the block too: a plugin can't see the import, and density rescales Tailwind's scale by its prefixed name (\`--tw-spacing\`). The attributes never take the prefix: \`data-surface="hover:up"\`, not \`tw:hover:up\`.`,
    "",
    "With Vite, add `surfacent/vite` to the Vite config too (`plugins: [surfacent({ css: \"src/index.css\" }), …]`, with the path of that CSS file). The Tailwind plugin always generates the values at rest; the Vite plugin reads the source for the prefixed ones (`hover:up`, `md:sunken`, `aria-selected:raised`) where Tailwind reads it for classes, `@source` included, generates their CSS and reports invalid attributes with file and line. Without Vite, only values at rest get CSS.",
    "",
    "## 3. What changes as soon as it's installed",
    "",
  );
  for (const aspect of aspects) {
    if (aspect.agent.global) add(`- **${aspect.attribute}**: ${aspect.agent.global}`);
  }
  add(
    "",
    "Everything else applies only where an attribute is set, so the app can move screen by screen. Check that it still looks right after installing, before converting anything.",
    "",
    "## 4. The attributes",
    "",
    agentGuide().trimEnd(),
    "",
    "## 5. From classes to attributes",
    "",
    "Convert an element in one go: set its attribute, remove the classes it replaces, and convert the neutral colors inside it. The attribute wins over classes on what it owns (a surface's fill, ink, line and shadow, the blur behind it, a radius, a text's size and ink), whatever their variant or `!important`, so an element shows the attribute as soon as it has it; the classes it replaces are left doing nothing, and removing them is part of converting. That goes for a brand color too: on an element that gets data-surface or data-text, bg-indigo-600 or text-white does nothing, and the brand becomes data-color on the same element. States, hovers and breakpoints become prefixes inside the attribute, never a value a condition picks (the lint reports it as an error): `data-surface={selected ? \"raised\" : \"flat\"}` is `data-surface=\"flat aria-selected:raised\"`, and `hover:bg-gray-100 active:bg-gray-200` is `hover:up active:down`. An attribute eases what it paints over surface-motion, on its own element, so the transition classes that would replace that go too: transition and transition-all, transition-colors where data-surface, data-color or data-text is set, transition-shadow where data-surface is, and the duration-*, ease-* and delay-* classes that time them. A transition class that stays replaces the attributes' easing while it's there: transition-colors where data-corner is set but none of those three, transition-shadow without data-surface, and a transition-transform or transition-opacity while the element still animates a transform or opacity; that one goes with the active:scale-* that active:down replaces.",
  );
  for (const aspect of aspects) {
    if (!aspect.agent.replaces && !aspect.agent.migrate?.length) continue;
    add("", `### ${aspect.attribute}`, "");
    if (aspect.agent.replaces) add(`Replaces ${aspect.agent.replaces}.`, "");
    for (const hint of aspect.agent.migrate ?? []) add(`- ${hint}`);
  }
  const elements = options.elements ?? [];
  if (elements.length) {
    add("", "### Elements already decided", "", "The person reviewed these elements on the page and accepted their intents: convert them as they say.", "");
    for (const page of new Set(elements.map((entry) => entry.page))) {
      add(`#### ${page}`, "");
      for (const entry of elements.filter((item) => item.page === page)) {
        add(`- **${entry.element}**${entry.source ? ` (${entry.source})` : ""}`);
        for (const line of entry.instruction.split("\n")) add(`  - ${line}`);
      }
      add("");
    }
  }
  add(
    "",
    "## 6. Order",
    "",
    "1. Install, and check the app (section 3).",
    "2. Shared components first: buttons, inputs, selects, cards, badges, menus, dialogs, tabs. One change there reaches every screen. This is where size props go: one size each, and data-density for the rest.",
    "3. The app shell: the page ground, sidebar, header and main regions.",
    "4. Screens, one at a time: cards, lists, tables, forms.",
    "5. Finish (section 8).",
    "",
    "## 7. What's required and what isn't",
    "",
    "- Required: the plugin, and on every element you convert, the attribute instead of the classes it replaces, with its states as prefixes inside it.",
    `- Not every element needs one: layout wrappers (flex, grid, gaps, positioning), icons, images, charts and third-party widgets stay as they are. Never repeat an attribute on a wrapper that only does layout.`,
    "- Keep layout and spacing classes (flex, grid, gap-*, p-*, m-*, w-*, h-*): surfacent reads paddings, it doesn't replace them.",
    "- Optional: the surfacent toolbar (development only), for people to pick an element and send you its intent; turning off Tailwind's scales at the end (section 8); fonts and other @theme choices.",
    "",
    "## 8. Finish",
    "",
    "Search for what's left. Each match is either converted or a deliberate exception (brand artwork, charts, third-party code):",
    "",
    "```bash",
  );
  for (const aspect of aspects) {
    if (aspect.agent.find) add(`rg -n -e '${aspect.agent.find}' src   # ${aspect.attribute}`);
  }
  add(
    "```",
    "",
    "Then check every attribute: `npx surfacent lint` lists, with file and line, values that don't exist, suffixes where they don't fit, prefixes that aren't Tailwind variants, and values a condition picks (in JSX, a template or a class joiner like clsx), and exits with an error while there are any. Tokens put together in code and prefixes that repeat the value at rest are warnings. Run it in CI too.",
    "",
  );
  if (strictTheme.length) {
    add(
      `Then lock it in, so the old classes can't come back: add \`${STRICT.option}: 1;\` to the \`@plugin\` block (or turn on Strict in the toolbar's settings). It turns off Tailwind's ${strictTheme.map((namespace) => `\`--${namespace}-*\``).join(", ")} scales, which the attributes replace. Every named color goes with the palette, white and black too, so what's left of them (a scrim's bg-black/40, a gradient's from-* and to-*) takes an arbitrary value (bg-[#000]/40) or bg-current first.`,
      "",
    );
  }
  add(
    "## 9. Keep it this way",
    "",
    "Add this to the app's AGENTS.md or CLAUDE.md, so later changes follow surfacent too:",
    "",
    "```md",
    "## Styling with surfacent",
    "",
    `Elements say what they are with data attributes (${attributes()}), and surfacent's Tailwind plugin (\`${PACKAGE.plugin}\`) derives colors, radii, sizes and text from its \`@plugin\` block, relative to where each element sits. In new UI, don't write neutral or brand colors (bg-white, bg-gray-*, text-gray-*, border-gray-*, bg-indigo-600: data-color names a color), shadows and rings, backdrop blurs, hover colors, transitions of what the attributes paint, rounded-*, text sizes or size props: set the attribute. States, interaction and breakpoints go inside it with Tailwind's prefixes (\`data-surface="raised hover:up active:down"\`, \`data-color="aria-invalid:red-tint"\`, \`data-corner="0 md:1"\`), never as a value a condition picks.`,
    "",
    "Prompts from the surfacent toolbar say things like `Set data-surface=\"raised\" on this element` with a source location. Edit that element: add the attribute and remove the classes the prompt says it now owns.",
    "```",
  );
  return `${out.join("\n")}\n`;
}

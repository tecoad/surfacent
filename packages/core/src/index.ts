import color from "./aspects/color.ts";
import corner from "./aspects/corner.ts";
import density from "./aspects/density.ts";
import material from "./aspects/material.ts";
import surface from "./aspects/surface.ts";
import text from "./aspects/text.ts";
import { easedProperties, easesVariable, keptColor } from "./define.ts";
import { canName, namedSetting, withNamed } from "./names.ts";
import { howToSuggest, PHILOSOPHY as PHILOSOPHY_TEXT } from "./philosophy.ts";
import { closestWord, groupApplies, parseAttribute, parseWord, restWords, splitVariants } from "./syntax.ts";
import { MOTION } from "./theme.ts";
import type {
  Aspect,
  AspectChanges,
  AspectCssContext,
  AspectSetting,
  CssRules,
  PluginOptions,
  RegisteredColorField,
  RegisteredLightField,
  RegisteredRangeField,
  RegisteredSetting,
  SettingValues,
} from "./types.ts";

export type * from "./types.ts";
export * from "./syntax.ts";
export { defineAspect } from "./define.ts";
export { namedVariable, withNamed } from "./names.ts";
export { nestingChain, property } from "./chain.ts";
export { DARK_SELECTOR, DIMMER, GROUND, LIGHT_FILL_L, PAINT } from "./theme.ts";

/**
 * The layers of the tool, in the order they appear in the UI and in prompts.
 * Each is one file in ./aspects.
 */
export const aspects: readonly Aspect[] = Object.freeze([surface, color, material, corner, density, text]);

/** How an app installs surfacent and names its Tailwind plugin. */
export const PACKAGE = { name: "surfacent", install: "bun add -d surfacent", plugin: "surfacent/tailwind" } as const;

export { migrationPrompt } from "./migration.ts";
export type { MigrationElement } from "./migration.ts";
export { PHILOSOPHY } from "./philosophy.ts";

export function getAspect(key: string): Aspect | undefined {
  return aspects.find((aspect) => aspect.key === key);
}

/** The aspects as an app has them: with the values its `@plugin` options name (names.ts). `aspects` itself when they name none. */
export function aspectsFor(options: PluginOptions = {}): readonly Aspect[] {
  const own = aspects.map((aspect) => withNamed(aspect, Object.keys(options)));
  return own.every((aspect, index) => aspect === aspects[index]) ? aspects : Object.freeze(own);
}

/** Every setting of every aspect, flat. Keys are unique across aspects. */
export const settings: readonly RegisteredSetting[] = Object.freeze(
  aspects.flatMap((aspect) => aspect.settings.map((setting) => ({ ...setting, aspect: aspect.key }))),
);

const seen = new Set<string>();
for (const setting of settings) {
  if (seen.has(setting.key)) throw new Error(`[surfacent] Duplicate setting key "${setting.key}"`);
  seen.add(setting.key);
}

/** Every color field of every aspect, flat: settings the toolbar edits as one color. */
export const colorFields: readonly RegisteredColorField[] = Object.freeze(
  aspects.flatMap((aspect) => aspect.colorFields.map((field) => ({ ...field, aspect: aspect.key }))),
);

/** Every range field of every aspect, flat: pairs of settings the toolbar edits as one range. */
export const rangeFields: readonly RegisteredRangeField[] = Object.freeze(
  aspects.flatMap((aspect) => aspect.rangeFields.map((field) => ({ ...field, aspect: aspect.key }))),
);

/** Every light field of every aspect, flat: a light's direction, distance and strength, which the toolbar edits as one light. */
export const lightFields: readonly RegisteredLightField[] = Object.freeze(
  aspects.flatMap((aspect) => aspect.lightFields.map((field) => ({ ...field, aspect: aspect.key }))),
);

/**
 * The `@plugin` option that turns off the Tailwind scales the aspects replace
 * (their `strictTheme`), and its variable on :root, 1 or 0, which the toolbar
 * reads. Not a design setting: it changes which classes exist.
 */
export const STRICT = { option: "strict", variable: "--config-strict" } as const;

/** The Tailwind theme namespaces `strict` turns off, from every aspect. */
export const strictTheme: readonly string[] = Object.freeze(aspects.flatMap((aspect) => aspect.strictTheme));

/** Whether a `@plugin` options block turns `strict` on. */
export function isStrict(options: PluginOptions = {}): boolean {
  const value = options[STRICT.option];
  return value === true || Number(value) === 1;
}

/**
 * The `@plugin` option that names the project's Tailwind prefix, as its import
 * writes it (`@import "tailwindcss" prefix(tw)` → `prefix: tw`): Tailwind then
 * names its scale `--tw-spacing`, and density rescales it under that name. A
 * plugin can't see the import's prefix, so the block repeats it. Not a design
 * setting either: it has no variable.
 */
export const PREFIX = { option: "prefix" } as const;

/** The Tailwind prefix a `@plugin` options block names, or "" without one: lowercase letters, as Tailwind's own. */
export function themePrefix(options: PluginOptions = {}): string {
  const value = options[PREFIX.option];
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string" || !/^[a-z]+$/.test(value)) {
    throw new Error(`[surfacent] "${PREFIX.option}" is Tailwind's prefix, lowercase letters as in prefix(tw), not ${JSON.stringify(value)}`);
  }
  return value;
}

/** A setting by its key: one of the aspects', or of a value an app names (`material-ice-blur`). */
export function getSetting(key: string): RegisteredSetting | undefined {
  const own = settings.find((setting) => setting.key === key);
  if (own) return own;
  for (const aspect of aspects) {
    const named = namedSetting(aspect, key);
    if (named) return { ...named.setting, aspect: aspect.key };
  }
  return undefined;
}

function decimals(step: number): number {
  return (String(step).split(".")[1] ?? "").length;
}

/** Clamps to the setting range and rounds to its step precision. */
export function normalizeSetting(setting: AspectSetting, value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return setting.default;
  const clamped = Math.min(setting.max, Math.max(setting.min, number));
  return Number(clamped.toFixed(decimals(setting.step)));
}

/** CSS value of a setting, e.g. `0.97` or `12px`, or the chosen option's CSS. */
export function cssValue(setting: AspectSetting, value: unknown): string {
  const number = normalizeSetting(setting, value);
  return setting.options ? (setting.options[number]?.css ?? "") : `${number}${setting.unit ?? ""}`;
}

/** The setting's value for what its CSS variable holds: the number, or the index of the option with that CSS. */
export function settingFromCss(setting: AspectSetting, css: string): number | undefined {
  if (!setting.options) {
    const number = Number.parseFloat(css);
    return Number.isFinite(number) ? number : undefined;
  }
  const squash = (text: string) => text.replace(/\s+/g, "");
  const index = setting.options.findIndex((option) => squash(option.css) === squash(css));
  return index < 0 ? undefined : index;
}

/** A setting's CSS variable on :root: `surface-step` → `--config-surface-step`. */
export function settingVar(key: string): string {
  return `--config-${key}`;
}

/** `{ "surface-step": 0.03 }` → `{ "--config-surface-step": "0.03" }` */
export function settingsToVars(values: SettingValues): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    const setting = getSetting(key);
    if (setting) vars[settingVar(key)] = cssValue(setting, value);
  }
  return vars;
}

/**
 * Resolves `@plugin` options into setting values: each option normalized, the
 * default where it's missing. Of a value the app names, only what it sets: the
 * rest follows the one it's like.
 */
export function resolveSettings(options: PluginOptions = {}): SettingValues {
  const values: SettingValues = {};
  for (const setting of aspectsFor(options).flatMap((aspect) => aspect.settings)) {
    values[setting.key] = normalizeSetting(setting, options[setting.key] ?? setting.default);
  }
  return values;
}

/** Serializes CSS-in-JS (the shape Tailwind's addBase takes) to a stylesheet. */
export function toCss(rules: CssRules, indent = ""): string {
  let css = "";
  for (const [key, value] of Object.entries(rules)) {
    if (typeof value === "object") {
      css += `${indent}${key} {\n${toCss(value, `${indent}  `)}${indent}}\n`;
    } else {
      css += `${indent}${key}: ${value};\n`;
    }
  }
  return css;
}

/** A token as a CSS string, its quotes and backslashes escaped: `aria-[label="x"]:raised` stays one word. */
const quoted = (word: string) => `"${word.replace(/["\\]/g, "\\$&")}"`;

/** Context passed to an aspect's css functions: `prefix` is the project's Tailwind prefix, if it has one. */
export function cssContext(aspect: Aspect, values: SettingValues = resolveSettings(), prefix = ""): AspectCssContext {
  return {
    attribute: aspect.attribute,
    selector: `[${aspect.attribute}]`,
    is: (word) => `[${aspect.attribute}~=${quoted(word)}]`,
    theme: (name) => (prefix ? `--${prefix}-${name.slice(2)}` : name),
    settings: values,
  };
}

/**
 * The CSS of every word at rest: `[data-surface~="raised-2"]` with the word's
 * rules, for the plugin to add right after the aspect's own CSS. Words at rest
 * always get CSS, even when the value comes through a prop; prefixed ones only
 * where the code writes them, which the build adds after these.
 */
export function restRules(aspect: Aspect, context: AspectCssContext = cssContext(aspect)): CssRules {
  const rules: CssRules = {};
  for (const word of restWords(aspect)) {
    const read = parseWord(aspect, word);
    if ("value" in read) rules[context.is(word)] = aspect.rules(read.value, context);
  }
  return rules;
}

/** The aspects that ease something, in registry order. */
const easing: readonly Aspect[] = aspects.filter((aspect) => aspect.eases.length);

/**
 * What the transition names for an aspect an element doesn't have: a
 * property nothing declares, so it never changes and nothing eases.
 */
const INERT = "--_surface-inert";

/**
 * One transition, over surface-motion, for the page and every element an
 * aspect eases something on, reading what each of its attributes eases there
 * (`eases`, in each aspect's own variable, not inherited): an element eases
 * what its attributes paint, and only that, so what its classes change
 * otherwise behaves as without the attribute, and one attribute's easing
 * never replaces another's. Where no value of an aspect applies, the element
 * eases nothing it keeps from around it (`keepsAround`), which follows what's
 * around it, and a value eases all of it (defineAspect); the text color eases
 * in both, through a variable that holds currentcolor where it's kept, so it
 * follows the color around it there and a return to no value eases back to
 * it (keptColor()). <body> is the ground, which a new dimmer changes: the
 * surface says what it eases there. Each element eases its own paint and they
 * all start together, so what sits on a moving surface keeps its place on it.
 * Nothing eases under prefers-reduced-motion.
 */
export function transitionRules(): CssRules {
  const rules: CssRules = {};
  for (const aspect of easing) {
    const variable = easesVariable(aspect.key);
    rules[`@property ${variable}`] = { syntax: '"*"', inherits: "false" };
    if (aspect.keepsAround.includes("color")) {
      rules[`@property ${keptColor(aspect.key)}`] = { syntax: '"<color>"', inherits: "false", "initial-value": "currentcolor" };
    }
    const rest = easedProperties(aspect, false);
    // Weightless, so a value's rules replace it in any order.
    if (rest.length) rules[`:where([${aspect.attribute}])`] = { [variable]: rest.join(", ") };
  }
  const elements = ["body", ...easing.map((aspect) => `[${aspect.attribute}]`)].join(", ");
  const properties = easing.map((aspect) => `var(${easesVariable(aspect.key)}, ${INERT})`).join(", ");
  return {
    ...rules,
    "@media (prefers-reduced-motion: no-preference)": {
      // Surface-motion for each of them: the shorthand gives its duration and
      // easing to the list of properties that follows it.
      [elements]: { transition: `var(${MOTION})`, "transition-property": properties },
    },
  };
}

/**
 * What the CSS can't see around an element, as instructions, from the aspects
 * in `keys` the element has. Browser only: the toolbar shows these in the
 * picker and adds them to the element's prompt.
 */
export function inspectElement(element: Element, keys: readonly string[] = aspects.map((aspect) => aspect.key)): string[] {
  return aspects.flatMap((aspect) => (aspect.inspect && keys.includes(aspect.key) ? aspect.inspect(element) : []));
}

/** What an element is without the aspect's attribute, where it sits, or null where only what's around it says. Browser only, like `inspectElement`. */
export function defaultOf(aspect: Aspect, element?: Element | null): string | null {
  if (aspect.defaultValue === undefined) return null;
  return !element || !aspect.defaultHolds || aspect.defaultHolds(element) ? aspect.defaultValue : null;
}

// -----------------------------------------------------------------------------
// Agent prompts
// -----------------------------------------------------------------------------

/** A color as Tailwind's classes name one: its palette, black and white, the current color, or an arbitrary color. */
const TAILWIND_COLOR = String.raw`(?:inherit|current|transparent|black|white|(?:slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+|\[(?:#|(?:rgba?|hsla?|oklch|oklab|lab|lch|color|color-mix)\()[^\]]*\])(?:\/\S+)?`;

/** The property a Tailwind class paints, by its utility: `bg-indigo-600` background-color, `ring-2` box-shadow, `rounded-lg` border-radius. */
const PAINTS: readonly (readonly [RegExp, string])[] = [
  [new RegExp(`^bg-${TAILWIND_COLOR}$`), "background-color"],
  [new RegExp(`^text-${TAILWIND_COLOR}$`), "color"],
  [new RegExp(`^border(?:-[xytrblse]|-b[se])?-${TAILWIND_COLOR}$`), "border-color"],
  [new RegExp(`^accent-${TAILWIND_COLOR}$`), "accent-color"],
  [/^(?:inset-)?(?:shadow|ring)(?:-\S+)?$|^ring-offset-\S+$/, "box-shadow"],
  [/^rounded(?:-\S+)?$/, "border-radius"],
  [/^backdrop-\S+$/, "backdrop-filter"],
];

/**
 * Tailwind's transitions of paint, with what they ease (null: everything). A
 * transition class sets what eases on its element, so on an element whose
 * attribute eases some of that, one of them would take the easing surfacent
 * gives it (surface-motion) away.
 */
const PAINT_TRANSITIONS: readonly (readonly [RegExp, readonly string[] | null])[] = [
  [/^transition(?:-all)?$/, null],
  [/^transition-colors$/, ["color", "background-color", "border-color", "outline-color", "text-decoration-color", "fill", "stroke"]],
  [/^transition-shadow$/, ["box-shadow"]],
];

/** The transitions of a transform and of opacity, each with the classes that change what it eases. */
const ANIMATED_TRANSITIONS: readonly (readonly [RegExp, RegExp])[] = [
  [/^transition-transform$/, /^-?(?:translate|scale|rotate|skew)(?:-|$)|^transform(?:-|$)/],
  [/^transition-opacity$/, /^opacity-/],
];

/** An arbitrary transition: its properties (`transition-[width,background-color]`), or a variable's, which can't be read. */
const ARBITRARY_TRANSITION = /^transition-(?:\[(.+)\]|\(.+\))$/;

/** Classes that time a transition. */
const TIMING = /^(?:duration|ease|delay)-\S+$/;

/** A class's utility, without its variants and `!` (`hover:bg-indigo-700` is `bg-indigo-700`), and whether it applies only under reduced motion. */
function readClass(name: string): { utility: string; reduced: boolean } {
  const variants = splitVariants(name);
  return { utility: variants.pop()!.replace(/^!|!$/g, ""), reduced: variants.includes("motion-reduce") };
}

/**
 * Whether an aspect's attribute owns a class on its element: the classes it
 * replaces (its `find`), and any class that paints what it paints (its
 * `eases`), whatever the color: a brand fill on a surface does nothing there,
 * nor a text color on a role.
 */
function owns(aspect: Aspect, name: string): boolean {
  if (aspect.agent.find && new RegExp(aspect.agent.find).test(name)) return true;
  const { utility } = readClass(name);
  const painted = PAINTS.find(([pattern]) => pattern.test(utility))?.[1];
  return painted !== undefined && aspect.eases.includes(painted);
}

/**
 * The transition classes the aspects in `set` take over on an element with
 * `names`, when one of them eases its paint, and those that stay though they
 * replace their easing. What applies only under reduced motion is left alone:
 * nothing eases there anyway.
 *
 * - A transition of what the attributes paint goes (`transition` and
 *   `transition-all` always; an arbitrary one when it eases only that), and so
 *   do the classes that only time transitions (`duration-*`, `ease-*`,
 *   `delay-*`). One of paint they don't take over stays with the classes
 *   that paint it (`transition-colors` where data-corner is set but none of
 *   data-surface, data-color and data-text).
 * - A transition of a transform or of opacity stays for what the element
 *   animates, with the timing classes, unless every class that changes what it
 *   eases is one the change removes (a press's `active:scale-95`, which a move
 *   replaces). Any other arbitrary transition, and `transition-none`, stays.
 */
function transitionsOf(set: readonly Aspect[], names: readonly string[]): { owned: Set<string>; kept: string[] } {
  const owned = new Set<string>();
  const kept: string[] = [];
  const eased = new Set(set.flatMap((aspect) => aspect.eases));
  if (!eased.size) return { owned, kept };
  const read = names.map((name) => ({ name, ...readClass(name) })).filter((entry) => !entry.reduced);
  // Whether a transition that stays eases something, which the timing classes then time.
  let timed = false;
  const stays = (name: string) => {
    kept.push(name);
    timed = true;
  };
  for (const { name, utility } of read) {
    // One an attribute replaces by its own rule is listed already (`transition-[box-shadow]`, by the surface's).
    if (set.some((aspect) => owns(aspect, name))) continue;
    if (utility === "transition-none") {
      kept.push(name);
      continue;
    }
    const paint = PAINT_TRANSITIONS.find(([pattern]) => pattern.test(utility));
    const arbitrary = ARBITRARY_TRANSITION.exec(utility);
    if (paint || arbitrary) {
      // What it eases: Tailwind's list, everything (null), or the arbitrary one's, written as in CSS (`_` for a space).
      const properties = paint ? paint[1] : arbitrary![1]?.split(",").map((property) => property.replaceAll("_", " ").trim());
      const takes = paint ? !properties || properties.some((property) => eased.has(property)) : !!properties?.every((property) => eased.has(property));
      if (takes) owned.add(name);
      else stays(name);
      continue;
    }
    const animated = ANIMATED_TRANSITIONS.find(([pattern]) => pattern.test(utility));
    if (!animated) continue;
    const changing = read.filter((entry) => animated[1].test(entry.utility));
    if (changing.length && changing.every((entry) => set.some((aspect) => owns(aspect, entry.name)))) owned.add(name);
    else stays(name);
  }
  if (!timed) for (const { name, utility } of read) if (TIMING.test(utility)) owned.add(name);
  return { owned, kept };
}

/**
 * One short instruction per aspect change on an element: the exact attribute,
 * and, given the element's classes, the ones the aspect now owns there, each
 * under the first attribute that owns it. A transition class that stays (a
 * transform's) gets a line of its own: while it's there, the attributes'
 * changes don't ease. The values' meaning is left to the guide, which an
 * agent reads when it needs it.
 */
export function describeChanges(changes: AspectChanges, classes = ""): string[] {
  const names = classes.split(/\s+/).filter(Boolean);
  const set = aspects.filter((aspect) => aspect.key in changes && changes[aspect.key] != null);
  const transitions = transitionsOf(set, names);
  const lines: string[] = [];
  const listed = new Set<string>();
  for (const aspect of aspects) {
    if (!(aspect.key in changes)) continue;
    const value = changes[aspect.key];
    if (value == null) {
      lines.push(`Remove ${aspect.attribute}.`);
      continue;
    }
    // The transitions an attribute takes over go under the first one that eases its paint.
    const eases = aspect.eases.length > 0;
    const owned = names.filter((name) => !listed.has(name) && (owns(aspect, name) || (eases && transitions.owned.has(name))));
    for (const name of owned) listed.add(name);
    lines.push(`Set ${aspect.attribute}="${value}"${owned.length ? ` and remove ${owned.map((name) => `\`${name}\``).join(" ")}` : ""}.`);
  }
  const { kept } = transitions;
  if (kept.length) {
    const attributes = set.filter((aspect) => aspect.eases.length > 0).map((aspect) => aspect.attribute);
    const many = kept.length > 1;
    lines.push(
      `${list(kept.map((name) => `\`${name}\``), "and")} ${many ? "stay" : "stays"}, but while ${many ? "they're" : "it's"} there, the changes ${list(attributes, "and")} ${attributes.length > 1 ? "make" : "makes"} don't ease.`,
    );
  }
  return lines;
}

/** "a", "a or b", "a, b or c". */
function list(items: readonly string[], last: "and" | "or"): string {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} ${last} ${items[items.length - 1]}` : (items[0] ?? "");
}

/** How every attribute is written, once for all of them. */
const SYNTAX = `Every attribute is written the same way: \`data-<aspect>="<value> <prefix>:<value> …"\`.
- A value is one word. What adjusts it follows after a hyphen: \`raised-2\`, \`red-tint\`, \`caption-muted\`.
- A prefix is any Tailwind variant, stacked as in a class: \`md:\`, \`hover:\`, \`aria-selected:\`, \`aria-[current=page]:\`, \`data-[state=open]:\`, \`group-hover:\`, \`md:aria-selected:\`, and the project's own \`@custom-variant\`s; never one that styles something else (\`*:\`, \`before:\`), nor \`visited:\`. States, interaction and breakpoints go inside the attribute this way: \`data-surface="flat md:sunken aria-selected:raised hover:up"\`. Never let a condition choose the value (\`data-surface={on ? "raised" : "flat"}\`, a lint error): write the state's prefix instead.
- Each situation, at rest or behind a prefix, has one whole value: what it doesn't say goes back to the default. In \`data-surface="raised-2 aria-selected:raised"\`, selected is one step, not two. The order of the tokens doesn't matter, nor the order of a situation's prefixes; when two situations apply at once, the one Tailwind applies last wins (\`md:\` after \`aria-*:\`, \`active:\` after \`hover:\`), and stacked prefixes say it outright (\`md:aria-selected:raised\`).
- Without a value at rest, only prefixed ones, the element keeps what its context gives until one applies: what that is for each attribute is below.
- Write the attribute as a literal string, or pass one through a prop: a value assembled in code (\`\${bp}:raised\`) gets no CSS, like a Tailwind class put together.
- The attribute wins: on its element, the properties it owns (listed for each attribute) ignore classes, whatever their variant, even with \`!important\`. Remove the classes it replaces; everything else (layout, spacing, opacity, fonts) stays in classes.
`;

/** Where a suffix goes: "after raised or sunken (`raised-2`)", "after any value but neutral, or alone". */
function suffixPlace(aspect: Aspect, suffix: string): string {
  const group = aspect.suffixGroups.find((entry) => entry.values.includes(suffix));
  const values = aspect.values.map((option) => option.value);
  const takers = values.filter((value) => !group || groupApplies(group, value));
  const left = values.filter((value) => !takers.includes(value));
  const after = !left.length ? "after any value" : left.length < takers.length ? `after any value but ${list(left, "and")}` : `after ${list(takers, "or")}`;
  const alone = aspect.suffixesAlone && (!group || groupApplies(group, null));
  const examples = [`${takers[0]}-${suffix}`, ...(alone ? [suffix] : [])].map((word) => `\`${word}\``).join(", ");
  return `${after}${alone ? " or alone" : ""} (${examples})`;
}

/**
 * Explains the attribute system once, at the top of a prompt: how every
 * attribute is written, what each aspect is and why it exists, and what each
 * value, suffix and move means and when it fits. Defaults to every aspect.
 */
export function agentGuide(keys: readonly string[] = aspects.map((aspect) => aspect.key)): string {
  const used = aspects.filter((aspect) => keys.includes(aspect.key));
  if (!used.length) return "";
  let guide = `This UI is styled by intent: data attributes say what an element is, and the Tailwind plugin \`${PACKAGE.plugin}\` derives the CSS from global settings in its \`@plugin\` block, relative to where the element sits. Edit the JSX/HTML source, not the generated CSS.\n\n${SYNTAX}`;
  for (const aspect of used) {
    guide += `\n**${aspect.attribute}** — ${aspect.description}\nWhy it exists: ${aspect.why}\n`;
    for (const option of aspect.values) {
      const fallback = option.value === aspect.defaultValue ? ` (the default: what an element is without the attribute${aspect.defaultHolds ? ", unless what it sits on makes it part of itself" : ""})` : "";
      guide += `- \`${option.value}\`${fallback}: ${option.description} When: ${option.when}\n`;
    }
    for (const option of aspect.suffixes) {
      guide += `- \`-${option.value}\`, ${suffixPlace(aspect, option.value)}: ${option.description} When: ${option.when}\n`;
    }
    const { moves } = aspect;
    if (moves) {
      const first = moves.values[0]?.value ?? "";
      for (const option of moves.values) {
        const preset = moves.presets.find((entry) => entry.token.endsWith(`:${option.value}`))?.token ?? `hover:${option.value}`;
        guide += `- \`${option.value}\`, a move, only after a prefix (\`${preset}\`): ${option.description} When: ${option.when}\n`;
      }
      for (const option of moves.suffixes) {
        guide += `- \`-${option.value}\` after a move (\`${first}-${option.value}\`): ${option.description} When: ${option.when}\n`;
      }
      guide += `- \`/<share>\` after a move (\`${first}${moves.suffixes[0] ? `-${moves.suffixes[0].value}` : ""}/50\`): the share of its distance it travels, 0 to 100. Without one, ${moves.share}%, the same for every element.\n`;
    }
    guide += `- With only prefixed values: ${aspect.restDefault ? `\`${aspect.restDefault}\` until one applies` : "what its context gives until one applies"}.\n`;
    for (const note of aspect.agent.notes ?? []) guide += `- ${note}\n`;
  }
  return guide;
}

/** Everything an agent needs to suggest intents for a page: the philosophy, every aspect, and how to answer. */
export function suggestGuide(): string {
  return `${PHILOSOPHY_TEXT}\n${agentGuide()}\n${howToSuggest()}`;
}

/**
 * Why an intent can't be set, or null when it can: an aspect's key and the
 * attribute's whole value, prefixed tokens included (null removes it). The
 * first error the attribute shows by itself; warnings (a prefix that repeats
 * the value at rest) don't block it.
 */
export function intentError(key: string, value: string | null): string | null {
  const aspect = getAspect(key);
  if (!aspect) return `Unknown aspect "${key}". Aspects: ${aspects.map((entry) => entry.key).join(", ")}.`;
  if (value === null) return null;
  if (!value.trim()) return `${aspect.attribute} needs a value, like "${aspect.values[0]?.value}"; null removes it.`;
  // A word the app could have named: its `@plugin` block isn't known here, so
  // only a slip away from a value that's always there is an error.
  const named = (token: string) => {
    const word = splitVariants(token).pop()!;
    return canName(aspect, word) && !closestWord(aspect, word);
  };
  const { problems } = parseAttribute(aspect, value);
  return problems.find((problem) => problem.severity === "error" && !(problem.code === "unknown-value" && named(problem.token)))?.message ?? null;
}

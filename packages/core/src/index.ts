import color from "./aspects/color.ts";
import corner from "./aspects/corner.ts";
import density from "./aspects/density.ts";
import response from "./aspects/response.ts";
import surface from "./aspects/surface.ts";
import text from "./aspects/text.ts";
import { howToSuggest, PHILOSOPHY as PHILOSOPHY_TEXT } from "./philosophy.ts";
import type {
  Aspect,
  AspectChanges,
  AspectCssContext,
  AspectSetting,
  CssRules,
  ModifierGroup,
  PluginOptions,
  RegisteredColorField,
  RegisteredRangeField,
  RegisteredSetting,
  SettingValues,
} from "./types.ts";

export type * from "./types.ts";
export { defineAspect } from "./define.ts";
export { nestingChain, property } from "./chain.ts";
export { DARK_SELECTOR, DIMMER, GROUND, LIGHT_FILL_L } from "./theme.ts";

/**
 * The layers of the tool, in the order they appear in the UI and in prompts.
 * Each is one file in ./aspects.
 */
export const aspects: readonly Aspect[] = Object.freeze([surface, color, response, corner, density, text]);

/** How an app installs surfacent and names its Tailwind plugin. */
export const PACKAGE = { name: "surfacent", install: "bun add -d surfacent", plugin: "surfacent/tailwind" } as const;

export { migrationPrompt } from "./migration.ts";
export type { MigrationElement } from "./migration.ts";
export { PHILOSOPHY } from "./philosophy.ts";

export function getAspect(key: string): Aspect | undefined {
  return aspects.find((aspect) => aspect.key === key);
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

/** The classes aspects add for states and breakpoints (surface-raised, color-accent…): each name with its aspect's key. */
export const intentClasses: ReadonlyMap<string, string> = new Map(
  aspects.flatMap((aspect) => Object.keys(aspect.classes?.(cssContext(aspect)) ?? {}).map((name) => [name, aspect.key] as const)),
);

export function getSetting(key: string): RegisteredSetting | undefined {
  return settings.find((setting) => setting.key === key);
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

/** Resolves `@plugin` options into setting values: each option normalized, the default where it's missing. */
export function resolveSettings(options: PluginOptions = {}): SettingValues {
  const values: SettingValues = {};
  for (const setting of settings) values[setting.key] = normalizeSetting(setting, options[setting.key] ?? setting.default);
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

/** The attribute holds several tokens: a set of values, or a value with modifiers. */
export function tokenized(aspect: Aspect): boolean {
  return Boolean(aspect.multiple || aspect.modifiers.length);
}

/** A value or a modifier of the aspect, by its token. */
export function getOption(aspect: Aspect, token: string) {
  return aspect.values.find((option) => option.value === token) ?? aspect.modifiers.find((option) => option.value === token);
}

/** Context passed to an aspect's css functions. */
export function cssContext(aspect: Aspect, values: SettingValues = resolveSettings()): AspectCssContext {
  return {
    attribute: aspect.attribute,
    selector: `[${aspect.attribute}]`,
    is: (value) => `[${aspect.attribute}${tokenized(aspect) ? "~=" : "="}"${value}"]`,
    settings: values,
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

/** Stylesheet the toolbar injects so previews show over not-yet-removed classes. */
export function previewStylesheet(): string {
  let css = "";
  for (const aspect of aspects) {
    if (aspect.previewCss) css += toCss(aspect.previewCss(cssContext(aspect)));
  }
  return css;
}

// -----------------------------------------------------------------------------
// Agent prompts
// -----------------------------------------------------------------------------

/**
 * The tokens set on an element, in registry order: its values, then its
 * modifiers. Unknown tokens are dropped, so are modifiers that don't go with
 * the value, and of modifiers that exclude one another only the one the CSS
 * applies stays (the last).
 */
export function valueTokens(aspect: Aspect, value: string | null | undefined): string[] {
  const tokens = new Set((value ?? "").split(/\s+/).filter(Boolean));
  const kept = [...aspect.values, ...aspect.modifiers].map((option) => option.value).filter((option) => tokens.has(option));
  const main = kept.find((token) => aspect.values.some((option) => option.value === token)) ?? null;
  return kept.filter((token) => {
    const group = aspect.modifierGroups.find((entry) => entry.values.includes(token));
    return !group || (groupApplies(group, main) && kept.filter((other) => group.values.includes(other)).at(-1) === token);
  });
}

/** Whether a group's modifiers go with `value`, the element's one value. */
export function groupApplies(group: ModifierGroup, value: string | null): boolean {
  return !group.appliesTo || (value !== null && group.appliesTo.includes(value));
}

/**
 * One short instruction per aspect change on an element: the exact attribute,
 * and, given the element's classes, the ones the aspect now owns there. The
 * values' meaning is left to the guide, which an agent reads when it needs it.
 */
export function describeChanges(changes: AspectChanges, classes = ""): string[] {
  const lines: string[] = [];
  for (const aspect of aspects) {
    if (!(aspect.key in changes)) continue;
    const value = changes[aspect.key];
    if (value == null) {
      lines.push(`Remove ${aspect.attribute}.`);
      continue;
    }
    const find = aspect.agent.find ? new RegExp(aspect.agent.find) : null;
    const owned = find ? classes.split(/\s+/).filter((name) => name && find.test(name)) : [];
    lines.push(`Set ${aspect.attribute}="${value}"${owned.length ? ` and remove ${owned.map((name) => `\`${name}\``).join(" ")}` : ""}.`);
  }
  return lines;
}

/**
 * Explains the attribute system once, at the top of a prompt: what each aspect
 * is and why it exists, and what each value means and when it fits. Defaults
 * to every aspect.
 */
export function agentGuide(keys: readonly string[] = aspects.map((aspect) => aspect.key)): string {
  const used = aspects.filter((aspect) => keys.includes(aspect.key));
  if (!used.length) return "";
  let guide =
    `This UI is styled by intent: data attributes say how an element behaves, and the Tailwind plugin \`${PACKAGE.plugin}\` derives the CSS from global settings in its \`@plugin\` block. Edit the JSX/HTML source, not the generated CSS.\n`;
  for (const aspect of used) {
    guide += `\n**${aspect.attribute}** — ${aspect.description}${aspect.multiple ? " Values combine, separated by spaces." : ""}\nWhy it exists: ${aspect.why}\n`;
    for (const option of aspect.values) {
      const fallback = option.value === aspect.defaultValue ? " (the default: what an element is without the attribute)" : "";
      guide += `- \`${option.value}\`${fallback}: ${option.description} When: ${option.when}\n`;
    }
    for (const option of aspect.modifiers) {
      const where = aspect.modifiersAlone
        ? `after a value or alone (\`${aspect.values[0]?.value} ${option.value}\`, \`${option.value}\`)`
        : `after a value (\`${aspect.values[0]?.value} ${option.value}\`)`;
      guide += `- \`${option.value}\`, ${where}: ${option.description} When: ${option.when}\n`;
    }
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
 * attribute's value (null removes it). Values that combine take any mix;
 * others take one value, then modifiers, one per group at most.
 */
export function intentError(key: string, value: string | null): string | null {
  const aspect = getAspect(key);
  if (!aspect) return `Unknown aspect "${key}". Aspects: ${aspects.map((entry) => entry.key).join(", ")}.`;
  if (value === null) return null;
  const tokens = value.trim().split(/\s+/).filter(Boolean);
  const values = aspect.values.map((option) => option.value);
  const modifiers = aspect.modifiers.map((option) => option.value);
  if (!tokens.length) return `${aspect.attribute} needs a value: ${values.join(", ")}.`;
  if (aspect.multiple) {
    const unknown = tokens.filter((token) => !values.includes(token));
    return unknown.length ? `${aspect.attribute} takes any mix of ${values.join(", ")}; not ${unknown.join(", ")}.` : null;
  }
  const [first, ...rest] = tokens;
  // Modifiers alone keep the inherited value: data-text="muted".
  const alone = Boolean(aspect.modifiersAlone) && modifiers.includes(first!);
  const main = alone ? null : first!;
  if (!alone && !values.includes(first!)) {
    const then = modifiers.length ? `, then optionally ${modifiers.join(", ")}${aspect.modifiersAlone ? `, or those alone` : ""}` : "";
    return `${aspect.attribute} takes one of ${values.join(", ")}${then}; not "${first}".`;
  }
  const after = alone ? tokens : rest;
  const unknown = after.filter((token) => !modifiers.includes(token));
  if (unknown.length) return `${aspect.attribute} takes ${modifiers.length ? `the modifiers ${modifiers.join(", ")}` : "no modifiers"} after its value; not ${unknown.join(", ")}.`;
  for (const group of aspect.modifierGroups) {
    const picked = after.filter((token) => group.values.includes(token));
    if (picked.length > 1) return `${aspect.attribute}: ${picked.join(" and ")} exclude one another (${group.label}).`;
    if (picked.length && !groupApplies(group, main)) {
      return `${aspect.attribute}: ${group.label.toLowerCase()} (${picked.join(", ")}) only go with ${group.appliesTo!.join(" or ")}; not ${main ?? "alone"}.`;
    }
  }
  return null;
}

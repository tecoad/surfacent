import plugin, { type PluginAPI } from "tailwindcss/plugin";
import { aspects, cssContext, isStrict, resolveSettings, settingsToVars, STRICT, strictTheme } from "./index.ts";
import type { PluginOptions } from "./types.ts";

type UtilityValues = NonNullable<NonNullable<Parameters<PluginAPI["matchUtilities"]>[1]>["values"]>;

/**
 * Values of a hooked spacing utility, resolved like Tailwind's own: bare
 * multiples of 0.25 on the spacing scale (`2.5` → `calc(var(--spacing) * 2.5)`),
 * named ones (`px`, theme tokens) from the theme, arbitrary ones as written.
 * No `type` option: with one, Tailwind matches none of the named values.
 */
function spacingValues(theme: PluginAPI["theme"]): UtilityValues {
  const named = Object.entries((theme("spacing") ?? {}) as Record<string, unknown>).filter(
    (entry): entry is [string, string] => !/^\d/.test(entry[0]) && typeof entry[1] === "string",
  );
  return Object.assign(Object.fromEntries(named), {
    __BARE_VALUE__: ({ value }: { value: string }) =>
      /^\d+(\.\d+)?$/.test(value) && Number(value) % 0.25 === 0 ? `calc(var(--spacing) * ${value})` : undefined,
  }) as UtilityValues;
}

/** Tailwind theme namespaces (`--radius-*`) by the config key that replaces them. */
const THEME_KEYS: Record<string, string> = {
  color: "colors",
  radius: "borderRadius",
  text: "fontSize",
  shadow: "boxShadow",
  "inset-shadow": "insetShadow",
};
for (const namespace of strictTheme) {
  if (!THEME_KEYS[namespace]) throw new Error(`[surfacent] Unknown Tailwind theme namespace "${namespace}" in strictTheme`);
}

/**
 * Tailwind v4 plugin. Settings are passed as `@plugin` options:
 *
 * ```css
 * @import "tailwindcss";
 * @plugin "surfacent/tailwind" {
 *   surface-ground-min: 0.17;
 *   surface-ground-max: 0.97;
 *   surface-step: 0.03;
 *   strict: 1;
 * }
 * ```
 *
 * Settings become CSS variables on :root (`--config-surface-step`), so the
 * toolbar can preview changes live before writing them back to this block.
 * `strict: 1` turns off Tailwind's scales that the aspects replace (colors,
 * radii, text sizes, shadows), so their classes can't come back.
 */
export default plugin.withOptions<PluginOptions>(
  (options = {}) =>
    ({ addBase, matchUtilities, theme }) => {
      const values = resolveSettings(options);
      addBase({ ":root": { ...settingsToVars(values), [STRICT.variable]: isStrict(options) ? "1" : "0" } });
      for (const aspect of aspects) addBase(aspect.css(cssContext(aspect, values)));

      // Each value as a class, for states and breakpoints (aria-selected:surface-raised):
      // a functional utility on the aspect's root, whose values are what follows
      // it (`raised-2`), so values with a dot work too (corner-0.5).
      for (const aspect of aspects) {
        const prefix = `${aspect.key}-`;
        const classes = Object.entries(aspect.classes?.(cssContext(aspect, values)) ?? {});
        if (!classes.length) continue;
        const rulesOf = new Map(
          classes.map(([name, rules]) => {
            if (!name.startsWith(prefix)) throw new Error(`[surfacent] Class "${name}" of "${aspect.key}" must be named ${prefix}<value>`);
            return [name.slice(prefix.length), rules] as const;
          }),
        );
        matchUtilities(
          { [aspect.key]: (value) => (rulesOf.get(value) ?? {}) as Record<string, string> },
          { values: Object.fromEntries([...rulesOf.keys()].map((value) => [value, value])) },
        );
      }

      // Classes an aspect reads (p-4 publishing its padding) keep Tailwind's
      // CSS and add the aspect's declarations.
      const spacing = spacingValues(theme);
      for (const aspect of aspects) {
        for (const [root, hook] of Object.entries(aspect.utilityHooks)) matchUtilities({ [root]: hook }, { values: spacing });
      }
    },
  // Strict: a theme key given without `extend` clears Tailwind's defaults in that namespace.
  (options = {}) => (isStrict(options) ? { theme: Object.fromEntries(strictTheme.map((namespace) => [THEME_KEYS[namespace]!, {}])) } : {}),
);

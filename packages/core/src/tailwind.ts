import plugin, { type PluginAPI } from "tailwindcss/plugin";
import {
  aspects,
  aspectsFor,
  cssContext,
  isStrict,
  namedVariable,
  resolveSettings,
  restRules,
  settingsToVars,
  STRICT,
  strictTheme,
  themePrefix,
  transitionRules,
} from "./index.ts";
import type { PluginOptions } from "./types.ts";

type UtilityValues = NonNullable<NonNullable<Parameters<PluginAPI["matchUtilities"]>[1]>["values"]>;

/**
 * Values of a hooked spacing utility, resolved like Tailwind's own: bare
 * multiples of 0.25 on the spacing scale (`2.5` → `--spacing(2.5)`, which
 * Tailwind turns into `calc(var(--spacing) * 2.5)`, or `--tw-spacing` under a
 * prefix), named ones (`px`, theme tokens) from the theme, arbitrary ones as
 * written. No `type` option: with one, Tailwind matches none of the named values.
 */
function spacingValues(theme: PluginAPI["theme"]): UtilityValues {
  const named = Object.entries((theme("spacing") ?? {}) as Record<string, unknown>).filter(
    (entry): entry is [string, string] => !/^\d/.test(entry[0]) && typeof entry[1] === "string",
  );
  return Object.assign(Object.fromEntries(named), {
    __BARE_VALUE__: ({ value }: { value: string }) => (/^\d+(\.\d+)?$/.test(value) && Number(value) % 0.25 === 0 ? `--spacing(${value})` : undefined),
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
 *   material-fog-clarity: 0.4;
 *   strict: 1;
 * }
 * ```
 *
 * Settings become CSS variables on :root (`--config-surface-step`), so the
 * toolbar can preview changes live before writing them back to this block. A
 * setting of a value the block names (`material-fog-clarity`) makes it one of
 * the attribute's words (`data-material="fog"`).
 * `strict: 1` turns off Tailwind's scales that the aspects replace (colors,
 * radii, text sizes, shadows), so their classes can't come back. `prefix: tw`
 * repeats the import's `prefix(tw)`, which a plugin can't see, so density
 * rescales Tailwind's scale under the name Tailwind gives it (`--tw-spacing`).
 *
 * It adds no classes. Each aspect's CSS comes in registry order, its own rules
 * first and then every word at rest (`[data-surface~="raised-2"]`), so a value
 * overrides the defaults it shares a selector weight with; then one transition
 * reading what each of an element's attributes eases there, so it eases what
 * they paint and nothing its classes change. Prefixed tokens (`hover:up`) get
 * their CSS from the build, after all of these.
 */
export default plugin.withOptions<PluginOptions>(
  (options = {}) =>
    ({ addBase, matchUtilities, theme }) => {
      const values = resolveSettings(options);
      const prefix = themePrefix(options);
      const own = aspectsFor(options);
      // The options that name values, for the toolbar, which reads the page's CSS and not the block.
      const named = own.flatMap((aspect, index) => {
        const added = aspect.settings.slice(aspects[index]!.settings.length).map((setting) => setting.key);
        return added.length ? [[namedVariable(aspect), added.join(" ")]] : [];
      });
      addBase({ ":root": { ...settingsToVars(values), [STRICT.variable]: isStrict(options) ? "1" : "0", ...Object.fromEntries(named) } });
      for (const aspect of own) {
        const context = cssContext(aspect, values, prefix);
        addBase(aspect.css(context));
        addBase(restRules(aspect, context));
      }
      addBase(transitionRules());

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

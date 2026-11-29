// Prints the CSS the Tailwind plugin adds with the default settings: `npm run css`.
// The settings on :root, then each aspect's own CSS and every word at rest
// (`[data-surface~="raised-2"]`), in the order the plugin adds them to
// `@layer base`, then the transition with what every aspect eases. Prefixed
// tokens (`hover:up`) come from the build, after these.
// Tailwind resolves the `--theme(…)` calls in it to its own variables.
import { aspects, cssContext, resolveSettings, restRules, settingsToVars, STRICT, toCss, transitionRules } from "../src/index.ts";

const values = resolveSettings();
let css = toCss({ ":root": { ...settingsToVars(values), [STRICT.variable]: "0" } });
for (const aspect of aspects) {
  const context = cssContext(aspect, values);
  css += `\n/* ${aspect.label} */\n${toCss(aspect.css(context))}`;
  css += `\n/* ${aspect.label}: every word at rest */\n${toCss(restRules(aspect, context))}`;
}
css += `\n/* Easing */\n${toCss(transitionRules())}`;
process.stdout.write(css);

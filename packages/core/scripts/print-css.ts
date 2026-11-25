// Prints the CSS every aspect generates with default settings: `npm run css`.
import { aspects, cssContext, resolveSettings, settingsToVars, toCss } from "../src/index.ts";

const values = resolveSettings();
let css = toCss({ ":root": settingsToVars(values) });
for (const aspect of aspects) {
  css += `\n/* ${aspect.label} */\n`;
  css += toCss(aspect.css(cssContext(aspect, values)));
}
process.stdout.write(css);

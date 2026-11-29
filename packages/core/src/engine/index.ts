// surfacent's build engine, for Node (the Vite plugin, `surfacent lint`):
// Tailwind compiles the prefixes, the code is read for tokens and attributes
// where the project's CSS says (`@source`, `source()`), and each token found
// gets its CSS. The toolbar never imports this: the browser has
// `parseAttribute` from surfacent-core, which needs no Tailwind.

export { generate } from "./generate.ts";
export { formatDiagnostic, lintProject, lintSource } from "./lint.ts";
export type { Diagnostic } from "./lint.ts";
export { extractAttributes, extractTokens, findPluginCss, listFiles, sourceFilter, sourceFolders } from "./scan.ts";
export type { FoundAttribute, FoundToken, Sources } from "./scan.ts";
export { defaultEngine, loadEngine, PLUGIN_BLOCK, pluginOptions } from "./variants.ts";
export type { Engine, Resolvers } from "./variants.ts";

// The published package, built from the workspaces' sources: the toolbar for
// the browser (its stylesheets compiled in, React left to the app), what draws
// the glass that bends, for the browser too, and the Tailwind plugin, the Vite
// plugin and the CLI for Node. Only the MCP SDK and
// zod stay dependencies; everything else is bundled, but for the app's own
// Tailwind: the engine compiles variants with its @tailwindcss/node.

import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "esbuild";
import { defineConfig } from "tsup";
import { compileScss, compileUiCss, UI_MODULE } from "../tool/styles.ts";

const { version } = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

/** The toolbar's .scss modules and its Tailwind UI stylesheet, as the demo's dev plugin compiles them. */
const toolbarStyles = (): Plugin => ({
  name: "surfacent-styles",
  setup(build) {
    build.onResolve({ filter: /^virtual:surfacent-ui-css$/ }, () => ({ path: UI_MODULE, namespace: "surfacent-ui-css" }));
    build.onLoad({ filter: /.*/, namespace: "surfacent-ui-css" }, async () => ({ contents: (await compileUiCss(true)).code, loader: "js" }));
    build.onLoad({ filter: /\.scss$/ }, async (args) => ({ contents: (await compileScss(args.path)).code, loader: "js" }));
  },
});

/**
 * React for the CommonJS modules bundled into the toolbar (Base UI's
 * use-sync-external-store): their `require("react")` gets an ES module that
 * re-exports the app's React, since an ES bundle can't require it.
 */
const reactForCommonJs = (): Plugin => ({
  name: "react-for-commonjs",
  setup(build) {
    build.onLoad({ filter: /[\\/]use-sync-external-store[\\/].*\.js$/ }, async (args) => ({
      contents: (await fs.promises.readFile(args.path, "utf8")).replaceAll('require("react")', 'require("virtual:react-esm")'),
      loader: "js",
      resolveDir: path.dirname(args.path),
    }));
    build.onResolve({ filter: /^virtual:react-esm$/ }, () => ({ path: "react", namespace: "react-esm" }));
    build.onLoad({ filter: /.*/, namespace: "react-esm" }, () => ({ contents: 'export * from "react";', loader: "js", resolveDir: "." }));
  },
});

export default defineConfig([
  {
    entry: { index: "src/index.ts" },
    format: ["esm"],
    platform: "browser",
    target: "es2022",
    dts: true,
    clean: false,
    external: ["react", "react-dom", "react/jsx-runtime"],
    noExternal: [/^(?!react($|\/)|react-dom($|\/)).*/],
    esbuildPlugins: [reactForCommonJs(), toolbarStyles()],
    define: { __VERSION__: JSON.stringify(version) },
    banner: { js: '"use client";' },
  },
  {
    // The engine is a chunk of its own, which this loads once a sheet bends.
    entry: { material: "../material/src/index.ts" },
    format: ["esm"],
    platform: "browser",
    target: "es2022",
    dts: true,
    clean: false,
    splitting: true,
    noExternal: [/^surfacent-/],
  },
  {
    entry: {
      tailwind: "../core/src/tailwind.ts",
      vite: "../tool/vite.ts",
      cli: "../mcp/src/cli.ts",
    },
    format: ["esm"],
    platform: "node",
    target: "node20",
    // The Tailwind plugin is loaded by `@plugin` in CSS: only the Vite plugin needs types.
    dts: { entry: { vite: "../tool/vite.ts" } },
    clean: false,
    external: ["tailwindcss", "@tailwindcss/node", "vite", "@modelcontextprotocol/sdk", "zod"],
    noExternal: [/^surfacent-/],
  },
]);

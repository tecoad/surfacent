// API-DRAFT.md, "Ferramentas e ambiente" › "Tamanho do CSS". The draft asked
// that, without prefixes, the CSS weigh what it did before the attributes took
// them: 58,078 B minified and 4,702 B gzip (commit e3b675d). The user accepted
// that it grows past that for what came with them: per-element easing, the ink
// worked out from the fill painted on every frame, every color inside sRGB; and
// later for the light: its direction, every shadow layer offset away from it,
// a cast shadow in five layers as Beautiful Shadows layers it, and a recess's
// shade following the same distance; and later for speed: the ink, the edge
// and what they're found from registered, so a setting changed live restyles
// a page in half the time instead of copying their formulas into every
// element (the edge alone into every element's border color).
// This keeps it from growing further unnoticed: the plugin's part of a build
// with no classes (Tailwind alone subtracted), minified as a production build
// minifies it, against the budget below.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { compile, optimize } from "@tailwindcss/node";

const repo = fileURLToPath(new URL("../../..", import.meta.url));
const plugin = path.join(repo, "packages/core/src/tailwind.ts");

/**
 * The plugin's CSS at default settings, minified and gzipped at level 9, a
 * little above what it weighs now (61,121 B and 7,049 B). Each word at rest has
 * CSS; prefixed tokens add only their own rules, from the build. Raise it on
 * purpose, with the reason, when new behavior needs the bytes: `--config-paint`
 * took 589 B (60 gzipped), every position's numbers following it.
 */
const BUDGET = { minified: 61_200, gzip: 7_100 };

async function build(source: string): Promise<string> {
  const compiler = await compile(source, { base: repo, onDependency: () => {} });
  return optimize(compiler.build([]), { minify: true }).code;
}

const gzip = (css: string) => zlib.gzipSync(css, { level: 9 }).length;

test("without prefixes, the plugin's CSS stays within its budget", async () => {
  const alone = await build('@import "tailwindcss";\n');
  const withPlugin = await build(`@import "tailwindcss";\n@plugin "${plugin}";\n`);
  const minified = Buffer.byteLength(withPlugin) - Buffer.byteLength(alone);
  const compressed = gzip(withPlugin) - gzip(alone);
  assert.ok(minified <= BUDGET.minified, `minified: ${minified} B, budget ${BUDGET.minified} B`);
  assert.ok(compressed <= BUDGET.gzip, `gzip: ${compressed} B, budget ${BUDGET.gzip} B`);
});

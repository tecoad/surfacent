// The size of the plugin's CSS. The goal was that, without prefixes, it weigh
// what it did before the attributes took them: 58,078 B minified and 4,702 B
// gzip (commit e3b675d). The user accepted that it grows past that for what came with them: per-element easing, the ink
// worked out from the fill painted on every frame, every color inside sRGB; and
// later for the light: its direction, every shadow layer offset away from it,
// a cast shadow in five layers as Beautiful Shadows layers it, and a recess's
// shade following the same distance; and later for speed: the ink, the edge
// and what they're found from registered, so a setting changed live restyles
// a page in half the time instead of copying their formulas into every
// element (the edge alone into every element's border color); and later for
// glass: how much of a surface light goes through, the tone everything on it is
// found for, where it lands and on every frame, and the layer it's painted on.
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
 * little above what it weighs now (79,967 B and 9,192 B). Each word at rest has
 * CSS; prefixed tokens add only their own rules, from the build. Raise it on
 * purpose, with the reason, when new behavior needs the bytes: `--config-paint`
 * took 589 B (60 gzipped), every position's numbers following it,
 * materials 11,063 B (1,419 gzipped), liquid, a second one with its three
 * settings, 326 B (38 gzipped), and how light and how dark a solid color gets,
 * so its text never changes side, 1,398 B (161 gzipped), and glass as clear as
 * Apple's, whose text keeps two thirds of its contrast and its own side,
 * 3,113 B (350 gzipped), and every number left whose formula was copied into
 * what reads it registered, which restyles a page in a third less time,
 * 2,435 B (136 gzipped), and a region's own theme, whose ground is worked out
 * again there, 511 B (39 gzipped).
 */
const BUDGET = { minified: 80_000, gzip: 9_220 };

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

// `surfacent lint [root]`: every data-* attribute under the root, checked as
// the Vite plugin checks them while you work. It fails (exit 1) on an error,
// for CI; the dev server and `vite build` only warn.

import fs from "node:fs";
import path from "node:path";
import { defaultEngine, findPluginCss, formatDiagnostic, lintProject, loadEngine } from "surfacent-core/engine";
import type { Engine } from "surfacent-core/engine";

/** Prints each problem (stdout) and a summary (stderr), and returns the exit code: 1 when there's an error. */
export async function lint(folder: string): Promise<number> {
  const note = (line: string) => process.stderr.write(`surfacent lint: ${line}\n`);
  const root = path.resolve(folder);
  if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
    note(`${folder} isn't a folder.`);
    return 1;
  }
  // Prefixes are checked against the variants of every CSS file that loads surfacent's plugin: one any of them knows is the project's.
  const files = findPluginCss(root);
  let engines: Engine[];
  try {
    engines = files.length ? await Promise.all(files.map((file) => loadEngine(file))) : [await defaultEngine(root)];
  } catch (error) {
    note(`couldn't load Tailwind from ${files.join(", ") || root} (${error instanceof Error ? error.message : String(error)}). It needs tailwindcss and @tailwindcss/node installed.`);
    return 1;
  }
  if (!files.length) note(`no CSS under ${folder} loads surfacent's @plugin, so prefixes are checked against Tailwind's own variants only, and unknown ones are warnings.`);
  for (const engine of engines) {
    if (!engine.file) continue;
    const css = path.relative(process.cwd(), engine.file);
    if (engine.error) note(`${css} didn't load whole (${engine.error}), so unknown prefixes are warnings.`);
    for (const warning of engine.warnings) note(`${css}: ${warning}`);
  }

  const diagnostics = lintProject({ root, engines });
  for (const diagnostic of diagnostics) process.stdout.write(`${formatDiagnostic(diagnostic)}\n`);
  const errors = diagnostics.filter((diagnostic) => diagnostic.severity === "error").length;
  const warnings = diagnostics.length - errors;
  const count = (number: number, word: string) => `${number} ${word}${number === 1 ? "" : "s"}`;
  const problemFiles = new Set(diagnostics.map((diagnostic) => diagnostic.file)).size;
  note(diagnostics.length ? `${count(errors, "error")} and ${count(warnings, "warning")} in ${count(problemFiles, "file")}.` : "no problems.");
  // A pipe may still hold the output: let it through before the process exits.
  await new Promise<void>((resolve) => process.stdout.write("", () => resolve()));
  return errors ? 1 : 0;
}

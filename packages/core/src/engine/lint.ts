import fs from "node:fs";
import path from "node:path";
import { withNamed } from "../names.ts";
import { parseAttribute } from "../syntax.ts";
import type { Problem, ProblemCode, Token } from "../syntax.ts";
import type { Aspect } from "../types.ts";
import { extractAttributes, listFiles } from "./scan.ts";
import type { FoundAttribute } from "./scan.ts";
import type { Engine } from "./variants.ts";

/** A problem in a file, where its attribute is. */
export interface Diagnostic {
  file: string;
  /** From 1. */
  line: number;
  column: number;
  severity: "error" | "warning";
  code: ProblemCode;
  message: string;
}

/** Files that hold markup or code: docs (.md) and data (.json) hold examples, not attributes. */
const LINTED = new Set(
  "html htm xhtml vue svelte astro jsx tsx js ts mjs cjs mts cts mdx php erb ejs hbs handlebars njk liquid twig pug svg cshtml razor templ heex eex leex slim haml jinja jinja2 j2".split(
    " ",
  ),
);

/**
 * What's wrong with each data-<aspect> attribute of a file: what the
 * attribute shows by itself (`parseAttribute`), what only the engines know
 * (an unknown prefix, one that styles something else), and a value that code
 * picks or puts together. `engines` are those of every CSS file that loads
 * surfacent's plugin: a prefix any of them knows is the project's, and so is
 * a value any of them names (`material-ice-blur`). Without engines, prefixes
 * go unchecked. A token's problem is placed where the token
 * is written; the value's own (a condition, tokens put together), where the
 * attribute is.
 */
export function lintSource(engines: readonly Engine[], file: string, content: string): Diagnostic[] {
  if (!LINTED.has(path.extname(file).slice(1).toLowerCase())) return [];
  const diagnostics: Diagnostic[] = [];
  const own = namedByAny(engines);
  for (const attribute of extractAttributes(content, file)) {
    const aspect = own.get(attribute.aspect.key) ?? attribute.aspect;
    const report = ({ code, severity, message }: Omit<Problem, "token">, { line, column }: { line: number; column: number } = attribute) =>
      diagnostics.push({ file, line, column, severity, code, message });
    if (attribute.kind === "conditional") report({ code: "conditional", severity: "error", message: conditional(attribute) });
    if (attribute.kind === "dynamic") report({ code: "dynamic", severity: "warning", message: dynamic(attribute) });
    for (const [index, literal] of attribute.literals.entries()) {
      const at = (token: string) => attribute.positions[index]?.find((position) => position.token === token) ?? attribute;
      const { tokens, problems } = parseAttribute(aspect, literal);
      for (const problem of problems) report(problem, at(problem.token));
      for (const token of tokens) {
        const problem = prefixProblem(engines, aspect, token);
        if (problem) report(problem, at(token.raw));
      }
    }
  }
  return diagnostics.sort((a, b) => a.line - b.line || a.column - b.column);
}

/** The aspects whose values an app names, by key, with those any of its CSS files names. */
function namedByAny(engines: readonly Engine[]): Map<string, Aspect> {
  const found = new Map<string, Aspect>();
  for (const aspect of engines.flatMap((engine) => engine.aspects.filter((entry) => entry.named))) {
    found.set(aspect.key, withNamed(found.get(aspect.key) ?? aspect, aspect.settings.map((setting) => setting.key)));
  }
  return found;
}

/** `lintSource` for every file `listFiles` finds where the engines' CSS says (`@source`, `source()`), from `root` by default. */
export function lintProject({ root, engines }: { root: string; engines: readonly Engine[] }): Diagnostic[] {
  const files = new Set(engines.length ? engines.flatMap((engine) => listFiles(root, engine.sources)) : listFiles(root));
  return [...files].sort().flatMap((file) => {
    try {
      return lintSource(engines, file, fs.readFileSync(file, "utf8"));
    } catch {
      return [];
    }
  });
}

/**
 * What's wrong with a token's prefix in the project: nothing when any of its
 * CSS files knows it. Else what tells the most: a variant one of them knows
 * and the attribute can't use, then an unknown one that a CSS which didn't
 * load whole may still define (a warning), then the first engine's error.
 */
function prefixProblem(engines: readonly Engine[], aspect: Aspect, token: Token): Problem | null {
  const weight = (problem: Problem) => (problem.code !== "unknown-prefix" ? 2 : problem.severity === "warning" ? 1 : 0);
  let found: Problem | null = null;
  for (const engine of engines) {
    const problem = engine.checkPrefix(aspect, token);
    if (!problem) return null;
    if (!found || weight(problem) > weight(found)) found = problem;
  }
  return found;
}

/** `src/App.tsx:12:5  error    data-surface: …`, the file relative to `root` when it's inside. */
export function formatDiagnostic(diagnostic: Diagnostic, root = process.cwd()): string {
  const relative = path.relative(root, diagnostic.file);
  const file = relative && !relative.startsWith("..") && !path.isAbsolute(relative) ? relative : diagnostic.file;
  return `${file}:${diagnostic.line}:${diagnostic.column}  ${diagnostic.severity.padEnd(7)}  ${diagnostic.message}`;
}

/** For a value a condition picks: the same with the state as a prefix, made of the two values when each is one word. */
function conditional({ aspect, literals }: FoundAttribute): string {
  const [chosen, otherwise] = literals.map((literal) => literal.trim());
  const word = (value: string | undefined) =>
    !value || (!/\s/.test(value) && parseAttribute(aspect, value).tokens.some((token) => !token.prefix && token.value.part === "value"));
  const example =
    chosen && literals.length <= 2 && chosen !== otherwise && word(chosen) && word(otherwise)
      ? [otherwise, `aria-pressed:${chosen}`].filter(Boolean).join(" ")
      : "<value> aria-pressed:<value>";
  return `${aspect.attribute}: a condition picks the value; write the state as a prefix instead, like ${aspect.attribute}="${example}".`;
}

/** For tokens put together in code, which no build can see whole. */
function dynamic({ aspect, raw }: FoundAttribute): string {
  const shown = raw.length > 40 ? `${raw.slice(0, 39)}…` : raw;
  return `${aspect.attribute}: tokens put together in code (${shown}) get no CSS, like Tailwind classes built from parts: write each token whole.`;
}

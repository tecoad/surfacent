import fs from "node:fs";
import path from "node:path";
import type * as TailwindNode from "@tailwindcss/node";
import { aspectsFor, cssContext, PREFIX, resolveSettings } from "../index.ts";
import { parseAttribute } from "../syntax.ts";
import type { Problem, Token } from "../syntax.ts";
import type { Aspect, CssRules, SettingValues } from "../types.ts";
import type { Sources } from "./scan.ts";

// Prefixes are Tailwind's variants, so Tailwind compiles them: the design
// system of the project's CSS (its variants, its @custom-variant, its plugins)
// turns a probe class behind the prefix into CSS, and the probe's selector and
// at-rules become the conditions of the token's own rule. The same CSS says
// where the tokens are (`@source`, `source()`). Node only: the toolbar never
// imports this.

type DesignSystem = Awaited<ReturnType<typeof TailwindNode.__unstable__loadDesignSystem>>;

/**
 * The surfacent `@plugin` of a CSS file, with its options block (group 3: `{…}`
 * or `;`). Apps write `@plugin "surfacent/tailwind"`; where aspects are
 * developed it's a relative path, to core/src/tailwind.ts here or to
 * surfacent/dist/tailwind.js in an app linked to a local build.
 */
export const PLUGIN_BLOCK = /(@plugin\s+(["'])[^"']*(?:surfacent\/tailwind|surfacent\/dist\/tailwind\.js|core\/src\/tailwind\.ts)\2\s*)(\{[^}]*\}|;)/;

/** The options written in a CSS file's surfacent `@plugin` block (`{ "surface-step": "0.03" }`), or null without one. */
export function pluginOptions(source: string): Record<string, string> | null {
  const block = source.match(PLUGIN_BLOCK)?.[3];
  if (block === undefined) return null;
  const options: Record<string, string> = {};
  if (block === ";") return options;
  for (const declaration of block.slice(1, -1).replace(/\/\*[\s\S]*?\*\//g, "").split(";")) {
    const match = declaration.match(/^\s*([\w-]+)\s*:\s*([\s\S]+?)\s*$/);
    if (match) options[match[1]] = match[2];
  }
  return options;
}

/** Tailwind's variants, as one project's CSS defines them, and what surfacent's tokens make of them. */
export interface Engine {
  /** The CSS file it read, or null for Tailwind's own variants alone. */
  file: string | null;
  /**
   * Whether it knows every variant of the project. Not when the project's CSS
   * or its JS plugins didn't load, or no CSS was given: an unknown prefix may
   * then be one of theirs, so the lint only warns about it.
   */
  complete: boolean;
  /** Why the project's CSS didn't load whole, when it didn't. */
  error: string | null;
  /**
   * What's off in how the CSS sets surfacent up, which no attribute shows: a
   * Tailwind prefix the `@plugin` block doesn't repeat, so density can't
   * rescale Tailwind's scale under its prefixed name.
   */
  warnings: string[];
  /** Where its CSS says the tokens are (`@source`, `source()`): without either, the default folder alone. */
  sources: Sources;
  /** The aspects as its `@plugin` block has them: with the values the app names there. */
  aspects: readonly Aspect[];
  /**
   * The files its CSS was built from, besides itself: the stylesheets it
   * imports, the plugins it loads and the files they import. `loadEngine`
   * loads the CSS again when one of them changes.
   */
  dependencies: string[];
  /**
   * The CSS of one token on its element: its aspect's declarations for the
   * word, on `[data-<aspect>~="<token>"]` under the prefix's conditions
   * (`md:aria-selected:raised` → `[data-surface~="md:aria-selected:raised"]:where([aria-selected="true"])`
   * in `@media (min-width: 48rem)`). Variant conditions sit in `:where()`, so
   * every token weighs one attribute selector and Tailwind's order decides.
   */
  compile(aspect: Aspect, token: string): { css: string } | { problem: Problem };
  /**
   * What's wrong with a token's prefix, which only the design system knows:
   * a variant that doesn't exist (`hovr:`), or one the attribute can't use:
   * it styles something other than the element (a `@custom-variant` aimed at
   * its children), or it needs a visited link, where browsers take only a
   * link's colors and none of the variables the attributes work through. A
   * negation that tests `:visited`, however it's written (`not-visited:`,
   * `[&:not(:visited,:hover)]:`), is a warning that names it: every element
   * passes its `:visited`.
   */
  checkPrefix(aspect: Aspect, token: Token): Problem | null;
  /**
   * Where Tailwind puts each prefix (`""` is none): when two situations meet,
   * the later one applies (`active:` after `hover:`, `md:` after `aria-*:`).
   * Only comparable within one call; null for a prefix that isn't a variant.
   */
  order(prefixes: readonly string[]): Map<string, bigint | null>;
}

const PROBE = "--surfacent-probe";
/** The probe's declaration, in the body of a rule. */
const DECLARES_PROBE = new RegExp(`(?:^|[;{\\s])${PROBE}\\s*:`);
const TAILWIND = '@import "tailwindcss";\n';
/** At-rules that hold rules under a condition, as a variant's do. */
const CONDITIONS = new Set(["media", "supports", "container", "layer", "starting-style", "scope", "document"]);
/** Pseudo-elements CSS still writes with one colon, as Lightning CSS prints them. */
const LEGACY_PSEUDO_ELEMENTS = new Set(["before", "after", "first-letter", "first-line"]);

/**
 * How the project's bundler finds the files a CSS names, which Tailwind's
 * own resolution may not (Vite's aliases): each gives an absolute path, or
 * nothing for a file it doesn't find.
 */
export interface Resolvers {
  /** Stylesheets: `@import`, `@reference`. */
  css: TailwindNode.Resolver;
  /** Modules: `@plugin`, `@config`. */
  js: TailwindNode.Resolver;
}

/** A loaded engine, the source of its CSS and the resolvers it was read with, and when each file it was built from was last modified (once it's built). */
interface Cached {
  source: string;
  resolvers: Resolvers | undefined;
  engine: Promise<Engine>;
  built?: Map<string, number | null>;
}

const engines = new Map<string, Cached>();

/**
 * The engine of a project's CSS file, the one with `@import "tailwindcss"`
 * and surfacent's `@plugin`. Kept while the file stays the same, and so do
 * the stylesheets it imports and the plugins it loads: a `@custom-variant`
 * edited in any of them loads it again. With `resolvers`, the files it names
 * are found the bundler's way first, as Tailwind's Vite plugin finds them.
 */
export async function loadEngine(cssFile: string, resolvers?: Resolvers): Promise<Engine> {
  const file = path.resolve(cssFile);
  const source = fs.readFileSync(file, "utf8");
  const cached = engines.get(file);
  if (cached?.source === source && cached.resolvers === resolvers && unchanged(cached.built)) return cached.engine;
  const built = new Map<string, number | null>();
  const entry: Cached = { source, resolvers, engine: createEngine(source, path.dirname(file), file, built, resolvers) };
  engines.set(file, entry);
  entry.engine.then(
    () => {
      entry.built = built;
    },
    () => {
      if (engines.get(file) === entry) engines.delete(file);
    },
  );
  return entry.engine;
}

/** An engine with Tailwind's own variants only, for a project whose CSS wasn't found: `base` is where `tailwindcss` resolves from. */
export function defaultEngine(base: string): Promise<Engine> {
  return createEngine(TAILWIND, path.resolve(base), null, new Map());
}

/** `built` gets each file the CSS is built from, with when it was last modified as it's read. */
async function createEngine(source: string, base: string, file: string | null, built: Map<string, number | null>, resolvers?: Resolvers): Promise<Engine> {
  const tailwind = await import("@tailwindcss/node");
  const options = pluginOptions(source);
  const settings = resolveSettings(options ?? {});
  const aspects = aspectsFor(options ?? {});
  // The prefix the block repeats, unquoted: Tailwind reads `prefix: "tw"` as tw too.
  const declared = options === null ? null : (options[PREFIX.option] ?? "").replace(/^(["'])(.*)\1$/, "$2");
  const depend = (dependency: string) => {
    if (dependency !== file && !built.has(dependency)) built.set(dependency, modified(dependency));
  };
  // The files it names itself too: a plugin that fails to load isn't one
  // Tailwind reports, but fixing it must load the CSS again.
  for (const named of source.matchAll(/@(?:import|reference|plugin|config)\s+(["'])(\.{1,2}\/[^"']*)\1/g)) depend(path.resolve(base, named[2]));
  const sources = file === null ? Promise.resolve<Sources>({ root: null, entries: [] }) : readSources(tailwind, source, base, depend, resolvers);
  // The bundler's way first (its aliases), then Tailwind's own, which finds
  // what the bundler's may not (a folder's index.css).
  const loads = [...(resolvers ? [await resolving(tailwind, base, resolvers)] : []), (css: string) => tailwind.__unstable__loadDesignSystem(css, { base })];
  // When the CSS doesn't load (a plugin that throws, a path that moved), its
  // own variants are lost but Tailwind's still check and compile.
  let failure: unknown;
  for (const css of new Set([source, withoutPlugins(source), TAILWIND])) {
    for (const load of loads) {
      try {
        const design = await load(css);
        const error = css === source ? null : failure instanceof Error ? failure.message : String(failure);
        // Tailwind's own variants alone don't know the project's prefix.
        const warnings = declared === null || css === TAILWIND ? [] : prefixWarnings(declared, design.theme.prefix ?? "");
        return engineOf(design, tailwind.optimize, settings, { file, error, warnings, sources: await sources, aspects, dependencies: [...built.keys()] });
      } catch (caught) {
        failure ??= caught;
      }
    }
  }
  throw failure;
}

/**
 * Loads a design system that finds the CSS's files with the bundler's
 * resolvers: a module they don't find, Tailwind's way; a stylesheet, only
 * theirs (Tailwind doesn't export how it finds one, so the load after this
 * one is Tailwind's alone).
 */
async function resolving(tailwind: typeof TailwindNode, base: string, resolvers: Resolvers): Promise<(css: string) => Promise<DesignSystem>> {
  const core = await import("tailwindcss");
  return (css) =>
    core.__unstable__loadDesignSystem(css, {
      base,
      loadModule: (id, from) => tailwind.loadModule(id, from, () => {}, resolvers.js),
      async loadStylesheet(id, from) {
        const found = await resolvers.css(id, from);
        if (!found) throw new Error(`Could not resolve '${id}' from '${from}'`);
        return { path: found, base: path.dirname(found), content: await fs.promises.readFile(found, "utf8") };
      },
    });
}

/**
 * Where a CSS says the tokens are, as Tailwind's compiler reads it: `@source`
 * and `@source not` in it and in what it imports, `source(…)` on its import.
 * Without its plugins when they don't load (a `@config` may add sources);
 * the default folder alone when it doesn't compile at all.
 */
async function readSources(tailwind: typeof TailwindNode, source: string, base: string, depend: (file: string) => void, resolvers: Resolvers | undefined): Promise<Sources> {
  for (const css of new Set([source, withoutPlugins(source)])) {
    try {
      const { root, sources } = await tailwind.compile(css, { base, onDependency: depend, customCssResolver: resolvers?.css, customJsResolver: resolvers?.js });
      return {
        root: root === null ? null : root === "none" ? false : path.resolve(root.base, root.pattern),
        entries: sources.map((entry) => ({ base: entry.base, pattern: entry.pattern, negated: entry.negated })),
      };
    } catch {
      // Try again without the plugins, then give up.
    }
  }
  return { root: null, entries: [] };
}

/** What to say when the `@plugin` block's prefix isn't Tailwind's: density writes Tailwind's scale under the block's. */
function prefixWarnings(declared: string, actual: string): string[] {
  if (declared === actual) return [];
  const option = (prefix: string) => `\`${PREFIX.option}: ${prefix};\``;
  const classes = ["p-4", "gap-2", "text-sm"].map((name) => (actual ? `${actual}:${name}` : name));
  const follow = `so density rescales Tailwind's --${actual ? `${actual}-` : ""}spacing and ${classes.slice(0, -1).join(", ")} and ${classes.at(-1)} follow it`;
  if (!declared) return [`Tailwind's classes take the prefix ${actual}: here, and surfacent's @plugin block doesn't say so: add ${option(actual)} to it, ${follow}.`];
  if (!actual) return [`surfacent's @plugin block says ${option(declared)}, but Tailwind's classes take no prefix here: remove it, ${follow}.`];
  return [`surfacent's @plugin block says ${option(declared)}, but Tailwind's classes take ${actual}: here: write ${option(actual)} instead, ${follow}.`];
}

/** Whether every file an engine was built from is as it was then; true while it's still being built. */
function unchanged(built: Map<string, number | null> | undefined): boolean {
  return [...(built ?? [])].every(([dependency, time]) => modified(dependency) === time);
}

/** When a file was last modified, null when it isn't there. */
function modified(file: string): number | null {
  return fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? null;
}

/** The CSS without its `@plugin` and `@config` lines. */
function withoutPlugins(source: string): string {
  return source.replace(/@(?:plugin|config)\s+(["'])[^"']*\1\s*(?:\{[^}]*\}|;)/g, "");
}

type Probe = { kind: "rules"; rules: { wrappers: string[]; condition: string }[] } | { kind: "unknown" } | { kind: "target" };

function engineOf(
  design: DesignSystem,
  optimize: typeof TailwindNode.optimize,
  settings: SettingValues,
  { file, error, warnings, sources, aspects, dependencies }: Pick<Engine, "file" | "error" | "warnings" | "sources" | "aspects" | "dependencies">,
): Engine {
  const prefix = design.theme.prefix;
  const complete = file !== null && error === null;
  const probes = new Map<string, Probe>();
  const compiled = new WeakMap<Aspect, Map<string, { css: string } | { problem: Problem }>>();
  let names: string[] | undefined;

  /** The probe class behind a prefix: `md:hover:[--surfacent-probe:1]`, after the project's own prefix if it has one. */
  const candidate = (variants: string) => [prefix, variants, `[${PROBE}:1]`].filter(Boolean).join(":");

  const probe = (variants: string): Probe => {
    let result = probes.get(variants);
    if (!result) {
      result = runProbe(variants);
      probes.set(variants, result);
    }
    return result;
  };

  const runProbe = (variants: string): Probe => {
    const name = candidate(variants);
    let css: string | null | undefined;
    try {
      [css] = design.candidatesToCss([name]);
      css = css === null || css === undefined ? null : optimize(css).code;
    } catch {
      css = null;
    }
    if (!css) return { kind: "unknown" };
    const rules: { wrappers: string[]; condition: string }[] = [];
    for (const rule of leafRules(css)) {
      if (!DECLARES_PROBE.test(rule.body)) continue;
      const spans = classSpans(rule.selector, name);
      if (!spans.length) continue;
      if (spans.some(([, end]) => subjectMoves(rule.selector, end))) return { kind: "target" };
      rules.push({ wrappers: rule.wrappers, condition: condition(rule.selector, spans) });
    }
    return rules.length ? { kind: "rules", rules } : { kind: "unknown" };
  };

  /** Every variant Tailwind knows here, by name: `hover`, `aria-selected`, `group-hover`… */
  const variantNames = (): string[] =>
    (names ??= design.getVariants().flatMap((entry) => [
      // One that takes a value (`aria-*`, `group-*`) isn't a variant without it.
      ...(entry.isArbitrary ? [] : [entry.name]),
      ...entry.values.map((value) => `${entry.name}${entry.hasDash ? "-" : ""}${value}`),
    ]));

  /** Whether a variant alone is a negated `:visited` (`not-visited`), which every element passes when no link is visited. */
  const onlyUnvisited = (variant: string): boolean => {
    const result = probe(variant);
    if (result.kind !== "rules" || result.rules.some(({ wrappers }) => wrappers.length)) return false;
    return unvisited(result.rules) === "always" && deadNegations(result.rules).length > 0;
  };

  const unknownMessage = (aspect: Aspect, token: Token): string => {
    const known = (variant: string) => {
      try {
        return design.parseVariant(variant) !== null;
      } catch {
        return false;
      }
    };
    const variant = token.variants.find((entry) => !known(entry));
    if (variant === undefined) return `${aspect.attribute}: Tailwind can't stack the prefixes of "${token.raw}".`;
    if (variant === prefix) {
      return `${aspect.attribute}: "${variant}:" is the project's Tailwind prefix, which attributes don't take: write "${token.variants.filter((entry) => entry !== prefix).concat(token.word).join(":")}".`;
    }
    const slash = variant.lastIndexOf("/");
    const [root, modifier] = slash > 0 && !variant.slice(slash).includes("]") ? [variant.slice(0, slash), variant.slice(slash)] : [variant, ""];
    const near = closest(root, variantNames());
    const hint = near ? ` Did you mean "${near}${modifier}"?` : "";
    const plugins = complete ? "" : " The project's CSS or its plugins didn't load, so it may be one of theirs.";
    return `${aspect.attribute}: "${variant}" in "${token.raw}" isn't a Tailwind variant or one of this project's.${hint}${plugins}`;
  };

  const engine: Engine = {
    file,
    complete,
    error,
    warnings,
    sources,
    aspects,
    dependencies,

    checkPrefix(aspect, token) {
      if (!token.prefix) return null;
      const result = probe(token.prefix);
      if (result.kind === "rules") {
        // Browsers keep `:visited` to a link's colors, and an attribute's rules only write variables:
        // to them, no link is visited.
        const why = "browsers take only a link's colors from :visited, and attributes work through variables";
        if (unvisited(result.rules) === "never") {
          return { code: "target-variant", severity: "error", token: token.raw, message: `${aspect.attribute}: "${token.raw}" never applies: ${why}. Style visited links with a class instead.` };
        }
        // A negation that tests :visited, however it's written (`not-visited:`, `[&:not(:visited,:hover)]:`), is dead.
        const dead = deadNegations(result.rules);
        if (!dead.length) return null;
        // The same token without the variants that only negate :visited, when that leaves no such negation.
        const kept = token.variants.filter((variant) => !onlyUnvisited(variant));
        const rest = kept.length ? probe(kept.join(":")) : null;
        const same =
          kept.length < token.variants.length && !(rest?.kind === "rules" && deadNegations(rest.rules).length)
            ? `is the same as "${[...kept, token.word].join(":")}"${kept.length ? "" : ", with no prefix"}`
            : `tests :visited in a negation (${dead.join(", ")}), which every link passes`;
        return { code: "target-variant", severity: "warning", token: token.raw, message: `${aspect.attribute}: "${token.raw}" ${same}: ${why}, so to them no link is visited.` };
      }
      if (result.kind === "target") {
        const culprit = token.variants.find((variant) => probe(variant).kind === "target") ?? token.prefix;
        return {
          code: "target-variant",
          severity: "error",
          token: token.raw,
          message: `${aspect.attribute}: "${token.raw}" styles something other than the element (${culprit}:), but the attribute only speaks for its own element.`,
        };
      }
      return { code: "unknown-prefix", severity: complete ? "error" : "warning", token: token.raw, message: unknownMessage(aspect, token) };
    },

    compile(aspect, token) {
      let byToken = compiled.get(aspect);
      if (!byToken) {
        byToken = new Map();
        compiled.set(aspect, byToken);
      }
      let result = byToken.get(token);
      if (!result) {
        result = compileToken(aspect, token);
        byToken.set(token, result);
      }
      return result;
    },

    order(prefixes) {
      const order = design.getClassOrder(prefixes.map((variants) => candidate(variants)));
      return new Map(prefixes.map((variants, index) => [variants, order[index]?.[1] ?? null]));
    },
  };

  const compileToken = (aspect: Aspect, raw: string): { css: string } | { problem: Problem } => {
    const { tokens, problems } = parseAttribute(aspect, raw);
    const error = problems.find((problem) => problem.severity === "error");
    if (error) return { problem: error };
    const [token] = tokens;
    if (tokens.length !== 1 || token.raw !== raw.trim()) {
      return { problem: { code: "unknown-value", severity: "error", token: raw, message: `${aspect.attribute}: "${raw}" isn't one token.` } };
    }
    // A warning (a negated :visited, which applies everywhere) still compiles.
    const problem = engine.checkPrefix(aspect, token);
    const result = probe(token.prefix);
    if (result.kind !== "rules" || problem?.severity === "error") {
      return { problem: problem ?? { code: "unknown-prefix", severity: "error", token: raw, message: `${aspect.attribute}: Tailwind gives no CSS for "${raw}".` } };
    }
    // The same selector and declarations the plugin gives a word at rest, under the prefix's conditions.
    const context = cssContext(aspect, settings, prefix ?? "");
    const declarations = aspect.rules(token.value, context);
    const attribute = context.is(token.raw);
    const when = token.value.part === "move" && aspect.moves?.when ? `:where(${aspect.moves.when})` : "";
    const lines = result.rules.flatMap(({ wrappers, condition }) =>
      wrappers.reduceRight(
        (inner, wrapper) => block(wrapper, inner),
        ruleLines(aspect, `${attribute}${condition ? `:where(${condition})` : ""}${when}`, declarations),
      ),
    );
    return { css: lines.join("\n") };
  };

  return engine;
}

// -----------------------------------------------------------------------------
// The probe's CSS
// -----------------------------------------------------------------------------

/** A rule with declarations, and the at-rules around it, outermost first. */
interface LeafRule {
  wrappers: string[];
  selector: string;
  body: string;
}

/** The rules of flat CSS (Lightning CSS's output) that hold declarations, with their conditions. Other at-rules (`@property`) are skipped. */
function leafRules(css: string): LeafRule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: LeafRule[] = [];
  const walk = (from: number, wrappers: string[]): number => {
    let start = from;
    let index = from;
    while (index < text.length) {
      const char = text[index];
      if (char === "\\") {
        index += 2;
      } else if (char === '"' || char === "'") {
        index = stringEnd(text, index);
      } else if (char === ";") {
        start = ++index;
      } else if (char === "}") {
        return index + 1;
      } else if (char === "{") {
        const prelude = text.slice(start, index).trim();
        const atRule = /^@([\w-]+)/.exec(prelude)?.[1]?.toLowerCase();
        if (atRule !== undefined && CONDITIONS.has(atRule)) {
          index = walk(index + 1, [...wrappers, prelude]);
        } else {
          const end = blockEnd(text, index);
          if (atRule === undefined) rules.push({ wrappers, selector: prelude, body: text.slice(index + 1, end - 1) });
          index = end;
        }
        start = index;
      } else {
        index++;
      }
    }
    return index;
  };
  walk(0, []);
  return rules;
}

/** Just past the string that opens at `start`. */
function stringEnd(text: string, start: number): number {
  let index = start + 1;
  while (index < text.length && text[index] !== text[start]) index += text[index] === "\\" ? 2 : 1;
  return index + 1;
}

/** Just past the `}` that closes the block opening at `start`. */
function blockEnd(text: string, start: number): number {
  let depth = 0;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (char === "\\") index++;
    else if (char === '"' || char === "'") index = stringEnd(text, index) - 1;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return index + 1;
  }
  return text.length;
}

/** Where a class named `name` appears in a selector, as `[start, end)` from its dot. */
function classSpans(selector: string, name: string): [number, number][] {
  const spans: [number, number][] = [];
  let brackets = 0;
  for (let index = 0; index < selector.length; index++) {
    const char = selector[index];
    if (char === "\\") index++;
    else if (char === '"' || char === "'") index = stringEnd(selector, index) - 1;
    else if (char === "[") brackets++;
    else if (char === "]") brackets = Math.max(0, brackets - 1);
    else if (char === "." && !brackets) {
      const ident = readIdent(selector, index + 1);
      if (ident.value === name) spans.push([index, ident.end]);
      index = ident.end - 1;
    }
  }
  return spans;
}

/** A CSS identifier at `start`, escapes read: its value, and where it ends. */
function readIdent(text: string, start: number): { value: string; end: number } {
  let value = "";
  let index = start;
  while (index < text.length) {
    const char = text[index];
    if (char === "\\") {
      const hex = /^[\da-f]{1,6}/i.exec(text.slice(index + 1, index + 7))?.[0];
      if (hex) {
        const code = Number.parseInt(hex, 16);
        value += code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "\uFFFD";
        index += 1 + hex.length;
        if (/\s/.test(text[index] ?? "")) index++;
      } else {
        value += text[index + 1] ?? "";
        index += 2;
      }
    } else if (/[\w-]/.test(char) || char.charCodeAt(0) >= 0x80) {
      value += char;
      index++;
    } else {
      break;
    }
  }
  return { value, end: index };
}

/**
 * Whether the selector's subject is something else than the probe's element:
 * after the probe's compound, at its level or any level around it, a
 * combinator (`.probe > *`) or a pseudo-element (`.probe::before`).
 */
function subjectMoves(selector: string, from: number): boolean {
  let depth = 0;
  for (let index = from; index < selector.length; index++) {
    const char = selector[index];
    if (char === "\\") {
      index++;
    } else if (char === '"' || char === "'") {
      index = stringEnd(selector, index) - 1;
    } else if (char === "(" || char === "[") {
      depth++;
    } else if (char === ")" || char === "]") {
      // A `)` at the probe's level leaves a pseudo-class's argument: the compound around it goes on.
      if (depth > 0) depth--;
    } else if (depth > 0) {
      continue;
    } else if (char === ",") {
      // The rest of this list are other selectors: go on after it closes.
      const close = listEnd(selector, index);
      if (close < 0) return false;
      index = close - 1;
    } else if (char === ">" || char === "+" || char === "~") {
      return true;
    } else if (/\s/.test(char)) {
      const next = selector.slice(index).match(/^\s+(.)/)?.[1];
      if (next !== undefined && next !== ")" && next !== ",") return true;
    } else if (char === ":") {
      if (selector[index + 1] === ":") return true;
      const name = /^[\w-]+/.exec(selector.slice(index + 1))?.[0].toLowerCase() ?? "";
      if (LEGACY_PSEUDO_ELEMENTS.has(name)) return true;
    }
  }
  return false;
}

/**
 * Where a condition applies to an attribute's variables, which browsers match
 * as if no link were visited (they keep `:visited` to a link's colors): on no
 * element, on every one, or on some, as the rest of the condition says.
 */
type Applies = "never" | "always" | "some";

/** A selector list's complex selectors, each a list of compounds, each a list of simple selectors; a pseudo-class that takes selectors holds their list, and its text. */
type SelectorList = { name: string; list?: SelectorList; text?: string }[][][];

/** Pseudo-classes whose argument is a selector list. */
const SELECTOR_ARGUMENTS = new Set(["is", "where", "not", "has", "matches", "-webkit-any", "-moz-any", "host", "host-context"]);

/**
 * Where a token's rules apply to its attribute, no link being visited: a
 * condition that needs a visited link (`:visited`, `:is(:where(.group):visited *)`)
 * never applies, a negation (`:not(:visited)`) is true everywhere, and a list
 * that takes other links too (`:is(:link, :visited)`) takes every link.
 */
function unvisited(rules: readonly { condition: string }[]): Applies {
  return anyOf(rules.map(({ condition }) => appliesList(readSelectors(condition, 0).list)));
}

function appliesList(list: SelectorList): Applies {
  return anyOf(
    list.map((complex) => {
      const applies = allOf(complex.map((compound) => allOf(compound.map(appliesSimple))));
      // Past a combinator, another element has to be there.
      return complex.length > 1 && applies === "always" ? "some" : applies;
    }),
  );
}

function appliesSimple({ name, list }: { name: string; list?: SelectorList }): Applies {
  if (name === "*") return "always";
  if (name === ":visited") return "never";
  if (!list) return "some";
  const inner = appliesList(list);
  if (name === ":not") return inner === "never" ? "always" : inner === "always" ? "never" : "some";
  if (name === ":has" || name === ":host" || name === ":host-context") return inner === "never" ? "never" : "some";
  return inner;
}

/** Applies where any of them does. */
function anyOf(readings: Applies[]): Applies {
  return readings.includes("always") ? "always" : readings.includes("some") ? "some" : "never";
}

/** Applies where all of them do. */
function allOf(readings: Applies[]): Applies {
  return readings.includes("never") ? "never" : readings.every((applies) => applies === "always") ? "always" : "some";
}

/**
 * The negations in a token's conditions that test `:visited`, as written
 * (`:not(:visited)`, `:not(:visited, :hover)`, `:not(:is(:link, :visited))`):
 * every link passes their `:visited`, so it's dead, wherever it stands in the
 * negation. Each is the innermost `:not()` around a `:visited` that an odd
 * number of them negate.
 */
function deadNegations(rules: readonly { condition: string }[]): string[] {
  const dead = new Set<string>();
  const walk = (list: SelectorList, negated: boolean, around: string | undefined) => {
    for (const simple of list.flat(2)) {
      if (simple.name === ":visited" && negated && around) dead.add(around);
      const not = simple.name === ":not";
      if (simple.list) walk(simple.list, not ? !negated : negated, not ? simple.text : around);
    }
  };
  for (const { condition } of rules) walk(readSelectors(condition, 0).list, false, undefined);
  return [...dead];
}

/** A selector list from `start` to the `)` that closes it (`end`) or the end of the text. */
function readSelectors(text: string, start: number): { list: SelectorList; end: number } {
  const list: SelectorList = [[]];
  let compound: SelectorList[number][number] = [];
  const close = () => {
    if (compound.length) list[list.length - 1].push(compound);
    compound = [];
  };
  let index = start;
  while (index < text.length && text[index] !== ")") {
    const char = text[index];
    if (char === ",") {
      close();
      list.push([]);
      index++;
    } else if (/[\s>+~]/.test(char)) {
      close();
      index++;
    } else if (char === "[") {
      index = balancedEnd(text, index);
      compound.push({ name: "[]" });
    } else if (char === ":") {
      const from = index;
      const colons = text[index + 1] === ":" ? 2 : 1;
      const ident = readIdent(text, index + colons);
      const name = `${":".repeat(colons)}${ident.value.toLowerCase()}`;
      index = ident.end;
      if (text[index] !== "(") compound.push({ name });
      else if (colons === 1 && SELECTOR_ARGUMENTS.has(name.slice(1))) {
        const inner = readSelectors(text, index + 1);
        compound.push({ name, list: inner.list, text: text.slice(from, inner.end + 1) });
        index = inner.end + 1;
      } else {
        index = balancedEnd(text, index);
        compound.push({ name });
      }
    } else {
      // A type, a class (`.group\/card`), an id, `*` or `&`.
      const ident = readIdent(text, index + (char === "." || char === "#" ? 1 : 0));
      index = Math.max(ident.end, index + 1);
      compound.push({ name: char });
    }
  }
  close();
  return { list, end: index };
}

/** Just past the bracket that closes the `(` or `[` at `start`, past strings and escapes. */
function balancedEnd(text: string, start: number): number {
  let depth = 0;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (char === "\\") index++;
    else if (char === '"' || char === "'") index = stringEnd(text, index) - 1;
    else if (char === "(" || char === "[") depth++;
    else if ((char === ")" || char === "]") && --depth === 0) return index + 1;
  }
  return text.length;
}

/** The `)` that closes the list a `,` at `from` is in, or -1 at the top level. */
function listEnd(selector: string, from: number): number {
  let depth = 0;
  for (let index = from + 1; index < selector.length; index++) {
    const char = selector[index];
    if (char === "\\") index++;
    else if (char === '"' || char === "'") index = stringEnd(selector, index) - 1;
    else if (char === "(" || char === "[") depth++;
    else if ((char === ")" || char === "]") && depth > 0) depth--;
    else if (char === ")") return index;
  }
  return -1;
}

/**
 * The probe's selector as a condition on the element: the probe class becomes
 * the element (`*` where it stands alone, nothing where it's part of a
 * compound), and "" when nothing else is left.
 */
function condition(selector: string, spans: [number, number][]): string {
  let result = selector;
  for (const [start, end] of [...spans].reverse()) {
    const alone = (start === 0 || /[\s(,>+~]/.test(selector[start - 1])) && (end === selector.length || /[\s),>+~]/.test(selector[end]));
    result = `${result.slice(0, start)}${alone ? "*" : ""}${result.slice(end)}`;
  }
  result = result.trim();
  return result === "*" ? "" : result;
}

// -----------------------------------------------------------------------------
// The token's CSS
// -----------------------------------------------------------------------------

/** An aspect's rules on a selector: declarations on it, `&…` keys as rules with `&` as the selector, `@…` keys around it. */
function ruleLines(aspect: Aspect, selector: string, rules: CssRules): string[] {
  const declarations: string[] = [];
  const nested: string[] = [];
  for (const [key, value] of Object.entries(rules)) {
    if (typeof value === "string") declarations.push(`${key}: ${value};`);
    else if (key.startsWith("&")) nested.push(...ruleLines(aspect, key.split("&").join(selector), value));
    else if (key.startsWith("@")) nested.push(...block(key, ruleLines(aspect, selector, value)));
    else throw new Error(`[surfacent] The rules of ${aspect.attribute} nest "${key}": only "&…" rules and "@…" conditions apply to the element itself`);
  }
  return [...(declarations.length ? block(selector, declarations) : []), ...nested];
}

/** A block of CSS, its lines indented. */
function block(prelude: string, lines: string[]): string[] {
  return lines.length ? [`${prelude} {`, ...lines.map((line) => `  ${line}`), "}"] : [];
}

/** The candidate a slip away from `word` (a typo, two letters swapped), if there's one. */
function closest(word: string, candidates: string[]): string | undefined {
  const limit = Math.min(word.length > 5 ? 2 : 1, word.length - 1);
  let best: { candidate: string; edits: number } | undefined;
  for (const candidate of candidates) {
    const edits = distance(word.toLowerCase(), candidate);
    if (edits <= limit && edits < (best?.edits ?? Infinity)) best = { candidate, edits };
  }
  return best?.candidate;
}

/** Edits from one word to another: insertions, deletions, substitutions and swaps of neighbours. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return Infinity;
  const rows = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

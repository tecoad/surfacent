import fs from "node:fs";
import path from "node:path";
import { aspects } from "../index.ts";
import { moveWords, restWords, tokenSpans } from "../syntax.ts";
import type { Aspect } from "../types.ts";
import { PLUGIN_BLOCK } from "./variants.ts";

// What the code says, read like Tailwind reads classes: every file of the
// project that could hold markup, where its CSS says to look (`@source`,
// `source()`), and in it every token with a prefix written whole (they get
// CSS, as classes do, wherever they're written) and every data-<aspect>
// attribute the markup sets (the lint checks those, not what a comment,
// Markdown's code or prose shows).

/**
 * Folders automatic detection leaves out, Tailwind's own list
 * (ignored-content-dirs): version control, installed packages, and caches.
 * Build output is left to .gitignore, as Tailwind leaves it.
 */
const SKIPPED_FOLDERS = new Set([
  ".git",
  ".hg",
  ".jj",
  ".next",
  ".parcel-cache",
  ".pnpm-store",
  ".svelte-kit",
  ".svn",
  ".turbo",
  ".venv",
  ".vercel",
  ".yarn",
  "__pycache__",
  "node_modules",
  "venv",
]);

/** Folders no walk enters, not even one in a folder a `@source` names on purpose: version control, and the packages a package installs. */
const UNREACHED_FOLDERS = new Set(["node_modules", ".git", ".hg", ".jj", ".svn"]);

/** Files that can't hold a token: binaries, media, fonts, archives, stylesheets, source maps. */
const SKIPPED_EXTENSIONS = new Set(
  [
    "png jpg jpeg gif webp avif ico bmp tif tiff heic heif psd cur",
    "mp4 webm mov avi mkv m4v ogv mp3 wav ogg oga flac aac m4a opus",
    "woff woff2 ttf otf eot",
    "zip gz tgz tar rar 7z bz2 xz br zst",
    "exe dll so dylib wasm node bin class jar o a pyc lockb",
    "pdf doc docx xls xlsx ppt pptx key numbers pages sqlite db",
    "css scss sass less styl stylus pcss postcss map",
  ]
    .join(" ")
    .split(" "),
);

const LOCK_FILES = new Set([
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lock",
  "deno.lock",
  "composer.lock",
  "Gemfile.lock",
  "Cargo.lock",
  "poetry.lock",
  "Pipfile.lock",
]);

/** Bigger than any file written by hand. */
const MAX_SIZE = 2 * 1024 * 1024;

/** A glob that takes every file below its base: what a folder alone means. */
const EVERYTHING = "/**/*";

/**
 * Where a project's CSS says its tokens are, as Tailwind reads it: the folder
 * its automatic detection scans, and its `@source` directives.
 */
export interface Sources {
  /**
   * The folder automatic detection scans: the one `source("…")` names on
   * `@import "tailwindcss"`, false after `source(none)`, or null for the
   * default (the Vite root, the folder `surfacent lint` checks).
   */
  root: string | false | null;
  /** Each `@source` path or glob, and each `@source not` (`negated`), from the folder of the stylesheet that has it. */
  entries: { base: string; pattern: string; negated: boolean }[];
}

interface IgnoreRule {
  /** The folder of the .gitignore it's in: patterns are relative to it. */
  base: string;
  pattern: RegExp;
  negate: boolean;
  /** Ends with `/`: matches folders only. */
  folder: boolean;
}

/** A glob from a `@source`, below its base folder. */
interface Glob {
  base: string;
  /** Matches a path below `base`, written from its `/` (`/pages/home.html`). */
  match: RegExp;
  /**
   * With `**` it reaches any depth, and the folders on the way follow
   * automatic detection. Without, it names files, which count even where
   * .gitignore leaves them out.
   */
  deep: boolean;
  /** How many folders below `base` it reaches. */
  depth: number;
}

/**
 * The sources as places to walk: folders automatic detection scans, folders
 * scanned whole (an installed package or an ignored folder a `@source`
 * names), globs, and what `@source not` takes out.
 */
interface Plan {
  detected: string[];
  whole: string[];
  globs: Glob[];
  excluded: Glob[];
}

/**
 * Every file that could hold tokens where the sources say, as Tailwind finds
 * them: automatic detection from `root` (or the folder `source("…")` names,
 * or none after `source(none)`), plus each `@source`, minus each
 * `@source not`. Automatic detection leaves out Tailwind's folders
 * (node_modules, .git, .next…), what .gitignore files ignore (build output,
 * usually), and files that are binary, media, a font, an archive, a lock
 * file, a stylesheet or bigger than 2 MB. Links are followed. Sorted.
 */
export function listFiles(root: string, sources?: Sources): string[] {
  const { detected, whole, globs, excluded } = plan(path.resolve(root), sources);
  const files = new Set<string>();
  const add = (found: string[]) => {
    for (const file of found) if (!excluded.some((glob) => matches(glob, file))) files.add(file);
  };
  for (const folder of detected) add(walk(folder, sourceFile));
  for (const folder of whole) add(walk(folder, sourceFile, { detect: false }));
  for (const glob of globs) add(walk(glob.base, (file) => matches(glob, file) && sourceFile(file), { detect: glob.deep, depth: glob.depth }));
  return [...files].sort();
}

/** Whether a file is one `listFiles(root, sources)` would list, for files that change while a dev server runs. */
export function sourceFilter(root: string, sources?: Sources): (file: string) => boolean {
  const { detected, whole, globs, excluded } = plan(path.resolve(root), sources);
  const rules = ignoreReader();
  const above = new Map<string, IgnoreRule[]>();
  // Automatic detection from `top` reaches it: no skipped folder on the way, nothing a .gitignore leaves out.
  const detects = (top: string, file: string) => {
    const relative = below(top, file);
    if (relative === null) return false;
    let active = above.get(top) ?? ancestorRules(top, rules);
    above.set(top, active);
    let folder = top;
    for (const part of relative.split(path.sep).slice(0, -1)) {
      active = [...active, ...rules(folder)];
      folder = path.join(folder, part);
      if (SKIPPED_FOLDERS.has(part) || ignored(active, folder, true)) return false;
    }
    return !ignored([...active, ...rules(folder)], file, false);
  };
  // A walk without detection reaches it, `depth` folders down at most.
  const reaches = (top: string, file: string, depth = Infinity) => {
    const folders = below(top, file)?.split(path.sep).slice(0, -1);
    return folders !== undefined && folders.length <= depth && !folders.some((part) => UNREACHED_FOLDERS.has(part));
  };
  return (file) => {
    if (!sourceFile(file) || excluded.some((glob) => matches(glob, file))) return false;
    return (
      detected.some((top) => detects(top, file)) ||
      whole.some((top) => reaches(top, file)) ||
      globs.some((glob) => matches(glob, file) && (glob.deep ? detects(glob.base, file) : reaches(glob.base, file, glob.depth)))
    );
  };
}

/** The folders the sources reach, so a dev server can watch them for files that appear. */
export function sourceFolders(root: string, sources?: Sources): string[] {
  const { detected, whole, globs } = plan(path.resolve(root), sources);
  return [...new Set([...detected, ...whole, ...globs.map((glob) => glob.base)])];
}

/** The CSS files under `root` with surfacent's `@plugin`, the ones its engine loads from. Sorted. */
export function findPluginCss(root: string): string[] {
  return walk(path.resolve(root), (file) => {
    if (path.extname(file) !== ".css" || !fits(file)) return false;
    try {
      return PLUGIN_BLOCK.test(fs.readFileSync(file, "utf8"));
    } catch {
      return false;
    }
  }).sort();
}

/**
 * The sources as Tailwind's scanner reads them: braces written out, the
 * folders a pattern starts with moved into its base, and a folder alone
 * scanned with automatic detection, or whole when Tailwind's detection
 * wouldn't go there by itself (inside node_modules, or ignored by git).
 */
function plan(root: string, sources: Sources = { root: null, entries: [] }): Plan {
  const result: Plan = { detected: [], whole: [], globs: [], excluded: [] };
  const rules = ignoreReader();
  const detection = sources.root === false ? [] : [{ base: sources.root ?? root, pattern: "", negated: false }];
  for (const entry of [...detection, ...sources.entries]) {
    for (const pattern of expandBraces(entry.pattern)) {
      const { base, glob } = hoist(path.resolve(entry.base), pattern);
      if (entry.negated) result.excluded.push(globOf(base, glob));
      else if (glob !== EVERYTHING) result.globs.push(globOf(base, glob));
      else if (base.split(path.sep).includes("node_modules") || gitignored(base, rules)) result.whole.push(base);
      else result.detected.push(base);
    }
  }
  return result;
}

/**
 * A pattern's leading folders, those without a wildcard, moved into its base
 * (`../src/**\/*.html` from `/app/css` is `/app/src` and `/**\/*.html`); a
 * folder alone takes everything below it.
 */
function hoist(from: string, pattern: string): { base: string; glob: string } {
  const parts = pattern.split("/");
  let base = pattern.startsWith("/") ? path.parse(from).root : from;
  const rest: string[] = [];
  for (const [index, part] of parts.entries()) {
    if (rest.length || part.includes("*")) rest.push(part);
    else if (part === "..") base = path.dirname(base);
    else if (!part || part === ".") continue;
    else if (index < parts.length - 1 || isFolder(path.join(base, part))) base = path.join(base, part);
    else rest.push(part);
  }
  const glob = rest.filter(Boolean).join("/");
  return { base, glob: glob ? `/${glob}` : EVERYTHING };
}

function globOf(base: string, glob: string): Glob {
  const deep = glob.includes("**");
  return { base, match: new RegExp(`^${globSource(glob)}$`), deep, depth: deep ? Infinity : glob.split("/").length - 2 };
}

function matches(glob: Glob, file: string): boolean {
  const relative = below(glob.base, file);
  return relative !== null && glob.match.test(`/${relative.split(path.sep).join("/")}`);
}

/**
 * A pattern with its braces written out, as Tailwind's scanner reads them:
 * `*.{html,tsx}` is `*.html` and `*.tsx`. A brace without a comma is text.
 */
function expandBraces(pattern: string): string[] {
  let depth = 0;
  let open = -1;
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index];
    if (char === "\\") index++;
    else if (char === "{" && depth++ === 0) open = index;
    else if (char === "}" && depth > 0 && --depth === 0) {
      const options = topLevel(pattern.slice(open + 1, index));
      if (options.length > 1) return options.flatMap((option) => expandBraces(`${pattern.slice(0, open)}${option}${pattern.slice(index + 1)}`));
    }
  }
  return [pattern];
}

/** A brace's content, split at its own commas (not those of braces inside it). */
function topLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === "\\") index++;
    else if (char === "{") depth++;
    else if (char === "}") depth--;
    else if (char === "," && depth === 0) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  return [...parts, text.slice(start)];
}

/**
 * The files below `root` that `keep` takes. With `detect`, as automatic
 * detection walks: not into SKIPPED_FOLDERS, nor into what .gitignore files
 * ignore (with their common patterns). Without, only UNREACHED_FOLDERS stay
 * out. Links are followed, as Tailwind follows them, but not into a folder
 * the walk has been in, nor one it's inside: that would go around in circles.
 */
function walk(root: string, keep: (file: string) => boolean, { detect = true, depth = Infinity } = {}): string[] {
  const rules = ignoreReader();
  const files: string[] = [];
  // Each folder walked, by its real path.
  const walked = new Set<string>();
  const visit = (folder: string, real: string, inherited: IgnoreRule[], level: number) => {
    walked.add(real);
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    const active = detect ? [...inherited, ...rules(folder)] : inherited;
    for (const entry of entries) {
      const full = path.join(folder, entry.name);
      const link = entry.isSymbolicLink() ? linkTarget(full) : null;
      if (entry.isDirectory() || link?.folder) {
        const enters = detect ? !SKIPPED_FOLDERS.has(entry.name) && !ignored(active, full, true) : !UNREACHED_FOLDERS.has(entry.name);
        const target = link?.real ?? path.join(real, entry.name);
        const around = walked.has(target) || (link !== null && below(target, real) !== null);
        if (enters && level < depth && !around) visit(full, target, active, level + 1);
      } else if ((entry.isFile() || link?.folder === false) && !ignored(active, full, false) && keep(full)) {
        files.push(full);
      }
    }
  };
  const real = realPath(root);
  if (real) visit(root, real, detect ? ancestorRules(root, rules) : [], 0);
  return files;
}

/** Where a link leads, or null when it leads nowhere. */
function linkTarget(link: string): { real: string; folder: boolean } | null {
  const real = realPath(link);
  return real ? { real, folder: isFolder(real) } : null;
}

function realPath(file: string): string | null {
  try {
    return fs.realpathSync(file);
  } catch {
    return null;
  }
}

function sourceFile(file: string): boolean {
  const name = path.basename(file);
  if (LOCK_FILES.has(name) || name === ".env" || name.startsWith(".env.") || name === ".DS_Store") return false;
  return !SKIPPED_EXTENSIONS.has(path.extname(name).slice(1).toLowerCase()) && fits(file);
}

function fits(file: string): boolean {
  try {
    return fs.statSync(file).size <= MAX_SIZE;
  } catch {
    return false;
  }
}

function isFolder(file: string): boolean {
  return fs.statSync(file, { throwIfNoEntry: false })?.isDirectory() ?? false;
}

/** A file's path from `top`, when it's below it. */
function below(top: string, file: string): string | null {
  const relative = path.relative(top, file);
  return relative && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative) ? relative : null;
}

/** The rules of each folder's .gitignore, read once. */
function ignoreReader(): (folder: string) => IgnoreRule[] {
  const cache = new Map<string, IgnoreRule[]>();
  return (folder) => {
    let rules = cache.get(folder);
    if (!rules) {
      let text = "";
      try {
        text = fs.readFileSync(path.join(folder, ".gitignore"), "utf8");
      } catch {
        // No .gitignore here.
      }
      rules = text.split(/\r?\n/).flatMap((line) => ignoreRule(line, folder) ?? []);
      cache.set(folder, rules);
    }
    return rules;
  };
}

/** The nearest folder at or above `folder` that holds a .git, the top of its repository; null outside one. */
function repository(folder: string): string | null {
  for (let current = folder; ; current = path.dirname(current)) {
    if (fs.existsSync(path.join(current, ".git"))) return current;
    if (path.dirname(current) === current) return null;
  }
}

/** The .gitignore rules above `root`, from the top of its repository down. None outside one, or at its top. */
function ancestorRules(root: string, rules: (folder: string) => IgnoreRule[]): IgnoreRule[] {
  const top = repository(root);
  if (top === null || top === root) return [];
  const above: string[] = [];
  for (let folder = path.dirname(root); ; folder = path.dirname(folder)) {
    above.unshift(folder);
    if (folder === top) return above.flatMap(rules);
  }
}

/** Whether the .gitignore files above a folder, from the top of its repository, ignore it or a folder it's in. Outside a repository, nothing is. */
function gitignored(folder: string, rules: (folder: string) => IgnoreRule[]): boolean {
  const top = repository(folder);
  if (top === null || top === folder) return false;
  let active: IgnoreRule[] = [];
  let current = top;
  for (const part of path.relative(top, folder).split(path.sep)) {
    active = [...active, ...rules(current)];
    current = path.join(current, part);
    if (ignored(active, current, true)) return true;
  }
  return false;
}

/** One line of a .gitignore: `name`, `/anchored`, `folder/`, `*.ext`, `**` for any folders, `!negated`. */
function ignoreRule(line: string, base: string): IgnoreRule | null {
  let text = line.replace(/(?<!\\)\s+$/, "");
  if (!text || text.startsWith("#")) return null;
  const negate = text.startsWith("!");
  if (negate) text = text.slice(1);
  if (text.startsWith("\\")) text = text.slice(1);
  const folder = text.endsWith("/");
  if (folder) text = text.slice(0, -1);
  if (!text) return null;
  // With a slash before its end, a pattern is relative to its .gitignore; without, it matches at any depth.
  const anchored = text.includes("/");
  if (text.startsWith("/")) text = text.slice(1);
  return { base, pattern: new RegExp(`^${anchored ? "" : "(?:.*/)?"}${globSource(text)}$`), negate, folder };
}

/** A glob as the source of a regular expression: `*` and `?` within a folder, `**` across folders, `[…]` sets. */
function globSource(text: string): string {
  let source = "";
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === "*" && text[index + 1] === "*") {
      const slash = text[index + 2] === "/";
      source += slash ? "(?:.*/)?" : ".*";
      index += slash ? 2 : 1;
    } else if (char === "*") {
      source += "[^/]*";
    } else if (char === "?") {
      source += "[^/]";
    } else if (char === "[" && text.indexOf("]", index + 2) > 0) {
      const end = text.indexOf("]", index + 2);
      const set = text.slice(index + 1, end);
      source += `[${set.startsWith("!") ? `^${set.slice(1)}` : set}]`.replace(/\\/g, "\\\\");
      index = end;
    } else {
      if (char === "\\") index++;
      source += (text[index] ?? "").replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    }
  }
  return source;
}

/** Whether a file or folder is ignored: the last rule that matches it decides. */
function ignored(rules: IgnoreRule[], file: string, folder: boolean): boolean {
  let result = false;
  for (const rule of rules) {
    if (rule.folder && !folder) continue;
    const relative = path.relative(rule.base, file).split(path.sep).join("/");
    if (relative.startsWith("..") || !rule.pattern.test(relative)) continue;
    result = !rule.negate;
  }
  return result;
}

// -----------------------------------------------------------------------------
// Tokens
// -----------------------------------------------------------------------------

/** A token with a prefix found in the code, and the aspect whose word ends it. */
export interface FoundToken {
  aspect: Aspect;
  /** As written: `md:aria-selected:raised`. */
  token: string;
}

/**
 * One prefix of a token: a variant name, its arbitrary values in `[…]` or
 * `(…)`, and a modifier after `/` (`aria-[current=page]`, `group-hover/card`).
 */
const VARIANT = String.raw`(?:[\w@*.-]|\[(?:[^[\]\s]|\[[^[\]\s]*\])*\]|\((?:[^()\s]|\([^()\s]*\))*\))+(?:\/[\w.-]+)?`;
/** Prefixes, then a word that may end in a share, standing alone: not inside a longer token, nor glued to an escape (`\nmd:raised` is read decoded). */
const TOKEN = new RegExp(String.raw`(?<![\w@*.\]):/\\-])((?:${VARIANT}:)+)([a-z\d.]+(?:-[a-z\d.]+)*(?:\/\d+)?)(?![\w./:[\]-])`, "g");
const SHARE = /^(?:0|[1-9]\d?|100)$/;

type Vocabulary = Map<string, { aspect: Aspect; move: boolean }[]>;

const vocabularies = new WeakMap<readonly Aspect[], Vocabulary>();

/** Each word of the aspects, at rest or a move, and the aspects it's a word of. */
function words(known: readonly Aspect[]): Vocabulary {
  let vocabulary = vocabularies.get(known);
  if (!vocabulary) {
    vocabulary = new Map();
    vocabularies.set(known, vocabulary);
    for (const aspect of known) {
      for (const [move, names] of [
        [false, restWords(aspect)],
        [true, moveWords(aspect)],
      ] as const) {
        for (const word of names) vocabulary.set(word, [...(vocabulary.get(word) ?? []), { aspect, move }]);
      }
    }
  }
  return vocabulary;
}

/**
 * Every token with a prefix in a text, whatever holds it (an attribute, a
 * prop like `surface="aria-selected:raised"`, a string, an object key), when
 * its word is one of an aspect's: a value or, with a share from 0 to 100, a
 * move. Tokens put together in code (`${bp}:raised`) aren't there to find.
 * The text is read as written and, where it has a backslash, with its JS
 * escapes read too, as the lint reads a string (`"flat\fmd:sunken"` holds
 * md:sunken): every token the lint reads gets its CSS. `own` are the aspects
 * as the app has them (an engine's), with the values it names.
 */
export function extractTokens(content: string, own: readonly Aspect[] = aspects): FoundToken[] {
  const known = words(own);
  const found = new Map<string, FoundToken>();
  for (const text of [content, escapedRuns(content)]) {
    for (const match of text.matchAll(TOKEN)) {
      const [token, , word] = match;
      const slash = word.indexOf("/");
      const owners = slash < 0 ? known.get(word) : SHARE.test(word.slice(slash + 1)) ? known.get(word.slice(0, slash))?.filter((entry) => entry.move) : undefined;
      for (const { aspect } of owners ?? []) found.set(`${aspect.key} ${token}`, { aspect, token });
    }
  }
  return [...found.values()];
}

/**
 * Each run of text that holds a backslash, with its JS escapes read, joined
 * by spaces. A run ends at whitespace, but for one an escape holds (a line
 * continuation, `\` and a line break): written whitespace is never an
 * escape's, so each run reads alone. In one pass, however long the text.
 */
function escapedRuns(content: string): string {
  const runs: string[] = [];
  const space = (index: number) => /\s/.test(content[index]);
  let end = 0;
  for (let slash = content.indexOf("\\"); slash >= 0; slash = content.indexOf("\\", end)) {
    let start = slash;
    while (start > end && !space(start - 1)) start--;
    let index = slash;
    while (index < content.length && !space(index)) index = content[index] === "\\" ? escapeAt(content, index).end : index + 1;
    end = Math.min(index, content.length);
    runs.push(decodeEscapes(content.slice(start, end)));
  }
  return runs.join(" ");
}

// -----------------------------------------------------------------------------
// Attributes
// -----------------------------------------------------------------------------

/** A data-<aspect> attribute in the code, or a props object's key. */
export interface FoundAttribute {
  aspect: Aspect;
  /** The value as written: the text, or the expression that gives it. */
  raw: string;
  /** Where the attribute's name starts, from 1. */
  line: number;
  column: number;
  /**
   * `static`: the words are written whole, alone or beside a value passed
   * through (`"flat {extra}"`, `{surface ?? "raised"}`). `conditional`: code
   * picks the value (`{on ? "raised" : "flat"}`,
   * `` {`flat ${on ? "md:raised" : ""}`} ``, `{cx("flat", { "md:raised": on })}`).
   * `dynamic`: code puts tokens together (`` {`${bp}:raised`} ``), which get
   * no CSS.
   */
  kind: "static" | "conditional" | "dynamic";
  /**
   * The words written whole, in groups the lint reads one by one: those
   * always there, then each value a condition picks. A word code is glued to
   * isn't whole.
   */
  literals: string[];
  /** Where each token of each literal is written, from 1: `positions[i]` holds the tokens of `literals[i]`, in order. */
  positions: { token: string; line: number; column: number }[][];
}

/** Text written whole, and where each of its characters is in the file (an escape's, where its backslash is). */
interface Written {
  text: string;
  at: number[];
}

/**
 * What a value is made of, in order: text written whole, a value passed
 * through (`{surface}`), or one of several values, picked by a condition
 * (`on ? … : …`, `on && …`) or not (`surface ?? …`).
 */
type Part = ({ type: "text" } & Written) | { type: "passed" } | { type: "choice"; condition: boolean; options: Part[][] };

type Value = Pick<FoundAttribute, "raw" | "kind"> & { literals: Written[] };

/** An aspect's attribute by its name, in any case (HTML lowercases it), not part of a longer one (`data-text`, not `data-textarea`). */
const ATTRIBUTE = new RegExp(`(?<![\\w-])data-(${aspects.map((aspect) => aspect.key).join("|")})(?![\\w-])`, "gi");

/** Markdown, whose code spans show code. MDX is Markdown with JSX. */
const MARKDOWN = new Set(["md", "mdx", "markdown"]);

/** Template languages that write no angle brackets, so an attribute there needs no tag around it. */
const TAGLESS = new Set(["pug", "slim", "haml"]);

/**
 * Every data-<aspect> attribute in HTML, JSX, Vue, Svelte, Astro, MDX or a
 * server template, and every props object key (`{ "data-surface": "md:raised" }`),
 * with its value when the code holds one: written whole, picked by a
 * condition or put together. A value passed through (`data-surface={surface}`)
 * has none here: its words come from wherever they're written. Only what's
 * live: an attribute in a tag, not prose that names one, a selector, a
 * comment or Markdown's code. In a JS string or template literal, a value is
 * read with the string's escapes, as the runtime reads it. `file` names the
 * format, for what's code and what's markup in it.
 */
export function extractAttributes(content: string, file = ""): FoundAttribute[] {
  const format = path.extname(file).slice(1).toLowerCase();
  const read = regions(content, format);
  const lines = lineStarts(content);
  const place = (offset: number) => {
    const line = lineOf(lines, offset);
    return { line: line + 1, column: offset - lines[line] + 1 };
  };
  const found: FoundAttribute[] = [];
  for (const match of content.matchAll(ATTRIBUTE)) {
    const start = match.index;
    const aspect = aspects.find((entry) => entry.key === match[1].toLowerCase());
    // A selector (`[data-surface="raised"]`) names an attribute without setting it.
    if (!aspect || content[start - 1] === "[" || rangeAt(read.shown, start)) continue;
    const value = attributeValue(content, start, start + match[0].length, TAGLESS.has(format), read);
    if (!value) continue;
    found.push({
      aspect,
      raw: value.raw,
      ...place(start),
      kind: value.kind,
      literals: value.literals.map((literal) => literal.text),
      positions: value.literals.map((literal) => tokenSpans(literal.text).map(({ token, start: index }) => ({ token, ...place(literal.at[index]) }))),
    });
  }
  return found;
}

/**
 * The value after an attribute's name: `={…}`, quotes (an expression in them
 * after Vue's `:`), quotes escaped in a JS string (`\"…\"`), or none, as HTML
 * allows. Or a quoted object key's: `"data-surface": <expression>`. `read`
 * says where the file's comments and JS strings are.
 */
function attributeValue(content: string, start: number, end: number, tagless: boolean, read: Regions): Value | null {
  // The JS string the attribute is written in, if any.
  const string = stringAt(read.strings, start);
  const before = content[start - 1];
  if ((before === '"' || before === "'") && content[end] === before) {
    // Not a type's key: `"data-surface"?: string`.
    const colon = skipSpace(content, end + 1);
    if (content[colon] !== ":" || content[colon + 1] === ":") return null;
    const close = expressionEnd(content, colon + 1, ",;})]");
    return close < 0 ? null : expressionValue(content, colon + 1, close);
  }
  const equals = skipSpace(content, end);
  if (content[equals] !== "=" || content[equals + 1] === "=" || !(tagless || inTag(content, start, read, string))) return null;
  const open = skipSpace(content, equals + 1);
  if (content[open] === "{") {
    const close = expressionEnd(content, open + 1, "}");
    return close < 0 ? null : expressionValue(content, open + 1, close);
  }
  const escaped = content[open] === "\\";
  const quote = content[escaped ? open + 1 : open];
  if (quote === '"' || quote === "'") {
    const from = open + (escaped ? 2 : 1);
    const close = escaped ? content.indexOf(`\\${quote}`, from) : valueEnd(content, from, quote, string);
    if (close < 0) return null;
    // Vue binds with a colon (`:data-surface="…"`, `v-bind:data-surface`): the quotes hold an expression.
    if (before === ":") return expressionValue(content, from, close);
    return valueOf(content.slice(from, close), interpolated(content, from, close, escaped || string !== null));
  }
  const bare = escaped ? undefined : /^[^\s"'=<>`]+/.exec(content.slice(open, open + 256))?.[0];
  return bare ? valueOf(bare, interpolated(content, open, open + bare.length, false)) : null;
}

/**
 * Where a plain-quoted value closes: at its quote, and in a JS string at an
 * escaped one too (the runtime reads it as the quote), past a template
 * literal's `${…}`.
 */
function valueEnd(content: string, from: number, quote: string, string: StringText | null): number {
  if (!string) return content.indexOf(quote, from);
  for (let index = from; index < content.length; index++) {
    const char = content[index];
    if (char === quote || (char === "\\" && content[index + 1] === quote)) return index;
    if (char === "\\") index++;
    else if (string.template && content.startsWith("${", index)) {
      index = expressionEnd(content, index + 2, "}");
      if (index < 0) return -1;
    }
  }
  return -1;
}

/**
 * Whether an attribute's name sits in a tag (`<div … data-surface=…`), as a
 * live one does: prose that names it doesn't. Looks back past what comes
 * before it in the tag to the tag's `<`: other attributes' values, quoted or
 * in braces, a server template's tags (`<?php … ?>`, `<%= … %>`, `{{ … }}`,
 * `{% … %}`, Blade's `@if(…)`), and a TSX type argument (`<Select<Option>`).
 * A comment between the attributes (`// it's`, `/* } *\/`) holds nothing of
 * the tag, nor does a JS string in braces (`title={"}"}`). `own` is the JS
 * string the attribute is written in, if any: braces there are its text,
 * but for a template's `${…}`, so the strings in those alone are code.
 */
function inTag(content: string, start: number, read: Regions, own: StringText | null): boolean {
  let braces = 0;
  let parens = 0;
  for (let index = start - 1; index >= 0 && index > start - 4096; index--) {
    const comment = rangeAt(read.shown, index);
    if (comment) {
      index = comment[0];
      continue;
    }
    // A string in braces that ends here, from its quote, or a template literal's text from its `${…}` before.
    const string = braces > 0 || parens > 0 ? stringAt(read.strings, index - 1) : null;
    if (string?.end === index && (!own || string.literal > own.literal)) {
      index = content[string.start - 1] === "}" ? string.start : string.start - 1;
      continue;
    }
    const char = content[index];
    if (char === "}") braces++;
    else if (char === "{") {
      if (braces === 0) return false;
      braces--;
    } else if (char === ")") parens++;
    else if (char === "(") parens = Math.max(0, parens - 1);
    else if (braces > 0 || parens > 0) continue;
    else if (char === '"' || char === "'" || char === "`") {
      index = content.lastIndexOf(char, index - 1);
      if (index < 0) return false;
    } else if (char === ">") {
      const server = content[index - 1] === "?" || content[index - 1] === "%" ? content.lastIndexOf(`<${content[index - 1]}`, index - 2) : -1;
      if (server >= 0) index = server;
      else return closesTypeArgument(content, index);
    } else if (char === "<") return /[A-Za-z]/.test(content[index + 1] ?? "");
  }
  return false;
}

/** Whether the `>` at `end` closes a TSX type argument right after a tag's name: `<Select<Option>`, `<Table<Map<K, V>>`. */
function closesTypeArgument(content: string, end: number): boolean {
  let depth = 0;
  for (let index = end; index >= 0 && index > end - 512; index--) {
    const char = content[index];
    if (char === ">" && content[index - 1] !== "=") depth++;
    else if (char === "<" && --depth === 0) return /<[A-Za-z][\w$.:-]*$/.test(content.slice(Math.max(0, index - 128), index));
  }
  return false;
}

function expressionValue(content: string, start: number, end: number): Value | null {
  const parts = readExpression(content, start, end);
  return parts && valueOf(content.slice(start, end).trim(), parts);
}

interface Reading {
  condition: boolean;
  glued: boolean;
  literals: Written[];
}

/** What the parts of a value say: a condition picks it, code puts tokens together, or its words are written whole. Null when it's only passed through. */
function valueOf(raw: string, parts: Part[]): Value | null {
  const reading: Reading = { condition: false, glued: false, literals: [] };
  collect(parts, reading, false, false);
  const kind = reading.condition ? "conditional" : reading.glued ? "dynamic" : reading.literals.length ? "static" : null;
  return kind && { raw, kind, literals: reading.literals.sort((a, b) => a.at[0] - b.at[0]) };
}

/**
 * Reads parts into `reading`: whether a condition picks among them, whether
 * code touches a word, and their whole words, those always there as one
 * literal and each option's as its own. `left` and `right` say whether
 * what's beside them touches them without a space.
 */
function collect(parts: Part[], reading: Reading, left: boolean, right: boolean): void {
  const words: Written = { text: "", at: [] };
  for (const [index, part] of parts.entries()) {
    const before = index > 0 ? touches(parts[index - 1], "end") : left;
    const after = index < parts.length - 1 ? touches(parts[index + 1], "start") : right;
    if (part.type === "choice") {
      reading.condition ||= part.condition;
      for (const option of part.options) collect(option, reading, before, after);
    } else if (part.type === "text") {
      for (const { token, start } of tokenSpans(part.text)) {
        const end = start + token.length;
        if ((start === 0 && before) || (end === part.text.length && after)) {
          reading.glued = true;
          continue;
        }
        if (words.text) {
          words.text += " ";
          words.at.push(part.at[start]);
        }
        words.text += token;
        words.at.push(...part.at.slice(start, end));
      }
    }
  }
  if (words.text) reading.literals.push(words);
}

/** Whether a part starts or ends with a token's character, so what stands beside it without a space joins the token. */
function touches(part: Part, side: "start" | "end"): boolean {
  if (part.type === "passed") return true;
  if (part.type === "choice") return part.options.some((option) => option.length > 0 && touches(option[side === "start" ? 0 : option.length - 1], side));
  const spans = tokenSpans(part.text);
  const span = side === "start" ? spans[0] : spans.at(-1);
  return span !== undefined && (side === "start" ? span.start === 0 : span.start + span.token.length === part.text.length);
}

/** Values passed through: what a variable, a call or arithmetic gives. */
const PASSED: Part[] = [{ type: "passed" }];

/**
 * Text with code in it: Svelte's `{…}`, a JS template's `${…}`, a server
 * template's tags (`{{ … }}`, `<?= … ?>`, `<%= … %>`, Razor's `@Model.Value`
 * and `@(…)`), and their blocks (`{% if %}`, `{{#if}}`, `<% if %>`), which
 * pick what's between them. Their comments (`{# #}`, `{{! }}`, `<%# %>`)
 * hold nothing. In a JS string, the text's escapes are read.
 */
function interpolated(content: string, start: number, end: number, escaped: boolean): Part[] {
  let parts: Part[] = [];
  const runs: Part[][] = [];
  let text: Written = { text: "", at: [] };
  const flush = () => {
    if (text.text) parts.push({ type: "text", ...text });
    text = { text: "", at: [] };
  };
  for (let index = start; index < end; ) {
    const tag = templateTag(content, index, start, end);
    if (tag) {
      flush();
      if (tag.kind === "value") parts.push(...(readExpression(content, tag.from, tag.to) ?? PASSED));
      else if (tag.kind === "block") {
        runs.push(parts);
        parts = [];
      }
      index = tag.end;
    } else if (escaped && content[index] === "\\") {
      index = readEscape(content, index, text);
    } else {
      text.text += content[index];
      text.at.push(index++);
    }
  }
  flush();
  if (!runs.length) return parts;
  return [{ type: "choice", condition: true, options: [...runs, parts].filter((run) => run.length) }];
}

/** PHP that opens, goes on with or closes a block (`if (…):`, `else:`, `endif;`, `} else {`) instead of printing a value. */
const PHP_BLOCK = /^(?:php\b)?\s*(?:(?:if|elseif|else|endif|foreach|endforeach|for|endfor|while|endwhile|switch|case|default|endswitch)\b|\})|[{:]\s*;?\s*$/;

/** Blade's directives that pick what follows: `@if($on)`, `@else`, `@endif`, `@unless(…)`. */
const DIRECTIVE =
  /^@(?:if|elseif|else|endif|unless|endunless|isset|endisset|empty|endempty|auth|endauth|guest|endguest|env|endenv|production|endproduction|can|cannot|canany|endcan|endcannot|endcanany|switch|case|default|endswitch)(?![\w-])[ \t]*/;

/**
 * A template's tag at `index`: a value (`{…}`, `${…}`, `{{ … }}`, `<?= … ?>`,
 * `<%= … %>`, Razor's `@…`), with where its expression is; a block that
 * picks what follows (`{% … %}`, `{{#…}}`, `{{/…}}`, `<% … %>`, PHP's
 * `<?php if (…): ?>`, Blade's `@if(…)`); or a comment.
 */
function templateTag(content: string, index: number, start: number, end: number): { kind: "value" | "block" | "comment"; from: number; to: number; end: number } | null {
  const pair = (open: string, close: string) => {
    if (!content.startsWith(open, index)) return null;
    const to = content.indexOf(close, index + open.length);
    return to < 0 || to + close.length > end ? null : { from: index + open.length, to, end: to + close.length };
  };
  const mustache = pair("{{{", "}}}") ?? pair("{{", "}}");
  if (mustache) {
    const inner = content.slice(mustache.from, mustache.to).trim();
    return { kind: /^[!]|^--/.test(inner) ? "comment" : /^(?:[#/^]|else\b)/.test(inner) ? "block" : "value", ...mustache };
  }
  const control = pair("{%", "%}");
  if (control) return { kind: "block", ...control };
  const note = pair("{#", "#}") ?? pair("<%#", "%>");
  if (note) return { kind: "comment", ...note };
  const php = pair("<?", "?>");
  if (php) return { kind: content[php.from] !== "=" && PHP_BLOCK.test(content.slice(php.from, php.to).trim()) ? "block" : "value", ...trimmed(content, php) };
  const erb = pair("<%", "%>");
  if (erb) return /^[=-]/.test(content[erb.from]) ? { kind: "value", ...trimmed(content, erb) } : { kind: "block", ...erb };
  if (content.startsWith("${", index) || content[index] === "{") {
    const from = index + (content[index] === "$" ? 2 : 1);
    const to = expressionEnd(content, from, "}");
    return to < 0 || to >= end ? null : { kind: "value", from, to, end: to + 1 };
  }
  // Blade's conditionals, where no word comes right before (`@if($on)raised @else flat @endif`).
  const directive = content[index] === "@" && (index === start || !/[\w@]/.test(content[index - 1])) ? DIRECTIVE.exec(content.slice(index, end)) : null;
  if (directive) {
    const open = index + directive[0].length;
    const close = content[open] === "(" ? expressionEnd(content, open + 1, ")") : open - 1;
    return close < 0 || close >= end ? null : { kind: "block", from: index, to: close + 1, end: close + 1 };
  }
  // Razor: `@(…)`, or a name and its members standing alone (`@Model.Surface`). Tailwind's `@md:` is a variant.
  if (content[index] === "@" && (index === start || /[ \t\n\f\r]/.test(content[index - 1]))) {
    if (content[index + 1] === "(") {
      const to = expressionEnd(content, index + 2, ")");
      return to < 0 || to >= end ? null : { kind: "value", from: index + 2, to, end: to + 1 };
    }
    const word = /^@[A-Za-z_]\w*(?:\.[A-Za-z_]\w*|\([^()]*\)|\[[^\]]*\])*(?=[ \t\n\f\r]|$)/.exec(content.slice(index, end))?.[0];
    if (word) return { kind: "value", from: index + 1, to: index + word.length, end: index + word.length };
  }
  return null;
}

/** A tag's expression without its markers: PHP's `=`, `php` and `echo`, ERB's `=` and `-`, a closing `;`. */
function trimmed(content: string, tag: { from: number; to: number; end: number }): { from: number; to: number; end: number } {
  const inner = content.slice(tag.from, tag.to);
  const head = /^\s*(?:[=-]+|php\b(?:\s+echo\b)?|echo\b)?/.exec(inner)?.[0].length ?? 0;
  const tail = /[;-]?\s*$/.exec(inner.slice(head))?.[0].length ?? 0;
  return { from: tag.from + head, to: tag.to - tail, end: tag.end };
}

// -----------------------------------------------------------------------------
// Expressions
// -----------------------------------------------------------------------------

/** One piece of an expression: a string, a template already read into parts, a name or number, or punctuation. */
type Lexeme = ({ type: "string" } & Written) | { type: "template"; parts: Part[] } | { type: "word"; value: string; start: number } | { type: "mark"; value: string };

/** Punctuation longer than a character, longest first. */
const MARKS = ["...", "===", "!==", "?.", "??", "&&", "||", "=>", "==", "!=", "<=", ">=", "**", "++", "--", "<<", ">>"];

/** How tightly each binary operator holds, as in JS. */
const PRECEDENCE = new Map(
  Object.entries({ "??": 1, "||": 2, "&&": 3, "|": 4, "^": 5, "&": 6, "==": 7, "!=": 7, "===": 7, "!==": 7, "<": 8, ">": 8, "<=": 8, ">=": 8, instanceof: 8, in: 8, "<<": 9, ">>": 9, "+": 10, "-": 10, "*": 11, "/": 11, "%": 11, "**": 12 }),
);

/** Functions that join class names, whose arguments are a value's words: `cx("flat", on && "md:raised", { "lg:sunken": big })`. */
const JOINERS = new Set(["clsx", "cx", "cn", "classNames", "classnames", "twMerge", "twJoin"]);

const SPACE: Part[] = [{ type: "text", text: " ", at: [-1] }];
/** What an array becomes as text: its items joined with commas. */
const COMMA: Part[] = [{ type: "text", text: ",", at: [-1] }];

/** An operand: its value, and the items or keys of an array or object written there, for a join or a class joiner. */
interface Operand {
  value: Part[];
  items?: Operand[];
  keys?: Part[][];
  name?: string;
}

/**
 * What a JS expression gives as an attribute's value: strings and templates
 * written whole, conditions (`? :`, `&&`, an object's keys in a class
 * joiner), fallbacks (`??`, `||`), and what `+` and `.join()` put together.
 * Anything else passes a value through. Null when the scanner can't read it,
 * like code written in a string (`\"` outside one).
 */
function readExpression(content: string, start: number, end: number): Part[] | null {
  const lexemes = lex(content, start, end);
  if (!lexemes?.length) return null;
  let index = 0;
  const fail = (): never => {
    throw new Error("unreadable");
  };
  const peek = (offset = 0): Lexeme | undefined => lexemes[index + offset];
  const is = (value: string, offset = 0) => {
    const lexeme = peek(offset);
    return (lexeme?.type === "mark" || lexeme?.type === "word") && lexeme.value === value;
  };
  const eat = (value: string) => {
    if (!is(value)) return false;
    index++;
    return true;
  };
  const expect = (value: string) => {
    if (!eat(value)) fail();
  };

  const assignment = (): Part[] => {
    if ((peek()?.type === "word" && is("=>", 1)) || (is("(") && arrowAhead())) return skipArrow();
    const test = binary(1);
    if (!eat("?")) return test;
    const yes = assignment();
    expect(":");
    return [{ type: "choice", condition: true, options: [yes, assignment()] }];
  };

  const binary = (minimum: number): Part[] => {
    let left = unary();
    for (;;) {
      const lexeme = peek();
      const operator = lexeme?.type === "mark" || lexeme?.type === "word" ? lexeme.value : "";
      const precedence = PRECEDENCE.get(operator);
      if (precedence === undefined || precedence < minimum) return left;
      index++;
      const right = binary(operator === "**" ? precedence : precedence + 1);
      if (operator === "&&") left = [{ type: "choice", condition: true, options: [right, PASSED] }];
      else if (operator === "||" || operator === "??") left = [{ type: "choice", condition: false, options: [left, right] }];
      else left = operator === "+" ? [...left, ...right] : PASSED;
    }
  };

  const unary = (): Part[] => {
    const lexeme = peek();
    const operator = lexeme?.type === "mark" || lexeme?.type === "word" ? lexeme.value : "";
    if (["!", "-", "+", "~", "++", "--", "typeof", "void", "delete", "await", "new"].includes(operator)) {
      index++;
      unary();
      return PASSED;
    }
    return postfix().value;
  };

  const postfix = (): Operand => {
    let operand = primary();
    for (;;) {
      if (eat(".") || eat("?.")) {
        const member = lexemes[index++];
        if (member?.type !== "word") return fail();
        if (member.value === "join" && operand.items && is("(")) {
          const [separator] = list("(", ")");
          operand = { value: join(operand.items, separator ? separator.value : COMMA) };
        } else operand = { value: PASSED };
      } else if (is("(")) {
        const args = list("(", ")");
        operand = { value: operand.name !== undefined && JOINERS.has(operand.name) ? joined(args) : PASSED };
      } else if (eat("[")) {
        assignment();
        expect("]");
        operand = { value: PASSED };
      } else if (peek()?.type === "template") {
        // A tagged template: whatever its tag makes of it.
        index++;
        operand = { value: PASSED };
      } else if (is("!") && !startsOperand(peek(1))) {
        // TypeScript's non-null assertion.
        index++;
      } else if (eat("as") || eat("satisfies")) {
        skipType();
      } else return operand;
    }
  };

  const primary = (): Operand => {
    const lexeme = lexemes[index++] ?? fail();
    if (lexeme.type === "string") return { value: lexeme.text ? [{ ...lexeme, type: "text" }] : [] };
    if (lexeme.type === "template") return { value: lexeme.parts };
    if (lexeme.type === "word") return lexeme.value === "function" || lexeme.value === "class" ? fail() : { value: PASSED, name: lexeme.value };
    if (lexeme.value === "(") {
      let value = assignment();
      while (eat(",")) value = assignment();
      expect(")");
      return { value };
    }
    index--;
    if (is("[")) return { value: PASSED, items: list("[", "]") };
    if (is("{")) return { value: PASSED, keys: objectKeys() };
    return fail();
  };

  /** Items between brackets, separated by commas: an array's, or a call's arguments. */
  const list = (open: string, close: string): Operand[] => {
    expect(open);
    const items: Operand[] = [];
    while (!eat(close)) {
      if (eat(",")) continue;
      if (eat("...")) {
        assignment();
        items.push({ value: PASSED });
      } else items.push(item());
      if (!is(close)) expect(",");
    }
    return items;
  };

  /** An item, keeping what an array or an object written there holds. */
  const item = (): Operand => {
    if (is("[") || is("{")) {
      const saved = index;
      const operand = postfix();
      if (is(",") || is(")") || is("]")) return operand;
      index = saved;
    }
    return { value: assignment() };
  };

  /** An object's keys, each as the words it would add in a class joiner. */
  const objectKeys = (): Part[][] => {
    expect("{");
    const keys: Part[][] = [];
    while (!eat("}")) {
      const key = lexemes[index++] ?? fail();
      if (key.type === "string") keys.push(key.text ? [{ ...key, type: "text" }] : []);
      else if (key.type === "word") keys.push([{ type: "text", text: key.value, at: Array.from({ length: key.value.length }, (_, offset) => key.start + offset) }]);
      else if (key.type === "mark" && key.value === "...") {
        assignment();
        keys.push(PASSED);
      } else if (key.type === "mark" && key.value === "[") {
        assignment();
        expect("]");
        keys.push(PASSED);
      } else fail();
      if (eat(":")) assignment();
      else if (is("(")) fail();
      if (!is("}")) expect(",");
    }
    return keys;
  };

  /** Whether `(` opens an arrow function's parameters. */
  const arrowAhead = (): boolean => {
    let depth = 0;
    for (let ahead = index; ahead < lexemes.length; ahead++) {
      const lexeme = lexemes[ahead];
      if (lexeme.type !== "mark") continue;
      if (lexeme.value === "(") depth++;
      else if (lexeme.value === ")" && --depth === 0) {
        const next = lexemes[ahead + 1];
        return next?.type === "mark" && next.value === "=>";
      }
    }
    return false;
  };

  /** An arrow function, which gives a function, not a value. */
  const skipArrow = (): Part[] => {
    if (eat("(")) skipBalanced();
    else index++;
    expect("=>");
    if (eat("{")) skipBalanced();
    else assignment();
    return PASSED;
  };

  /** Past the bracket that closes the one just opened. */
  const skipBalanced = () => {
    for (let depth = 1; depth > 0; ) {
      const lexeme = lexemes[index++] ?? fail();
      if (lexeme.type !== "mark") continue;
      if (lexeme.value === "(" || lexeme.value === "[" || lexeme.value === "{") depth++;
      else if (lexeme.value === ")" || lexeme.value === "]" || lexeme.value === "}") depth--;
    }
  };

  /** Past a TypeScript type, after `as` or `satisfies`. */
  const skipType = () => {
    for (let depth = 0; index < lexemes.length; index++) {
      const lexeme = lexemes[index];
      if (lexeme.type !== "mark") continue;
      if (["(", "[", "{", "<"].includes(lexeme.value)) depth++;
      else if ([")", "]", "}", ">"].includes(lexeme.value)) {
        if (depth === 0) return;
        depth--;
      } else if (depth === 0 && [",", ";", "?", ":", "=", "&&", "||", "??", "=>"].includes(lexeme.value)) return;
    }
  };

  try {
    const value = assignment();
    return index === lexemes.length ? value : null;
  } catch {
    return null;
  }
}

/** Whether a lexeme can start an operand, so a `!` before it isn't TypeScript's non-null assertion. */
function startsOperand(lexeme: Lexeme | undefined): boolean {
  return lexeme !== undefined && (lexeme.type !== "mark" || ["(", "[", "{", "!", "-", "+", "~", "..."].includes(lexeme.value));
}

/** A class joiner's arguments as a value: each one's words, an object's keys each picked by its condition, spaces between. */
function joined(args: Operand[]): Part[] {
  const words = (operand: Operand): Part[] =>
    operand.keys
      ? operand.keys.flatMap((key, position) => [...(position ? SPACE : []), { type: "choice" as const, condition: true, options: [key, []] }])
      : operand.items
        ? joined(operand.items)
        : operand.value;
  return args.flatMap((arg, position) => [...(position ? SPACE : []), ...words(arg)]);
}

/** An array's `.join(separator)`: its items, each array in it joined with commas, the separator between. */
function join(items: Operand[], separator: Part[]): Part[] {
  return items.flatMap((item, position) => [...(position ? separator : []), ...(item.items ? join(item.items, COMMA) : item.value)]);
}

/** An expression's lexemes, or null when it isn't code: a string that doesn't close, or an escape outside a string. */
function lex(content: string, start: number, end: number): Lexeme[] | null {
  const lexemes: Lexeme[] = [];
  const word = /[\w$@\u0080-\uffff]+/y;
  for (let index = start; index < end; ) {
    const char = content[index];
    word.lastIndex = index;
    if (/\s/.test(char)) {
      index++;
    } else if (content.startsWith("//", index) || content.startsWith("/*", index)) {
      index = commentEnd(content, index);
      if (index > end) return null;
    } else if (char === '"' || char === "'") {
      const string: Written = { text: "", at: [] };
      index++;
      while (index < end && content[index] !== char && content[index] !== "\n") {
        if (content[index] === "\\") index = readEscape(content, index, string);
        else {
          string.text += content[index];
          string.at.push(index++);
        }
      }
      if (index >= end || content[index] !== char) return null;
      lexemes.push({ type: "string", ...string });
      index++;
    } else if (char === "`") {
      const template = readTemplate(content, index, end);
      if (!template) return null;
      lexemes.push({ type: "template", parts: template.parts });
      index = template.end;
    } else if (word.test(content)) {
      const value = content.slice(index, Math.min(word.lastIndex, end));
      lexemes.push({ type: "word", value, start: index });
      index += value.length;
    } else if (char === "\\") {
      return null;
    } else {
      const mark = MARKS.find((entry) => content.startsWith(entry, index)) ?? char;
      lexemes.push({ type: "mark", value: mark });
      index += mark.length;
    }
  }
  return lexemes;
}

/** A template literal from its backtick: its text and the values of its `${}`, and just past its end. Null when it doesn't close by `end`. */
function readTemplate(content: string, start: number, end: number): { parts: Part[]; end: number } | null {
  const parts: Part[] = [];
  let text: Written = { text: "", at: [] };
  const flush = () => {
    if (text.text) parts.push({ type: "text", ...text });
    text = { text: "", at: [] };
  };
  for (let index = start + 1; index < end; ) {
    const char = content[index];
    if (char === "`") {
      flush();
      return { parts, end: index + 1 };
    }
    if (char === "\\") {
      index = readEscape(content, index, text);
    } else if (content.startsWith("${", index)) {
      const close = expressionEnd(content, index + 2, "}");
      if (close < 0 || close >= end) return null;
      flush();
      parts.push(...(readExpression(content, index + 2, close) ?? PASSED));
      index = close + 1;
    } else {
      text.text += char;
      text.at.push(index++);
    }
  }
  return null;
}

/** What a JS escape's letter stands for; a line break after the backslash continues the line. */
const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "0": "\0", "\n": "", "\r": "", " ": "", " ": "" };

/** A code point's escape after the backslash: `xHH`, `uHHHH`, `u{H…}` (as many leading zeros as written). */
const CODE_ESCAPE = /(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|u\{([\da-fA-F]+)\})/y;

/**
 * The JS escape at `index` (its backslash), as the runtime reads it: what it
 * stands for, and where it ends. The one decoder of the scanner: the lint
 * reads a string's value with it, and the build its tokens.
 */
function escapeAt(content: string, index: number): { char: string; end: number } {
  CODE_ESCAPE.lastIndex = index + 1;
  const code = CODE_ESCAPE.exec(content);
  if (code) {
    const point = Number.parseInt(code[1] ?? code[2] ?? code[3], 16);
    return { char: point <= 0x10ffff ? String.fromCodePoint(point) : "", end: index + 1 + code[0].length };
  }
  const next = content[index + 1] ?? "";
  return { char: ESCAPES[next] ?? next, end: index + (next === "\r" && content[index + 2] === "\n" ? 3 : 2) };
}

/** Reads the JS escape at `index` (its backslash) into `into`, each character placed at the backslash, and returns where it ends. */
function readEscape(content: string, index: number, into: Written): number {
  const { char, end } = escapeAt(content, index);
  into.text += char;
  for (let unit = 0; unit < char.length; unit++) into.at.push(index);
  return end;
}

/** Text with its JS escapes read, as the runtime reads a string's. */
function decodeEscapes(text: string): string {
  let decoded = "";
  let from = 0;
  for (let index = text.indexOf("\\"); index >= 0; index = text.indexOf("\\", from)) {
    const { char, end } = escapeAt(text, index);
    decoded += text.slice(from, index) + char;
    from = end;
  }
  return decoded + text.slice(from);
}

/** Where an expression starting at `start` ends: the first of `stops` outside brackets, strings and comments, or -1. */
function expressionEnd(text: string, start: number, stops: string): number {
  let depth = 0;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (char === '"' || char === "'") index = quotedEnd(text, index) - 1;
    else if (char === "`") index = templateEnd(text, index) - 1;
    else if (char === "/" && (text[index + 1] === "/" || text[index + 1] === "*")) index = commentEnd(text, index) - 1;
    else if (depth === 0 && stops.includes(char)) return index;
    else if (char === "(" || char === "[" || char === "{") depth++;
    else if (char === ")" || char === "]" || char === "}") depth--;
  }
  return -1;
}

/** Just past a JS string's closing quote. */
function quotedEnd(text: string, start: number): number {
  let index = start + 1;
  while (index < text.length && text[index] !== text[start] && text[index] !== "\n") index += text[index] === "\\" ? 2 : 1;
  return index + 1;
}

/** Just past a template literal's closing backtick. */
function templateEnd(text: string, start: number): number {
  let index = start + 1;
  while (index < text.length && text[index] !== "`") {
    if (text[index] === "\\") index += 2;
    else if (text.startsWith("${", index)) {
      const close = expressionEnd(text, index + 2, "}");
      if (close < 0) return text.length;
      index = close + 1;
    } else index++;
  }
  return index + 1;
}

function commentEnd(text: string, start: number): number {
  if (text[start + 1] === "/") {
    const end = text.indexOf("\n", start);
    return end < 0 ? text.length : end;
  }
  const end = text.indexOf("*/", start + 2);
  return end < 0 ? text.length : end + 2;
}

// -----------------------------------------------------------------------------
// What a file runs and what it shows
// -----------------------------------------------------------------------------

/** A fenced block's first line: three backticks or tildes or more, indented three spaces at most. */
const FENCE = /^ {0,3}(`{3,}|~{3,})([^\n]*)$/;

/** Formats whose code is JS or TypeScript, and those of them where `<` never opens JSX. */
const SCRIPTS = new Set(["js", "mjs", "cjs", "jsx", "ts", "mts", "cts", "tsx"]);
const WITHOUT_JSX = new Set(["ts", "mts", "cts"]);

/** Markup whose braces hold JS: Svelte's `{…}`, and Astro's and MDX's expressions, where JSX can be too. */
const BRACES = new Set(["svelte", "astro", "mdx"]);

/** Pug's, Slim's and HAML's comment lines, which hide the lines indented under them too. */
const LINE_COMMENTS = new Map([
  ["pug", /^\s*\/\//],
  ["slim", /^\s*\//],
  ["haml", /^\s*(?:-#|\/)/],
]);

/** Words after which an expression starts, so `/` opens a regular expression and `<` JSX. */
const STARTS_EXPRESSION = new Set(["return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await", "default"]);

/** A `<` that opens JSX: a name or a fragment, not a TypeScript type parameter (`<T,>(…)`, `<T extends U>`, `<const T,>`, `type F = <T>(x: T) => T`). */
const OPENS_JSX = /<(?!(?:const|in|out)\s)(?:>|[A-Za-z_$][\w$.:-]*(?![\w$.:-])(?!\s*(?:,|=|extends\b|>\s*\()))/y;

/** A tag's name, up to its attributes or a TSX type argument. */
const TAG_NAME = /[^\s/>{<"'=]*/y;
/** A JS name, keyword or number, or a regular expression's flags. */
const NAME = /[\w$\u0080-\uffff]+/y;

/** A `<script>`'s type when it holds JS: a module, or a JS or TypeScript type. Any other (a template, JSON) holds data. */
const JS_TYPE = /^(?:module|(?:text|application)\/(?:javascript|ecmascript|babel|jsx|typescript|x-typescript))$/i;

/** The text of a JS string or template literal, between its quotes and a template's `${}`. */
interface StringText {
  start: number;
  end: number;
  template: boolean;
  /** Where its string or template literal opens: its quote or backtick. */
  literal: number;
}

/** Where a file's code is only shown (`shown`) and where its JS strings' text is (`strings`), each in order. */
interface Regions {
  shown: [number, number][];
  strings: StringText[];
}

/**
 * What a file runs and what it only shows. `shown`: where a comment hides
 * what it holds, in the language that's there (JS's in JS code, in a
 * `<script>` and in braces that hold JS; CSS's in a `<style>`; a server
 * template's in its tags; HTML's anywhere), a fenced block, and in Markdown
 * a code span. Markup's text, JSX's, a template literal's and Markdown's
 * prose are never JS comments. An attribute where code is shown isn't live;
 * its tokens still get CSS, as Tailwind reads classes there too. `strings`:
 * the text of each JS string and template literal, which the runtime reads
 * with its escapes. Both in order.
 */
function regions(content: string, format: string): Regions {
  const shown: [number, number][] = [];
  const strings: StringText[] = [];
  const markdown = MARKDOWN.has(format);
  const braces = BRACES.has(format);
  const braceJsx = braces && format !== "svelte";

  const hide = (start: number, end: number): number => {
    shown.push([start, end]);
    return end;
  };
  /** Past an HTML comment that opens at `index` and closes by `limit`, hidden; else just past its `<`. */
  const htmlComment = (index: number, limit = content.length): number => {
    const close = content.indexOf("-->", index + 4);
    return close >= 0 && close + 3 <= limit ? hide(index, close + 3) : index + 1;
  };
  const blockComment = (index: number): number => {
    const close = content.indexOf("*/", index + 2);
    return hide(index, close < 0 ? content.length : close + 2);
  };
  const opensJsx = (index: number): boolean => {
    OPENS_JSX.lastIndex = index;
    return OPENS_JSX.test(content);
  };
  /** Code of another format from `start` to `end` (a `<script>`'s, Astro's frontmatter), read as a file of its own; returns `end`. */
  const nested = (start: number, end: number, inner: string): number => {
    const found = regions(content.slice(start, end), inner);
    for (const [from, to] of found.shown) shown.push([start + from, start + to]);
    for (const text of found.strings) strings.push({ start: start + text.start, end: start + text.end, template: text.template, literal: start + text.literal });
    return end;
  };
  /** Where an element's text that opens at `index` ends: its closing tag, which nothing in it can hide. */
  const closingTag = (index: number, name: "script" | "style"): number => {
    const close = new RegExp(`</${name}[\\s/>]`, "gi");
    close.lastIndex = index;
    return close.exec(content)?.index ?? content.length;
  };

  /** JS code from `index` to the end, or with `brace`, to just past the `}` that closes the braces it's in. */
  const script = (index: number, brace: boolean, jsx: boolean): number => {
    let depth = 0;
    // Whether what came last ends an operand, so `/` divides and `<` compares.
    let operand = false;
    while (index < content.length) {
      const char = content[index];
      const next = content[index + 1];
      if (/\s/.test(char)) index++;
      else if (char === "/" && next === "/") index = hide(index, endOfLine(content, index));
      else if (char === "/" && next === "*") index = blockComment(index);
      else if (char === "/" && !operand) {
        const end = regexEnd(index);
        index = end < 0 ? index + 1 : end;
        operand = end >= 0;
      } else if (char === '"' || char === "'") {
        index = string(index);
        operand = true;
      } else if (char === "`") {
        index = template(index, jsx);
        operand = true;
      } else if (char === "<" && content.startsWith("<!--", index)) index = htmlComment(index);
      else if (char === "<" && (next === "<" || next === "=")) {
        // `<<` and `<=`, never JSX.
        index += 2;
        operand = false;
      } else if ((char === "+" || char === "-") && next === char) {
        // `++` and `--` leave an operand one (`s++ < n`) and the start of one still to come.
        index += 2;
      } else if (char === "<" && jsx && !operand && opensJsx(index)) index = element(index);
      else if (char === "{" || char === "}") {
        if (char === "}" && depth === 0 && brace) return index + 1;
        depth += char === "{" ? 1 : -1;
        operand = false;
        index++;
      } else {
        NAME.lastIndex = index;
        if (NAME.test(content)) {
          operand = !STARTS_EXPRESSION.has(content.slice(index, NAME.lastIndex));
          index = NAME.lastIndex;
        } else {
          operand = char === ")" || char === "]";
          index++;
        }
      }
    }
    return index;
  };

  /** A JS string from its quote, its text kept and an HTML comment in it hidden; just past it, or past its line when it doesn't close. */
  const string = (start: number): number => {
    let index = start + 1;
    while (index < content.length && content[index] !== content[start] && content[index] !== "\n") index += content[index] === "\\" ? 2 : 1;
    const end = Math.min(index, content.length);
    strings.push({ start: start + 1, end, template: false, literal: start });
    const text = content.slice(start, end);
    for (let at = text.indexOf("<!--"); at >= 0; ) at = text.indexOf("<!--", htmlComment(start + at, end) - start);
    return index + 1;
  };

  /** A template literal from its backtick: its text kept, its `${}` read as code, an HTML comment in it hidden; just past it. */
  const template = (start: number, jsx: boolean): number => {
    let index = start + 1;
    let text = index;
    let end = -1;
    while (index < content.length && content[index] !== "`") {
      if (content[index] === "\\") index += 2;
      else if (content.startsWith("${", index)) {
        strings.push({ start: text, end: index, template: true, literal: start });
        index = script(index + 2, true, jsx);
        text = index;
      } else if (content.startsWith("<!--", index)) {
        if (end < 0) end = templateEnd(content, start) - 1;
        index = htmlComment(index, end);
      } else index++;
    }
    strings.push({ start: text, end: Math.min(index, content.length), template: true, literal: start });
    return index + 1;
  };

  /** Just past a regular expression literal from its `/`, or -1 when none closes on its line. */
  const regexEnd = (start: number): number => {
    let set = false;
    for (let index = start + 1; index < content.length; index++) {
      const char = content[index];
      if (char === "\n") return -1;
      if (char === "\\") index++;
      else if (char === "[") set = true;
      else if (char === "]") set = false;
      else if (char === "/" && !set) {
        NAME.lastIndex = index + 1;
        return NAME.test(content) ? NAME.lastIndex : index + 1;
      }
    }
    return -1;
  };

  /** A JSX element from its `<`, its children markup and the code in their braces, to just past where it closes. */
  const element = (start: number): number => {
    let depth = 0;
    let index = start;
    do {
      if (content[index] === "<" && content[index + 1] === "/") {
        index = tag(index, true).end;
        depth--;
      } else if (content[index] === "<" && opensJsx(index)) {
        const open = tag(index, true);
        index = open.end;
        if (!open.selfClosing) depth++;
      } else if (content[index] === "{") index = script(index + 1, true, true);
      else if (content.startsWith("<!--", index)) index = htmlComment(index);
      else index++;
    } while (depth > 0 && index < content.length);
    return index;
  };

  /**
   * A tag from its `<` to just past its `>`: its name, and its attributes'
   * values passed by: quoted, a server template's tags, and in braces read
   * as code (JSX's, and Svelte's, Astro's and MDX's tags). A JSX tag also
   * holds JS comments between its attributes, and a TSX type argument after
   * its name (`<Select<Option>`).
   */
  const tag = (start: number, jsx: boolean): { name: string; end: number; selfClosing: boolean } => {
    const from = start + (content[start + 1] === "/" ? 2 : 1);
    TAG_NAME.lastIndex = from;
    TAG_NAME.test(content);
    const name = content.slice(from, TAG_NAME.lastIndex);
    let index = TAG_NAME.lastIndex;
    if (jsx && content[index] === "<") index = typeArgumentEnd(index);
    const code = jsx || braces;
    while (index < content.length) {
      const char = content[index];
      if (char === ">") return { name, end: index + 1, selfClosing: false };
      if (char === "/" && content[index + 1] === ">") return { name, end: index + 2, selfClosing: true };
      if (char === '"' || char === "'") {
        const close = content.indexOf(char, index + 1);
        index = close < 0 ? content.length : close + 1;
      } else if (jsx && char === "/" && content[index + 1] === "/") index = hide(index, endOfLine(content, index));
      else if (jsx && char === "/" && content[index + 1] === "*") index = blockComment(index);
      else if (char === "{" && code) index = script(index + 1, true, jsx && format !== "svelte");
      else if (char === "<" && (content[index + 1] === "?" || content[index + 1] === "%")) index = server(index);
      else index++;
    }
    return { name, end: index, selfClosing: false };
  };

  /** Just past a TSX type argument from its `<`: `<Option>`, `<Map<K, V>>`, `<() => void>`. */
  const typeArgumentEnd = (start: number): number => {
    let depth = 0;
    for (let index = start; index < content.length; index++) {
      const char = content[index];
      if (char === "<") depth++;
      else if (char === ">" && content[index - 1] !== "=" && --depth === 0) return index + 1;
      else if (char === '"' || char === "'") index = quotedEnd(content, index) - 1;
    }
    return content.length;
  };

  /** A server template's tag from its `<` (`<?php … ?>`, `<% … %>`): its code's comments hidden (`//`, `#`, `/* *\/`), `<%# %>` and `<%-- --%>` whole; just past it. */
  const server = (start: number): number => {
    const close = content[start + 1] === "?" ? "?>" : "%>";
    const found = content.indexOf(close, start + 2);
    const stop = found < 0 ? content.length : found;
    const end = Math.min(stop + close.length, content.length);
    if (content.startsWith("<%#", start) || content.startsWith("<%--", start)) return hide(start, end);
    for (let index = start + 2; index < stop; index++) {
      const char = content[index];
      if (char === '"' || char === "'") index = quotedEnd(content, index) - 1;
      else if (char === "#" || (char === "/" && content[index + 1] === "/")) index = hide(index, Math.min(endOfLine(content, index), stop)) - 1;
      else if (char === "/" && content[index + 1] === "*") {
        const comment = content.indexOf("*/", index + 2);
        index = hide(index, comment < 0 || comment + 2 > stop ? stop : comment + 2) - 1;
      }
    }
    return end;
  };

  /** CSS from `index` to `end`, its `</style>`: its comments hidden, Sass's and Less's `//` ones too. */
  const style = (index: number, end: number, sass: boolean): number => {
    while (index < end) {
      const char = content[index];
      if (char === "/" && content[index + 1] === "*") {
        const close = content.indexOf("*/", index + 2);
        index = hide(index, close < 0 || close + 2 > end ? end : close + 2);
      } else if (sass && char === "/" && content[index + 1] === "/") index = hide(index, Math.min(endOfLine(content, index), end));
      else if (char === '"' || char === "'") index = Math.min(quotedEnd(content, index), end);
      else index++;
    }
    return end;
  };

  /** The start of the first blank line after the line at `index`, or the end. */
  const blankLine = (index: number): number => {
    const blank = /\n[ \t]*\r?(?:\n|$)/g;
    blank.lastIndex = index;
    const found = blank.exec(content);
    return found ? found.index + 1 : content.length;
  };

  /** What a line that starts at `index` opens: a fenced block, MDX's `import` or `export`, or a comment line of Pug, Slim or HAML with the lines indented under it. Just past it, or `index`. */
  const lineBlock = (index: number): number => {
    const fence = fenceEnd(content, index, markdown);
    if (fence !== null) return hide(index, fence);
    const line = content.slice(index, endOfLine(content, index));
    // MDX's `import` and `export` run to a blank line.
    if (format === "mdx" && /^(?:import|export)\b/.test(line)) return nested(index, blankLine(index), "tsx");
    if (!LINE_COMMENTS.get(format)?.test(line)) return index;
    const indent = (text: string) => text.length - text.trimStart().length;
    let end = endOfLine(content, index);
    for (let next = end + 1; next < content.length; next = end + 1) {
      const text = content.slice(next, endOfLine(content, next));
      if (text.trim() && indent(text) <= indent(line)) break;
      end = endOfLine(content, next);
    }
    return hide(index, end);
  };

  /** Markup from `index` to the end: its text, tags and comments, and the code and styles it holds. */
  const markup = (index: number): void => {
    while (index < content.length) {
      if (index === 0 || content[index - 1] === "\n") {
        const block = lineBlock(index);
        if (block > index) {
          index = block;
          continue;
        }
      }
      const char = content[index];
      const next = content[index + 1] ?? "";
      if (char === "<" && content.startsWith("<!--", index)) index = htmlComment(index);
      else if (char === "<" && (next === "?" || next === "%")) index = server(index);
      else if (char === "<" && /[A-Za-z]/.test(next)) {
        const open = tag(index, braceJsx);
        const attributes = content.slice(index, open.end);
        index = open.end;
        const name = open.name.toLowerCase();
        if (open.selfClosing) continue;
        if (name === "script" && JS_TYPE.test(/\stype\s*=\s*["']?([^"'\s>]+)/i.exec(attributes)?.[1] ?? "module")) {
          index = nested(index, closingTag(index, "script"), /\slang\s*=\s*["']?[jt]sx\b/i.test(attributes) ? "tsx" : "ts");
        } else if (name === "style") index = style(index, closingTag(index, "style"), /\slang\s*=\s*["']?(?:s[ac]ss|less|styl)/i.test(attributes));
      } else if (markdown && char === "`") {
        const end = codeSpanEnd(content, index);
        if (end !== null) index = hide(index, end);
        else while (content[index] === "`") index++;
      } else if (braces && char === "{") {
        // Svelte closes a block with `{/if}`: no code there.
        const closes = next === "/" && content[index + 2] !== "*" && content[index + 2] !== "/";
        index = closes ? content.indexOf("}", index) + 1 || content.length : script(index + 1, true, braceJsx);
      } else if (format === "vue" && char === "{" && next === "{") index = script(index + 2, true, false);
      else index++;
    }
  };

  if (!format || SCRIPTS.has(format)) script(0, false, !WITHOUT_JSX.has(format));
  else if (format === "astro" && /^---[ \t]*\r?$/.test(content.slice(0, endOfLine(content, 0)))) {
    // Astro's frontmatter, to its closing `---` line.
    const fence = /^---[ \t]*\r?$/m.exec(content.slice(endOfLine(content, 0) + 1));
    markup(nested(0, fence ? endOfLine(content, 0) + 1 + fence.index : content.length, "ts"));
  } else markup(0);
  return { shown, strings };
}

/** Where a fenced block that opens at `start` ends: its closing fence's line, or the end of a Markdown file. Null when no block opens there. */
function fenceEnd(content: string, start: number, markdown: boolean): number | null {
  let end = endOfLine(content, start);
  const open = FENCE.exec(content.slice(start, end).replace(/\r$/, ""));
  if (!open || (open[1][0] === "`" && open[2].includes("`"))) return null;
  const close = new RegExp(`^ {0,3}${open[1][0]}{${open[1].length},}[ \\t\\r]*$`);
  while (end < content.length) {
    const line = end + 1;
    end = endOfLine(content, line);
    if (close.test(content.slice(line, end))) return end;
  }
  return markdown ? content.length : null;
}

/** Where a Markdown code span that opens at `start` ends: the next run of as many backticks, in the same paragraph. Null when none closes it. */
function codeSpanEnd(content: string, start: number): number | null {
  let run = start;
  while (content[run] === "`") run++;
  for (let index = run; ; ) {
    const next = content.indexOf("`", index);
    if (next < 0 || /\n[ \t]*\r?\n/.test(content.slice(index, next))) return null;
    let close = next;
    while (content[close] === "`") close++;
    if (close - next === run - start) return close;
    index = close;
  }
}

function endOfLine(content: string, start: number): number {
  const end = content.indexOf("\n", start);
  return end < 0 ? content.length : end;
}

/** The range an offset is in, of ranges in order. */
function rangeAt(ranges: [number, number][], offset: number): [number, number] | null {
  let low = 0;
  let high = ranges.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (offset < ranges[middle][0]) high = middle - 1;
    else if (offset >= ranges[middle][1]) low = middle + 1;
    else return ranges[middle];
  }
  return null;
}

/** The JS string text an offset is in, of ranges in order. */
function stringAt(ranges: StringText[], offset: number): StringText | null {
  let low = 0;
  let high = ranges.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (offset < ranges[middle].start) high = middle - 1;
    else if (offset >= ranges[middle].end) low = middle + 1;
    else return ranges[middle];
  }
  return null;
}

function skipSpace(text: string, start: number): number {
  let index = start;
  while (index < text.length && /\s/.test(text[index])) index++;
  return index;
}

/** Where each line starts. */
function lineStarts(text: string): number[] {
  const starts = [0];
  for (let index = text.indexOf("\n"); index >= 0; index = text.indexOf("\n", index + 1)) starts.push(index + 1);
  return starts;
}

/** The line (from 0) an offset is on. */
function lineOf(starts: number[], offset: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (starts[middle] <= offset) low = middle;
    else high = middle - 1;
  }
  return low;
}

import { canName, namingOption } from "./names.ts";
import type { Aspect, ParsedValue, SuffixGroup } from "./types.ts";

// The attribute's syntax: `data-<aspect>="<word> <prefix>:<word> …"`. A word is
// a value with an optional suffix after a hyphen (`raised-2`, `red-tint`), a
// suffix alone where the aspect allows it (`muted`), or, only after a prefix, a
// move with an optional share after a slash (`hover:up-2/50`). A prefix is any
// stack of Tailwind variants. Reading it needs no design system, so the toolbar
// runs this in the browser; the build adds what only Tailwind knows (which
// variants exist, and the order they apply in).

/**
 * What the lint finds wrong in an attribute. `parseAttribute` finds what the
 * attribute alone shows; the build adds what takes Tailwind's design system (a
 * variant that doesn't exist, `unknown-prefix`) or the source around the
 * attribute (a value chosen in JSX, `conditional`; one put together, `dynamic`).
 */
export type ProblemCode =
  | "unknown-value"
  | "suffix-misfit"
  | "suffixes-exclude"
  | "two-values"
  | "move-without-prefix"
  | "share-on-position"
  | "bad-share"
  | "repeats-rest"
  | "unknown-prefix"
  | "target-variant"
  | "conditional"
  | "dynamic";

export interface Problem {
  code: ProblemCode;
  severity: "error" | "warning";
  /** The token as written, prefixes included. */
  token: string;
  /** A short sentence that names the attribute and the fix. */
  message: string;
}

/** One token of an attribute: a word behind its prefixes. */
export interface Token {
  /** As written: `md:aria-selected:raised`. */
  raw: string;
  /** Its Tailwind variants, in order: `["md", "aria-selected"]`. */
  variants: string[];
  /** The variants joined with ":", "" at rest. */
  prefix: string;
  /** What follows the prefixes: `raised`. */
  word: string;
  value: ParsedValue;
}

/** Variants that style something other than the element itself, its children or a pseudo-element: an attribute speaks only for its own element. */
export const TARGET_VARIANTS: readonly string[] = Object.freeze([
  "*",
  "**",
  "before",
  "after",
  "placeholder",
  "file",
  "marker",
  "selection",
  "backdrop",
  "first-letter",
  "first-line",
  "details-content",
]);

type Part = ParsedValue["part"];

/**
 * Splits a token on its colons outside [] and (), like Tailwind's `segment()`:
 * its variants, then its word, last. `supports-[display:grid]:raised` is
 * `["supports-[display:grid]", "raised"]`.
 */
export function splitVariants(raw: string): string[] {
  return segment(raw, ":");
}

/**
 * Reads one word, without prefixes: `raised-2`, `up-2/50`, `red-tint`,
 * `caption-muted`, `muted`, `0.25`. When it isn't a word of the aspect, says
 * why: a value that doesn't exist, a suffix where it doesn't fit or more than
 * one, a share on anything but a move.
 */
export function parseWord(aspect: Aspect, word: string): { value: ParsedValue } | { problem: Omit<Problem, "token"> } {
  const fail = (code: ProblemCode, message: string) => ({ problem: { code, severity: "error" as const, message: `${aspect.attribute}: ${message}` } });
  const slash = word.indexOf("/");
  const body = slash < 0 ? word : word.slice(0, slash);
  if (!body) return fail("unknown-value", slash < 0 ? `a token needs a value, like "${aspect.values[0].value}".` : `"${word}" has no value before "/".`);
  const base = baseOf(aspect, body);
  let value: ParsedValue;
  if (base) {
    const takes = suffixesOf(aspect, base.part, base.name);
    const known = [...aspect.suffixes, ...(aspect.moves?.suffixes ?? [])].map((option) => option.value);
    const found = body === base.name ? [] : splitSuffixes(body.slice(base.name.length + 1), known);
    if (!found) return fail("unknown-value", `"${body}" isn't a value: ${base.name} takes ${takes.length ? list(takes.map((suffix) => `-${suffix}`), "or") : "no suffix"}.`);
    if (found.length > 1) return fail("suffixes-exclude", excluding(body, found));
    if (found.length && !takes.includes(found[0])) return fail("suffix-misfit", `"${body}" isn't a value: ${goesWith(aspect, found[0])}.`);
    value = { part: base.part, base: base.name, suffix: found.length ? found[0] : null, share: null };
  } else {
    const found = splitSuffixes(body, aspect.suffixes.map((option) => option.value));
    if (!found) return fail("unknown-value", unknown(aspect, body));
    if (found.length > 1) return fail("suffixes-exclude", excluding(body, found));
    if (!suffixesOf(aspect, "value", null).includes(found[0])) {
      const host = takers(aspect, found[0])[0];
      return fail("suffix-misfit", `"${body}" needs a value before it${host ? `, like "${host}-${body}"` : ""}.`);
    }
    value = { part: "value", base: null, suffix: found[0], share: null };
  }
  if (slash < 0) return { value };
  const share = word.slice(slash + 1);
  if (value.part !== "move") {
    const moves = (aspect.moves?.values ?? []).map((option) => option.value);
    return fail("share-on-position", `only a movement${moves.length ? ` (${list(moves, "or")})` : ""} takes a share after "/", so "${word}" can't: use "${body}".`);
  }
  if (!/^(?:0|[1-9]\d*)$/.test(share) || Number(share) > 100) {
    return fail("bad-share", `the share in "${word}" must be a whole percentage from 0 to 100, like "${body}/50".`);
  }
  return { value: { ...value, share: Number(share) } };
}

/** The word for a value, the inverse of `parseWord`: the move up with the suffix 2 and a share of 50 is `up-2/50`. */
export function formatWord(value: ParsedValue): string {
  const word = [value.base, value.suffix].filter((part) => part !== null).join("-");
  return value.share === null ? word : `${word}/${value.share}`;
}

/**
 * Reads an attribute: its tokens, in the order written, and the problems that
 * show without a design system. HTML's whitespace separates tokens, any run of
 * it as one space; any other space is an error, since CSS doesn't split on it.
 * The order of tokens doesn't matter, nor the order of a token's prefixes: a
 * situation is its conditions. A token with an error of its own is left out of
 * `tokens`; one that's only part of a problem with another (two values in one
 * situation, a prefix that repeats the rest) stays in.
 */
export function parseAttribute(aspect: Aspect, raw: string | null): { tokens: Token[]; problems: Problem[] } {
  const tokens: Token[] = [];
  const problems: Problem[] = [];
  const report = (token: string, code: ProblemCode, message: string, severity: Problem["severity"] = "error") =>
    problems.push({ code, severity, token, message: `${aspect.attribute}: ${message}` });

  const written = new Set<string>();
  for (const item of tokensOf(raw)) {
    if (written.has(item)) {
      report(item, "two-values", `"${item}" is written twice: keep one.`, "warning");
      continue;
    }
    written.add(item);
    // A space CSS doesn't split on joins two tokens into one that matches nothing.
    const space = OTHER_SPACE.exec(item)?.[0].codePointAt(0);
    if (space !== undefined) {
      report(item, "unknown-value", `"${item}" holds U+${space.toString(16).toUpperCase().padStart(4, "0")}, a space that doesn't separate tokens: write a plain space.`);
      continue;
    }
    const variants = splitVariants(item);
    const word = variants.pop() ?? "";
    const prefix = variants.join(":");
    const target = variants.find(targetsElsewhere);
    if (variants.includes("")) {
      report(item, "unknown-prefix", `"${item}" has an empty prefix: remove the extra colon.`);
    } else if (target !== undefined) {
      report(item, "target-variant", `"${item}" styles something other than the element (${target}:), but the attribute only speaks for its own element.`);
    } else if (!word) {
      report(item, "unknown-value", `"${item}" has no value after its prefix.`);
    } else {
      const read = parseWord(aspect, word);
      if ("problem" in read) {
        problems.push({ ...read.problem, token: item });
      } else if (read.value.part === "move" && !prefix) {
        report(item, "move-without-prefix", `"${word}" moves the element, so it needs a prefix: "${movePrefix(aspect, read.value)}:${word}".`);
      } else {
        tokens.push({ raw: item, variants, prefix, word, value: read.value });
      }
    }
  }

  // A suffix written as a token of its own (`red tint`, as the attribute once
  // took it) goes after the value it adjusts.
  for (const problem of problems) {
    if (problem.code !== "suffix-misfit") continue;
    const variants = splitVariants(problem.token);
    const suffix = variants.pop() ?? "";
    const where = situation(variants);
    const join = tokens.map((token) => (situation(token.variants) === where ? joined(aspect, token, suffix) : null)).find((word) => word !== null);
    if (join) problem.message = `${aspect.attribute}: "${suffix}" goes after the value, with a hyphen: "${join}".`;
  }

  // Each situation, a prefix or none, sets one word of each part.
  const situations = new Map<string, Token>();
  for (const token of tokens) {
    const key = `${token.value.part} ${situation(token.variants)}`;
    const first = situations.get(key);
    if (!first) {
      situations.set(key, token);
      continue;
    }
    if (first.word === token.word) {
      report(token.raw, "two-values", `"${token.raw}" is "${first.raw}" written again: keep one.`, "warning");
      continue;
    }
    const join = joined(aspect, first, loneSuffix(token)) ?? joined(aspect, token, loneSuffix(first));
    const what = token.value.part === "move" ? "movements" : "values";
    const where = first.prefix ? `in the same situation (${first.prefix})` : "at rest";
    report(token.raw, "two-values", `"${first.raw}" and "${token.raw}" are two ${what} ${where}: ${join ? `join them as "${join}", or keep one` : "keep one"}.`);
  }

  // A prefix that sets what the element is at rest changes nothing. Only when
  // every prefix of the part does: where one that sets something else meets it,
  // Tailwind's order decides which applies (`raised md:sunken lg:raised`).
  const rest = tokens.find((token) => !token.prefix);
  const resting = rest?.word ?? aspect.restDefault;
  const prefixed = tokens.filter((token) => token.prefix && token.value.part === "value");
  if (resting !== undefined && prefixed.length > 0 && prefixed.every((token) => token.word === resting)) {
    const what = rest ? "the value at rest" : `what the element is at rest (${resting})`;
    for (const token of prefixed) report(token.raw, "repeats-rest", `"${token.raw}" repeats ${what}, so it changes nothing: remove it.`, "warning");
  }
  return { tokens, problems };
}

/** The token at rest, without a prefix (the first, when there are two). Null when the attribute has only prefixed tokens. */
export function restToken(aspect: Aspect, raw: string | null): Token | null {
  return parseAttribute(aspect, raw).tokens.find((token) => !token.prefix) ?? null;
}

/**
 * The attribute with its word at rest replaced, or removed with `null`, and
 * every prefixed token where it was: "flat md:sunken" with "raised" is
 * "raised md:sunken". A misspelled word at rest goes too. Null when nothing is
 * left.
 */
export function withRest(aspect: Aspect, raw: string | null, word: string | null): string | null {
  const next = word?.trim() ? [word.trim()] : [];
  let placed = false;
  const kept = tokensOf(raw).flatMap((item) => {
    // A move without a prefix isn't at rest: it's a mistake of its own, left for the lint.
    if (splitVariants(item).length > 1 || baseOf(aspect, item.split("/")[0])?.part === "move") return [item];
    if (placed) return [];
    placed = true;
    return next;
  });
  return (placed ? kept : [...next, ...kept]).join(" ") || null;
}

/** The attribute with one exact token added at the end or removed, like the toolbar's movements (`hover:up`). Null when nothing is left. */
export function toggleToken(raw: string | null, token: string, on: boolean): string | null {
  const items = tokensOf(raw);
  const next = !on ? items.filter((item) => item !== token) : items.includes(token) ? items : [...items, token];
  return next.join(" ") || null;
}

/** Every word valid at rest: each value followed by it with each suffix it takes, then the suffixes that stand alone. Never a move. */
export function restWords(aspect: Aspect): string[] {
  return [...aspect.values.flatMap((option) => suffixed(aspect, "value", option.value)), ...suffixesOf(aspect, "value", null)];
}

/** Every move with each suffix it takes, without prefix or share: `up`, `up-2`, `up-3`, `down`… */
export function moveWords(aspect: Aspect): string[] {
  return (aspect.moves?.values ?? []).flatMap((option) => suffixed(aspect, "move", option.value));
}

/** Whether a group's suffixes go with `base`, a value, or null for a suffix alone. */
export function groupApplies(group: SuffixGroup, base: string | null): boolean {
  return !group.appliesTo || (base !== null && group.appliesTo.includes(base));
}

/**
 * An attribute's tokens, each with where it starts: what HTML's whitespace
 * separates (space, tab, newline, carriage return, form feed), the characters
 * CSS's `~=` splits on. Any other space stays in a token.
 */
export function tokenSpans(raw: string): { token: string; start: number }[] {
  return Array.from(raw.matchAll(/[^ \t\n\f\r]+/g), (match) => ({ token: match[0], start: match.index }));
}

// -----------------------------------------------------------------------------

/** Whitespace that isn't HTML's: it separates no tokens. */
const OTHER_SPACE = /[^\S \t\n\f\r]/;

/** An attribute's tokens, as written. */
function tokensOf(raw: string | null): string[] {
  return tokenSpans(raw ?? "").map(({ token }) => token);
}

/** A token's situation: its variants in any order, since each is a condition on the element (`md:aria-selected` is `aria-selected:md`). */
function situation(variants: readonly string[]): string {
  return [...variants].sort().join(":");
}

/** Splits on `separator` outside (), [], {} and quotes, like Tailwind's `segment()`. */
function segment(input: string, separator: string): string[] {
  const parts: string[] = [];
  const closing: string[] = [];
  let start = 0;
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char === "\\") {
      index++;
    } else if (char === separator && !closing.length) {
      parts.push(input.slice(start, index));
      start = index + 1;
    } else if (char === '"' || char === "'") {
      // A string runs to its closing quote, whatever it holds.
      while (++index < input.length && input[index] !== char) if (input[index] === "\\") index++;
    } else if (char === "(") {
      closing.push(")");
    } else if (char === "[") {
      closing.push("]");
    } else if (char === "{") {
      closing.push("}");
    } else if (char === closing.at(-1)) {
      closing.pop();
    }
  }
  parts.push(input.slice(start));
  return parts;
}

/** The longest of `items` by `name`. */
function longest<T>(items: T[], name: (item: T) => string): T | undefined {
  return items.reduce<T | undefined>((best, item) => (best === undefined || name(item).length > name(best).length ? item : best), undefined);
}

/** The value or move a word starts with: all of it, or what comes before one of its hyphens. */
function baseOf(aspect: Aspect, body: string): { part: Part; name: string } | undefined {
  const bases = [
    ...aspect.values.map((option) => ({ part: "value" as const, name: option.value })),
    ...(aspect.moves?.values ?? []).map((option) => ({ part: "move" as const, name: option.value })),
  ];
  return longest(bases.filter(({ name }) => body === name || body.startsWith(`${name}-`)), ({ name }) => name);
}

/** Reads `text` as suffixes joined by hyphens, or null when part of it isn't one. */
function splitSuffixes(text: string, names: string[]): string[] | null {
  const name = longest(names.filter((entry) => text === entry || text.startsWith(`${entry}-`)), (entry) => entry);
  if (name === undefined) return null;
  if (name === text) return [name];
  const rest = splitSuffixes(text.slice(name.length + 1), names);
  return rest && [name, ...rest];
}

/** The suffixes a word takes after `base`: a move's, or the value's (those whose group goes with it). A null base is a suffix alone. */
function suffixesOf(aspect: Aspect, part: Part, base: string | null): string[] {
  if (part === "move") return (aspect.moves?.suffixes ?? []).map((option) => option.value);
  if (base === null && !aspect.suffixesAlone) return [];
  return aspect.suffixes
    .map((option) => option.value)
    .filter((suffix) => {
      const group = aspect.suffixGroups.find((entry) => entry.values.includes(suffix));
      return !group || groupApplies(group, base);
    });
}

/** A value or a move, then it with each suffix it takes. */
function suffixed(aspect: Aspect, part: Part, base: string): string[] {
  return [base, ...suffixesOf(aspect, part, base).map((suffix) => `${base}-${suffix}`)];
}

/** The values that take a suffix, then the moves. */
function takers(aspect: Aspect, suffix: string): string[] {
  return [
    ...aspect.values.map((option) => option.value).filter((value) => suffixesOf(aspect, "value", value).includes(suffix)),
    ...(aspect.moves?.values ?? []).map((option) => option.value).filter((move) => suffixesOf(aspect, "move", move).includes(suffix)),
  ];
}

/** Where a suffix goes: "-2 goes only with raised, sunken, up or down", "-tint goes with every value but neutral". */
function goesWith(aspect: Aspect, suffix: string): string {
  const values = aspect.values.map((option) => option.value);
  const taking = takers(aspect, suffix);
  const left = values.filter((value) => !taking.includes(value));
  return taking.every((name) => values.includes(name)) && left.length > 0 && left.length < taking.length
    ? `-${suffix} goes with every value but ${list(left, "and")}`
    : `-${suffix} goes only with ${list(taking, "or")}`;
}

/** For a word with more than one suffix. */
function excluding(body: string, suffixes: string[]): string {
  const distinct = [...new Set(suffixes)].map((suffix) => `-${suffix}`);
  return distinct.length > 1 ? `${list(distinct, "and")} exclude one another in "${body}": keep one.` : `"${body}" repeats ${distinct[0]}: keep one.`;
}

/** The word of an aspect that `body` is a slip away from, if there's one. A number is no slip: `0.3` isn't `0.5` misspelled. */
export function closestWord(aspect: Aspect, body: string): string | undefined {
  return /^[\d.]+$/.test(body) ? undefined : closest(body, [...restWords(aspect), ...moveWords(aspect)]);
}

/** For a word that isn't one: the word it's a slip away from, or what the attribute takes and how an app names one, where it can. */
function unknown(aspect: Aspect, body: string): string {
  const near = closestWord(aspect, body);
  if (near) return `"${body}" isn't a value. Did you mean "${near}"?`;
  const values = aspect.values.map((option) => option.value);
  const alone = suffixesOf(aspect, "value", null);
  const moves = (aspect.moves?.values ?? []).map((option) => option.value);
  return `"${body}" isn't a value. Use ${list(values, "or")}${alone.length ? `, or ${list(alone, "or")} alone` : ""}${moves.length ? `, or after a prefix ${list(moves, "or")}` : ""}${canName(aspect, body) ? `, or name it in the @plugin block, like "${namingOption(aspect, body)}"` : ""}.`;
}

/** The candidate a slip away from `word` (a typo, two letters swapped, a missing hyphen), if there's one. */
function closest(word: string, candidates: string[]): string | undefined {
  const typed = word.toLowerCase();
  const limit = Math.min(word.length > 5 ? 2 : 1, word.length - 1);
  let best: { candidate: string; score: number } | undefined;
  for (const candidate of candidates) {
    const edits = distance(typed, candidate);
    // Of two as close, the one with the same letters: `up2` is `up-2` rather than `up`.
    const score = edits + distance(typed.replaceAll("-", ""), candidate.replaceAll("-", "")) / 100;
    if (edits <= limit && score < (best?.score ?? Infinity)) best = { candidate, score };
  }
  return best?.candidate;
}

/** Edits from one word to another: insertions, deletions, substitutions and swaps of neighbours. */
function distance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

/** "a", "a or b", "a, b or c". */
function list(items: string[], last: "and" | "or"): string {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} ${last} ${items[items.length - 1]}` : (items[0] ?? "");
}

/** The prefix a preset gives a move (`hover` for up, `active` for down), to show where one goes. */
function movePrefix(aspect: Aspect, value: ParsedValue): string {
  for (const preset of aspect.moves?.presets ?? []) {
    const variants = splitVariants(preset.token);
    const word = variants.pop() ?? "";
    if (variants.length && baseOf(aspect, word.split("/")[0])?.name === value.base) return variants.join(":");
  }
  return "hover";
}

/** A suffix written as a token of its own, alone. */
function loneSuffix(token: Token): string | null {
  return token.value.base === null ? token.value.suffix : null;
}

/** `host` and a suffix written apart, as one word: "red" and "tint" are `red-tint`. Null when the host doesn't take it. */
function joined(aspect: Aspect, host: Token, suffix: string | null): string | null {
  const { part, base } = host.value;
  if (suffix === null || part !== "value" || base === null || host.value.suffix !== null || !suffixesOf(aspect, part, base).includes(suffix)) return null;
  return `${host.prefix ? `${host.prefix}:` : ""}${base}-${suffix}`;
}

/**
 * Whether a variant styles something other than the element: one named in
 * TARGET_VARIANTS, or an arbitrary `[…]` selector whose subject isn't `&`
 * (`[&>*]`, `[&_p]`, `[&::before]`, `[>img]`).
 */
function targetsElsewhere(variant: string): boolean {
  if (TARGET_VARIANTS.includes(variant)) return true;
  if (!variant.startsWith("[") || !variant.endsWith("]")) return false;
  // Tailwind reads `_` as a space, and wraps a selector without `&` in `&:is(…)`.
  const selector = variant
    .slice(1, -1)
    .replace(/\\_|_/g, (match) => (match === "_" ? " " : "_"))
    .trim();
  if (/^[>+~]/.test(selector)) return true;
  if (selector.startsWith("@") || !selector.includes("&")) return false;
  return segment(selector, ",").some((item) => {
    // The subject is the last compound selector, after the last combinator outside () and [].
    const subject = topLevel(item).trim().split(/[\s>+~]+/).at(-1) ?? "";
    return !subject.includes("&") || /::|:(?:before|after|first-letter|first-line)(?![\w-])/.test(subject);
  });
}

/** A selector without what's inside its brackets, parentheses and strings. */
function topLevel(selector: string): string {
  let depth = 0;
  let quote = "";
  let kept = "";
  for (let index = 0; index < selector.length; index++) {
    const char = selector[index];
    if (quote) {
      if (char === "\\") index++;
      else if (char === quote) quote = "";
    } else if (char === "\\") {
      index++;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "(" || char === "[") {
      if (!depth) kept += char;
      depth++;
    } else if ((char === ")" || char === "]") && depth) {
      depth--;
      if (!depth) kept += char;
    } else if (!depth) {
      kept += char;
    }
  }
  return kept;
}

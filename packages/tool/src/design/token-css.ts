// The CSS of each token, as the page has it, and the CSS a preview needs that
// the page lacks. Words at rest always have CSS (the Tailwind plugin writes
// them), but a token with a prefix has it only where the code writes it,
// which the Vite plugin reads. So the toolbar reads the page's stylesheets to
// see which tokens they cover, and asks the dev server for the CSS of a value
// a preview shows that the page lacks, quietly skipped without a dev server.
//
// When two situations meet, the one Tailwind applies last wins, and the
// page's CSS has its tokens in that order. So a value that lacks one token
// gets the CSS of all its prefixed tokens, in one answer in that order, and
// that CSS keeps to the previewed elements showing the value: the rest of the
// page shows what the build gives, during the preview and after it.
//
// The same answers tell why the page lacks a token the code has: the build
// refused it (the lint's message comes with the answer), or it compiles, so
// the build never saw it. And they carry the lint's warning on a token that
// compiles (a negated :visited), which the page's CSS can't show. A dev server that runs surfacent/vite from before
// an update has no route for them: it answers the settings but not this, and
// it writes no prefixed token until it restarts.

import { parseAttribute, restWords, type Aspect } from "surfacent-core";

/** The dev server's route: `?aspect=surface&token=md:raised&token=…` → `{ css, problems, warnings }`, or 400 `{ error }` when none compiles. */
const ENDPOINT = "/__surfacent/css";
/** The route every surfacent/vite has served, this one's older versions too: it tells a dev server from before an update from none. */
const SETTINGS = "/__surfacent/settings";
/** The toolbar's own style element in the page's <head>: CSS the page's stylesheets don't have. */
const OWN = "data-surfacent-css";

/** `[data-surface~="md:raised"]` in a selector: the attribute and the token, still escaped. */
const TOKEN_SELECTOR = /\[(data-[\w-]+)~="((?:[^"\\]|\\[\s\S])*)"\]/g;

/** A CSS string's text: `\"` is `"`, `\3a ` is `:`. */
function unescape(text: string): string {
  return text.replace(/\\([0-9a-fA-F]{1,6})\s?|\\([\s\S])/g, (_, hex: string | undefined, char: string) =>
    hex ? String.fromCodePoint(Number.parseInt(hex, 16)) : char,
  );
}

/** A stylesheet's tokens, as read while it had `count` rules. */
type Entry = { count: number; tokens: Set<string> };

/** Each stylesheet's tokens, read again only when its rules change. */
const read = new WeakMap<CSSStyleSheet, Entry>();

function collect(rules: CSSRuleList, into: Set<string>) {
  for (const rule of rules) {
    if ("selectorText" in rule && typeof rule.selectorText === "string") {
      for (const [, attribute, token] of rule.selectorText.matchAll(TOKEN_SELECTOR)) into.add(`${attribute} ${unescape(token)}`);
    }
    // Inside @layer, @media and @supports blocks and nested rules, and @import-ed sheets.
    if ("cssRules" in rule && rule.cssRules) collect(rule.cssRules as CSSRuleList, into);
    if ("styleSheet" in rule && rule.styleSheet) {
      const imported = sheetEntry(rule.styleSheet as CSSStyleSheet);
      for (const token of imported?.tokens ?? []) into.add(token);
    }
  }
}

/** The stylesheet's tokens: the same entry while its rules stay as they were. Null for another origin's, whose rules can't be read. */
function sheetEntry(sheet: CSSStyleSheet): Entry | null {
  let rules: CSSRuleList;
  try {
    rules = sheet.cssRules;
  } catch {
    return null;
  }
  let entry = read.get(sheet);
  if (!entry || entry.count !== rules.length) {
    entry = { count: rules.length, tokens: new Set() };
    collect(rules, entry.tokens);
    read.set(sheet, entry);
  }
  return entry;
}

/** The page's tokens, with the stylesheets' entries they were put together from. */
const pages = new WeakMap<Document, { entries: (Entry | null)[]; tokens: Set<string> }>();

/** Every `<attribute> <token>` the page's own stylesheets have a rule for, put together again only when one changes. The toolbar's own CSS isn't the page's. */
function pageTokens(doc: Document): Set<string> {
  const sheets = [...doc.styleSheets, ...(doc.adoptedStyleSheets ?? [])].filter(
    (sheet) => !(sheet.ownerNode instanceof Element && sheet.ownerNode.hasAttribute(OWN)),
  );
  const entries = sheets.map(sheetEntry);
  const last = pages.get(doc);
  if (last && last.entries.length === entries.length && last.entries.every((entry, index) => entry === entries[index])) return last.tokens;
  const tokens = new Set<string>();
  for (const entry of entries) for (const token of entry?.tokens ?? []) tokens.add(token);
  pages.set(doc, { entries, tokens });
  return tokens;
}

/** Whether the page has a rule for each of `tokens`. Null when it can't tell: no stylesheet it can read has the aspect's words at rest. */
function pageHas(doc: Document, aspect: Aspect, tokens: readonly string[]): boolean | null {
  const known = pageTokens(doc);
  if (!restWords(aspect).some((word) => known.has(`${aspect.attribute} ${word}`))) return null;
  return tokens.every((token) => known.has(`${aspect.attribute} ${token}`));
}

/**
 * Whether the page's stylesheets have a rule for `token` (`[data-surface~="md:raised"]`).
 * Null when it can't tell: no stylesheet it can read has the aspect's words at rest.
 */
export function hasTokenCss(doc: Document, aspect: Aspect, token: string): boolean | null {
  return pageHas(doc, aspect, [token]);
}

/** What holds rules: a stylesheet, or a block in one (`@layer`, `@media`). */
type Container = Pick<CSSGroupingRule, "cssRules" | "insertRule" | "deleteRule">;

/** A piece of the toolbar's CSS, its rules where they are in the page, and the elements it's for. */
type Piece = { scope: string; css: string; rules: { rule: CSSRule; from: Container }[] };

/** The toolbar's CSS in each page: its style element and the pieces in it, by name. */
const added = new WeakMap<Document, { style: HTMLStyleElement; pieces: Map<string, Piece> }>();

/** `css` as the browser reads it, apart from the page. */
function parse(css: string): CSSRuleList {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  return sheet.cssRules;
}

/** A block at-rule's opening, `@media (hover: hover)`: null for any other rule. */
const blockOf = (rule: CSSRule) => ("cssRules" in rule && !("selectorText" in rule) ? rule.cssText.slice(0, rule.cssText.indexOf("{")).trim() : null);

/**
 * Puts `rules` in `into`, in their order, each at-rule's in a block for it
 * that's already there. A new block (or new text in a stylesheet that has one)
 * makes the browser restyle the whole page, where a rule added to a block it
 * has restyles only what it selects, and a drag in the picker shows a new
 * token at each step. So the blocks stay, empty, once their rules go.
 */
function insert(into: Container, rules: CSSRuleList): Piece["rules"] {
  const inserted: Piece["rules"] = [];
  let next = 0;
  for (const rule of rules) {
    const block = blockOf(rule);
    if (block === null) {
      into.insertRule(rule.cssText, next);
      inserted.push({ rule: into.cssRules[next]!, from: into });
    } else {
      // After what came before it in the piece, so the order holds.
      let at = Array.from(into.cssRules).findIndex((entry, index) => index >= next && blockOf(entry) === block);
      if (at < 0) at = into.insertRule(`${block} {}`, into.cssRules.length);
      inserted.push(...insert(into.cssRules[at] as CSSGroupingRule, (rule as CSSGroupingRule).cssRules));
      next = at;
    }
    next += 1;
  }
  return inserted;
}

/** Adds `css` to the page once, by `name`, after its own stylesheets, for the elements `scope` selects. */
export function addCss(doc: Document, name: string, css: string, scope: string) {
  let own = added.get(doc);
  if (!own) {
    const style = doc.createElement("style");
    style.setAttribute(OWN, "");
    own = { style, pieces: new Map() };
    added.set(doc, own);
  }
  const { style, pieces } = own;
  if (pieces.has(name)) return;
  // After the page's stylesheets, those added since too. Moved, the element is read again from its text, which is empty.
  if (style !== doc.head.lastElementChild) {
    doc.head.append(style);
    for (const piece of pieces.values()) piece.rules = insert(style.sheet!, parse(piece.css));
  }
  pieces.set(name, { scope, css, rules: insert(style.sheet!, parse(css)) });
}

/** Takes away the CSS whose elements are gone, or no longer in its scope. The style element and its blocks stay, empty: taking them away would restyle the whole page. */
export function pruneCss(doc: Document) {
  const pieces = added.get(doc)?.pieces;
  for (const [name, piece] of pieces ?? []) {
    if (doc.querySelector(piece.scope)) continue;
    pieces!.delete(name);
    for (const { rule, from } of piece.rules) {
      const index = Array.from(from.cssRules).indexOf(rule);
      if (index >= 0) from.deleteRule(index);
    }
  }
}

/** `css` with the rules of `tokens` kept to the elements `scope` selects, as specific as before: `[data-surface~="md:raised"]:where(<scope>)`. */
function scoped(css: string, aspect: Aspect, tokens: readonly string[], scope: string): string {
  return css.replace(TOKEN_SELECTOR, (selector, attribute: string, token: string) =>
    attribute === aspect.attribute && tokens.includes(unescape(token)) ? `${selector}:where(${scope})` : selector,
  );
}

/** What the dev server answered for some tokens: the CSS of those that compile, the lint's message for each it refused, and its warning on each it compiles with one. */
type Answer = { css: string | null; refused: Map<string, string>; warnings: Map<string, string> };

/** What the dev server answered for each set of tokens, asked once while the answer holds: null for no answer. */
const answers = new Map<string, Promise<Answer | null>>();
/** No dev server answers (a production build, another bundler): nothing more to ask. */
let unavailable = false;
/** The dev server runs surfacent/vite from before an update: it serves the settings, not tokens' CSS. */
let stale = false;

/**
 * Whether the dev server runs surfacent/vite from before an update, found
 * once it was asked for a token's CSS: it has no route for it, and writes no
 * prefixed token until it restarts.
 */
export const devServerStale = () => stale;

/** Asks the settings route whether the dev server that had no answer is surfacent's, from before an update. */
async function checkStale() {
  try {
    const response = await fetch(SETTINGS, { headers: { Accept: "application/json" } });
    const data: unknown = JSON.parse(await response.text());
    if (!response.ok || typeof data !== "object" || data === null) return;
  } catch {
    // No answer, or the app's page: no surfacent dev server.
    return;
  }
  stale = true;
  heard();
}

/**
 * Makes sure the elements `scope` selects show `raw` as the build will once
 * the code has it: when the page lacks the CSS of any of its prefixed tokens,
 * the dev server compiles all of them, in Tailwind's order, and their CSS
 * applies to those elements alone.
 */
export function ensureTokenCss(doc: Document, aspect: Aspect, raw: string | null, scope: string) {
  const tokens = [...new Set(parseAttribute(aspect, raw).tokens.filter((token) => token.prefix).map((token) => token.raw))].sort();
  if (!tokens.length || pageHas(doc, aspect, tokens)) return;
  void tokensCss(aspect, tokens)?.then((answer) => {
    // The element may have left the scope while the server answered.
    if (answer?.css && doc.querySelector(scope)) addCss(doc, scope, scoped(answer.css, aspect, tokens, scope), scope);
  });
}

/**
 * What the dev server said about each token it was asked about (`<aspect> <token>`), as the lint says it:
 * why the build refuses it, or null when it compiles it, and its warning on a token that compiles, or null.
 */
const verdicts = new Map<string, { refused: string | null; warning: string | null }>();
/** The tokens asked about, until the dev server answers. */
const asking = new Set<string>();
/** What to call when the dev server answers about a token, or turns out to be from before an update. */
const listeners = new Set<() => void>();
/** How many such answers have come. */
let answered = 0;

function heard() {
  answered += 1;
  for (const listener of listeners) listener();
}

/** What the dev server says about `token`, asked once: undefined while it can't tell (it's asked now, and `onVerdict` hears its answer, or none answers). */
function verdict(aspect: Aspect, token: string): { refused: string | null; warning: string | null } | undefined {
  const key = `${aspect.key} ${token}`;
  if (verdicts.has(key)) return verdicts.get(key);
  const answer = asking.has(key) ? null : tokensCss(aspect, [token]);
  if (!answer) return undefined;
  asking.add(key);
  void answer.then((found) => {
    asking.delete(key);
    // Refused with the lint's message, or compiled; an answer with neither tells nothing.
    const refused = found?.refused.get(token) ?? (found?.css ? null : undefined);
    if (refused === undefined) return;
    verdicts.set(key, { refused, warning: found?.warnings.get(token) ?? null });
    heard();
  });
  return undefined;
}

/**
 * Why the build refuses `token`, a prefixed token of the aspect, as the lint
 * says it (`"hovr" in "hovr:raised" isn't a Tailwind variant…`), or null
 * when the build compiles it: a token the page has no CSS for that compiles
 * is one the build never saw. Undefined while it can't tell: the dev server
 * is asked now (`onVerdict` hears its answer), or none answers.
 */
export const tokenRefusal = (aspect: Aspect, token: string): string | null | undefined => verdict(aspect, token)?.refused;

/**
 * The lint's warning on `token`, a prefixed token of the aspect the build
 * compiles (`"not-visited:raised" is the same as "raised"…`), or null when
 * there's none. Undefined while it can't tell, as for `tokenRefusal`.
 */
export const tokenWarning = (aspect: Aspect, token: string): string | null | undefined => verdict(aspect, token)?.warning;

/** Calls `listener` each time the dev server answers about a token `tokenRefusal` or `tokenWarning` asked about, or turns out to be from before an update. Returns what stops it. */
export function onVerdict(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** How many answers have come: a view reads `tokenRefusal`, `tokenWarning` and `devServerStale` again when this changes. */
export const verdictCount = () => answered;

function tokensCss(aspect: Aspect, tokens: string[]): Promise<Answer | null> | null {
  const key = [aspect.key, ...tokens].join(" ");
  let answer = answers.get(key);
  if (!answer) {
    if (unavailable) return null;
    answer = fetchCss(aspect, tokens).then(({ answer: found, again }) => {
      if (again) answers.delete(key);
      return found;
    });
    answers.set(key, answer);
  }
  return answer;
}

/** What the dev server answers for `tokens`, or null; `again` when it may answer later. */
async function fetchCss(aspect: Aspect, tokens: string[]): Promise<{ answer: Answer | null; again?: boolean }> {
  const query = new URLSearchParams([["aspect", aspect.key], ...tokens.map((token) => ["token", token])]);
  let response: Response;
  let body: string;
  try {
    response = await fetch(`${ENDPOINT}?${query}`, { headers: { Accept: "application/json" } });
    body = await response.text();
  } catch {
    // No answer at all: the dev server is restarting, or the connection dropped.
    return { answer: null, again: true };
  }
  type Body = { css?: unknown; problems?: unknown; warnings?: unknown; error?: unknown } | null;
  let data: Body = null;
  try {
    data = JSON.parse(body) as Body;
  } catch {
    // Not JSON: a page the server falls back to.
  }
  if (response.status === 404 || typeof data !== "object" || data === null) {
    // Once, whichever of the questions in flight comes back first.
    if (!unavailable) void checkStale();
    unavailable = true;
    return { answer: null };
  }
  if (response.ok && typeof data.css === "string") {
    // The tokens that don't compile, and those that compile with a warning, each with the lint's message.
    return { answer: { css: data.css, refused: messages(data.problems), warnings: messages(data.warnings) } };
  }
  // 500: the dev server's CSS didn't load, which may change.
  if (response.status >= 500) return { answer: null, again: true };
  // 400: none of them compiles, which stays so; its error is the lint's message, one token's when one was asked.
  const refused = new Map<string, string>(response.status === 400 && tokens.length === 1 && typeof data.error === "string" ? [[tokens[0]!, data.error]] : []);
  return { answer: { css: null, refused, warnings: new Map() } };
}

/** The dev server's `[{ token, message }]`, by token. */
function messages(list: unknown): Map<string, string> {
  const found = new Map<string, string>();
  for (const entry of Array.isArray(list) ? (list as unknown[]) : []) {
    const { token, message } = (entry ?? {}) as { token?: unknown; message?: unknown };
    if (typeof token === "string" && typeof message === "string") found.set(token, message);
  }
  return found;
}

// What the picker's controls do to an attribute. Each control edits one part
// of one situation and leaves every other token where it is: the value at
// rest or in a state (one of the aspect's values, with its suffix), a group of
// suffixes, a state's move. A prefixed token no control edits stays as
// written: "flat md:sunken" with raised picked is "raised md:sunken".
// Driven by the registry: nothing here names an aspect.

import { formatWord, moveWords, parseAttribute, parseWord, restToken, restWords, splitVariants, withRest, type Aspect, type ParsedValue, type SuffixGroup, type Token } from "surfacent-core";

/** An attribute's tokens, as written. */
function tokensOf(raw: string | null): string[] {
  return (raw ?? "").split(/\s+/).filter(Boolean);
}

/** A situation as one key, its prefixes in any order: `md:hover` and `hover:md` are one. "" at rest. */
function situation(prefix: string): string {
  return prefix ? splitVariants(`${prefix}:_`).slice(0, -1).sort().join(":") : "";
}

/** The tokens of one part (a value or a move) in one situation, as read. */
function partTokens(aspect: Aspect, raw: string | null, prefix: string, part: ParsedValue["part"]) {
  const key = situation(prefix);
  return parseAttribute(aspect, raw).tokens.filter((token) => token.value.part === part && situation(token.prefix) === key);
}

/** The value in a situation, at rest with "": its value and its suffix, each null when it has none. */
export function valueIn(aspect: Aspect, raw: string | null, prefix = ""): { base: string | null; suffix: string | null } {
  const value = (prefix ? partTokens(aspect, raw, prefix, "value")[0] : restToken(aspect, raw))?.value;
  return { base: value?.base ?? null, suffix: value?.suffix ?? null };
}

/** The value at rest: its value and its suffix, each null when it has none. */
function restOf(aspect: Aspect, raw: string | null): { base: string | null; suffix: string | null } {
  return valueIn(aspect, raw);
}

/** The move in a situation (`up`, `down-2`, `up/50`), or null. */
export function moveIn(aspect: Aspect, raw: string | null, prefix: string): ParsedValue | null {
  return partTokens(aspect, raw, prefix, "move")[0]?.value ?? null;
}

/**
 * What the element is at rest: its value there; with only prefixed tokens, what
 * the aspect is until one applies (corners' concentric); null without the attribute.
 */
export function restValue(aspect: Aspect, raw: string | null): string | null {
  return restOf(aspect, raw).base ?? (raw !== null ? (aspect.restDefault ?? null) : null);
}

/** The word for a value and a suffix, the suffix only where it goes with the value; null for neither. */
function restWord(aspect: Aspect, base: string | null, suffix: string | null): string | null {
  const word = formatWord({ part: "value", base, suffix, share: null });
  return suffix !== null && restWords(aspect).includes(word) ? word : base;
}

/** The word for a move with its distance, where the move takes it, and its share. */
function moveWord(aspect: Aspect, base: string, suffix: string | null, share: number | null): string {
  const word = formatWord({ part: "move", base, suffix, share: null });
  const kept = suffix !== null && moveWords(aspect).includes(word) ? word : base;
  return share === null ? kept : `${kept}/${share}`;
}

/** The attribute with one part of a situation replaced by `word`, or removed with null, every other token as written. */
function withWord(aspect: Aspect, raw: string | null, prefix: string, part: ParsedValue["part"], word: string | null): string | null {
  if (!prefix && part === "value") return withRest(aspect, raw, word);
  const drop = new Set(partTokens(aspect, raw, prefix, part).map((token) => token.raw));
  const next = tokensOf(raw).filter((token) => !drop.has(token));
  if (word) next.push(`${prefix}:${word}`);
  return next.join(" ") || null;
}

/**
 * What picking a value leaves (null for Not set, or Same in a state): that
 * value with the suffix it had, where it still goes, and every other token as
 * written. At rest, the default, what an element is without the attribute,
 * needs no word unless the source writes it.
 */
export function withBase(aspect: Aspect, raw: string | null, source: string | null, base: string | null, prefix = ""): string | null {
  const word = !prefix && base !== null && base === aspect.defaultValue && restOf(aspect, source).base !== base ? null : base;
  return withWord(aspect, raw, prefix, "value", restWord(aspect, word, valueIn(aspect, raw, prefix).suffix));
}

/** What turning the switch value off leaves (corners' concentric): the source's own value at rest, or the one the aspect picks, or none. */
export function switchedOff(aspect: Aspect, raw: string | null, source: string | null): string | null {
  const own = restOf(aspect, source).base;
  return withBase(aspect, raw, source, own !== null && own !== aspect.switchValue ? own : (aspect.switchOffValue ?? null));
}

/** The suffix of `group` the value in a situation has, or null. */
export function suffixIn(aspect: Aspect, raw: string | null, group: SuffixGroup, prefix = ""): string | null {
  const { suffix } = valueIn(aspect, raw, prefix);
  return suffix !== null && group.values.includes(suffix) ? suffix : null;
}

/** What choosing a suffix of `group` leaves (null for none): the value in the situation with it, every other token as written. */
export function withSuffix(aspect: Aspect, raw: string | null, group: SuffixGroup, suffix: string | null, prefix = ""): string | null {
  if (suffix === null && suffixIn(aspect, raw, group, prefix) === null) return raw;
  return withWord(aspect, raw, prefix, "value", restWord(aspect, valueIn(aspect, raw, prefix).base, suffix));
}

/** What choosing a state's move leaves (null for none): the move with the distance and share it had, every other token as written. */
export function withMove(aspect: Aspect, raw: string | null, prefix: string, base: string | null): string | null {
  const own = moveIn(aspect, raw, prefix);
  return withWord(aspect, raw, prefix, "move", base === null ? null : moveWord(aspect, base, own?.suffix ?? null, own?.share ?? null));
}

/**
 * A situation's move as one number, how far it takes the element in shares of
 * a level: + for the aspect's first move (toward the viewer), − for its second.
 * Null without a move: the element goes where another situation takes it,
 * while 0 (`active:down/0`) keeps it where it rests. `shareOf` is a move's
 * share without `/`, its setting's.
 */
export function liftIn(aspect: Aspect, raw: string | null, prefix: string, shareOf: (move: string) => number): number | null {
  const move = moveIn(aspect, raw, prefix);
  const toward = aspect.moves?.values[0]?.value;
  if (!move || move.base === null || toward === undefined) return null;
  const levels = Number(move.suffix ?? 1) || 1;
  // `|| 0`: a share of 0 down is 0, not -0.
  return (move.base === toward ? 1 : -1) * levels * (move.share ?? shareOf(move.base)) || 0;
}

/**
 * The word for a move of `lift` shares of a level, up to one: the move alone at
 * its setting's share, else with its share; 0 is `zero` (the first move, by
 * default) with none. Null for an aspect without moves.
 */
export function liftWord(aspect: Aspect, lift: number, shareOf: (move: string) => number, zero?: string): string | null {
  const [toward, away] = aspect.moves?.values ?? [];
  if (lift === 0) {
    const base = zero ?? toward?.value;
    return base === undefined ? null : `${base}/0`;
  }
  const base = (lift > 0 ? toward : away)?.value;
  if (base === undefined) return null;
  const share = Math.min(100, Math.abs(Math.round(lift)));
  return share === shareOf(base) ? base : `${base}/${share}`;
}

/**
 * What moving the element `lift` shares of a level in a situation leaves, every
 * other token as written: no move with null, and at 0 the move written there
 * (or `zero`) with no share.
 */
export function withLift(aspect: Aspect, raw: string | null, prefix: string, lift: number | null, shareOf: (move: string) => number, zero?: string): string | null {
  const written = moveIn(aspect, raw, prefix)?.base ?? zero ?? undefined;
  return withWord(aspect, raw, prefix, "move", lift === null ? null : liftWord(aspect, lift, shareOf, written));
}

/** What writing `word` in a situation leaves: it takes the place of the value or the move there, as it is one. Unchanged for a word the aspect doesn't have. */
export function withSituationWord(aspect: Aspect, raw: string | null, prefix: string, word: string): string | null {
  const read = parseWord(aspect, word);
  return "value" in read ? withWord(aspect, raw, prefix, read.value.part, word) : raw;
}

/** Every token of a situation, as read, those `shown` turns down aside. */
export function situationTokens(aspect: Aspect, raw: string | null, prefix: string, shown: (token: Token) => boolean = () => true): Token[] {
  const key = situation(prefix);
  return parseAttribute(aspect, raw).tokens.filter((token) => token.prefix && situation(token.prefix) === key && shown(token));
}

/** The attribute with a situation's tokens as `from` has them (none with null), every other token as written. */
export function withSituationOf(aspect: Aspect, raw: string | null, prefix: string, from: string | null): string | null {
  const drop = new Set(situationTokens(aspect, raw, prefix).map((token) => token.raw));
  return [...tokensOf(raw).filter((token) => !drop.has(token)), ...situationTokens(aspect, from, prefix).map((token) => token.raw)].join(" ") || null;
}

/** The prefixed tokens no control edits, kept as written, each once: those `shown` says another control edits (a state's) aside. */
export function keptTokens(aspect: Aspect, raw: string | null, shown: (token: Token) => boolean = () => false): string[] {
  const edited = new Set(
    parseAttribute(aspect, raw)
      .tokens.filter((token) => token.prefix && shown(token))
      .map((token) => token.raw),
  );
  return [...new Set(tokensOf(withRest(aspect, raw, null)))].filter((token) => !edited.has(token));
}

/** Whether two values are the same attribute: the same tokens, in any order. */
function sameValue(a: string | null, b: string | null): boolean {
  const key = (raw: string | null) => [...new Set(tokensOf(raw))].sort().join(" ");
  return key(a) === key(b);
}

/** The change to report for `next`: undefined when it's the source's value again. */
export function changeFor(next: string | null, source: string | null): string | null | undefined {
  return sameValue(next, source) ? undefined : next;
}

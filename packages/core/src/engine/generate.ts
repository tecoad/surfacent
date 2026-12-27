import { aspects } from "../index.ts";
import { splitVariants } from "../syntax.ts";
import type { Aspect } from "../types.ts";
import type { FoundToken } from "./scan.ts";
import type { Engine } from "./variants.ts";

/**
 * The CSS of every token found in the code, for the build to add after the
 * Tailwind plugin's (which writes the words at rest): `@layer base { … }`, a
 * rule per token in Tailwind's order of their prefixes, so when two situations
 * meet the later one applies, as the classes would. Tokens that don't compile
 * (an unknown prefix, a word that isn't one) are left out: the lint says why.
 * Empty when nothing compiles.
 */
export function generate(engine: Engine, tokens: Iterable<FoundToken>): string {
  const unique = new Map<string, FoundToken>();
  for (const found of tokens) unique.set(`${found.aspect.key} ${found.token}`, found);
  // Within a prefix, the aspects' order, as the plugin writes them at rest.
  const compiled = [...unique.values()]
    .sort((a, b) => rank(a.aspect) - rank(b.aspect) || compare(a.aspect.key, b.aspect.key) || compare(a.token, b.token))
    .flatMap(({ aspect, token }) => {
      const result = engine.compile(aspect, token);
      return "css" in result && result.css ? [{ prefix: splitVariants(token).slice(0, -1).join(":"), css: result.css }] : [];
    });
  if (!compiled.length) return "";
  const order = engine.order([...new Set(compiled.map((entry) => entry.prefix))]);
  compiled.sort((a, b) => compareOrder(order.get(a.prefix) ?? null, order.get(b.prefix) ?? null));
  const body = compiled.flatMap((entry) => entry.css.split("\n").map((line) => `  ${line}`));
  return `@layer base {\n${body.join("\n")}\n}\n`;
}

function rank(aspect: Aspect): number {
  const index = aspects.findIndex((entry) => entry.key === aspect.key);
  return index < 0 ? aspects.length : index;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Tailwind's order, prefixes it doesn't know last. */
function compareOrder(a: bigint | null, b: bigint | null): number {
  if (a === null || b === null) return (a === null ? 1 : 0) - (b === null ? 1 : 0);
  return a < b ? -1 : a > b ? 1 : 0;
}

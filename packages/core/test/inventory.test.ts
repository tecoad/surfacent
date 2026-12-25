import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { lintSource, loadEngine } from "../src/engine/index.ts";
import {
  aspects,
  colorFields,
  cssContext,
  DIMMER,
  moveWords,
  PAINT,
  parseWord,
  PREFIX,
  lightFields,
  rangeFields,
  resolveSettings,
  restRules,
  restWords,
  settings,
  settingsToVars,
  settingVar,
  STRICT,
  strictTheme,
  TARGET_VARIANTS,
  toCss,
  transitionRules,
} from "../src/index.ts";
import type { Aspect, ProblemCode } from "../src/index.ts";

// packages/core/src/aspects/AGENTS.md lists every name an app can use. These
// tests keep it exact (nothing the registry defines is missing from it, and
// nothing it lists is gone) and keep every name in the taxonomy it teaches.

const doc = readFileSync(new URL("../src/aspects/AGENTS.md", import.meta.url), "utf8");
const codes = (text = "") => [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1]!);
const section = (title: string) => {
  const start = doc.indexOf(`\n## ${title}\n`);
  assert.ok(start >= 0, `AGENTS.md has no "## ${title}" section`);
  const end = doc.indexOf("\n## ", start + 1);
  return doc.slice(start, end < 0 ? undefined : end);
};
/** The rows of the table in a section whose header has `column`, as their cells, without the header. */
const table = (title: string, column: string) => {
  const tables: string[][][] = [];
  let current: string[][] | undefined;
  for (const line of section(title).split("\n")) {
    if (!line.startsWith("|")) {
      current = undefined;
      continue;
    }
    if (!current) tables.push((current = []));
    current.push(line.split("|").slice(1, -1).map((cell) => cell.trim()));
  }
  const found = tables.find(([header]) => header?.includes(column));
  assert.ok(found, `AGENTS.md's "${title}" has no table with a "${column}" column`);
  return found.slice(2);
};
/** Rows by the name in their first cell. */
const byName = (rows: string[][]) => new Map(rows.map((cells) => [codes(cells[0])[0] ?? cells[0] ?? "", cells]));
const attributeOf = (cell: string | undefined) => aspects.find((aspect) => aspect.attribute === codes(cell)[0]);

const publicVariables = aspects.flatMap((aspect) => Object.keys(aspect.variables));
const configuration = [DIMMER, PAINT, STRICT.variable, ...settings.map((setting) => settingVar(setting.key))];
const options = [STRICT.option, PREFIX.option, ...settings.map((setting) => setting.key)];
const strictNamespaces = strictTheme.map((namespace) => `--${namespace}-*`);
const targetVariants = TARGET_VARIANTS.map((variant) => `${variant}:`);
/** How the tables write a move's share. */
const SHARE = "/<share>";
/** Every check the lint makes, by its code: the type keeps this list whole. */
const CHECKS: Record<ProblemCode, true> = {
  "unknown-value": true,
  "suffix-misfit": true,
  "suffixes-exclude": true,
  "two-values": true,
  "move-without-prefix": true,
  "share-on-position": true,
  "bad-share": true,
  "repeats-rest": true,
  "unknown-prefix": true,
  "target-variant": true,
  conditional: true,
  dynamic: true,
};
const checks = Object.keys(CHECKS);

/** The suffixes that stand alone as words: the text's `muted` and `faint`. */
const alone = (aspect: Aspect) =>
  restWords(aspect).filter((word) => {
    const read = parseWord(aspect, word);
    return "value" in read && read.value.base === null;
  });
const values = (aspect: Aspect) => [...aspect.values.map((option) => option.value), ...alone(aspect)];
const suffixes = (aspect: Aspect) => aspect.suffixes.map((option) => `-${option.value}`);
/** A move, its distances (`-2`) and its share, as the tables write them. */
const moves = (aspect: Aspect) =>
  aspect.moves ? [...aspect.moves.values.map((option) => option.value), ...aspect.moves.suffixes.map((option) => `-${option.value}`), SHARE] : [];

test("the inventory lists every attribute, value, suffix, move, check, variable and setting", () => {
  const missing: string[] = [];
  const need = (where: string, listed: readonly string[], wanted: readonly string[]) => {
    for (const name of wanted) if (!listed.includes(name)) missing.push(`${name} (${where})`);
  };
  const attributes = byName(table("Attributes", "Values"));
  const words = byName(table("Attributes", "Every word"));
  const owned = byName(table("Precedence", "Owns"));
  for (const aspect of aspects) {
    const { attribute } = aspect;
    need("Attributes", [...attributes.keys()], [attribute]);
    const [, valueCell, suffixCell, moveCell] = attributes.get(attribute) ?? [];
    need(`${attribute}'s values`, codes(valueCell), values(aspect));
    need(`${attribute}'s suffixes`, codes(suffixCell), suffixes(aspect));
    need(`${attribute}'s moves`, codes(moveCell), moves(aspect));
    need("Every word", [...words.keys()], [attribute]);
    const [, wordCell, moveWordCell] = words.get(attribute) ?? [];
    need(`${attribute}'s words`, codes(wordCell), restWords(aspect));
    need(`${attribute}'s moves`, codes(moveWordCell), moveWords(aspect));
    need("Precedence", [...owned.keys()], [attribute]);
  }
  need("Variables", table("Variables", "Is").flatMap(([variable]) => codes(variable)), publicVariables);
  const rows = byName(table("Configuration", "Default"));
  need("Configuration", [...rows.keys()], configuration);
  need(`${STRICT.variable}'s option`, codes(rows.get(STRICT.variable)?.[1]), [STRICT.option]);
  need("Configuration's options", [...rows.values()].flatMap((cells) => codes(cells[1])), [PREFIX.option]);
  for (const { key } of settings) need(`${settingVar(key)}'s option`, codes(rows.get(settingVar(key))?.[1]), [key]);
  need("Strict", codes(section("Strict")), strictNamespaces);
  const lint = table("Lint", "Code");
  need("Lint", lint.flatMap((cells) => codes(cells.at(-1))), checks);
  const target = lint.find((cells) => codes(cells.at(-1)).includes("target-variant"));
  need("Lint's target-variant", codes(target?.[0]), targetVariants);
  assert.deepEqual(missing, [], `Add it to packages/core/src/aspects/AGENTS.md: ${missing.join(", ")}`);
});

test("the inventory lists nothing that's gone", () => {
  const gone: string[] = [];
  const known = (where: string, listed: readonly string[], names: readonly string[]) => {
    for (const name of listed) if (!names.includes(name)) gone.push(`${name} (${where})`);
  };
  for (const [first, ...cells] of table("Attributes", "Values")) {
    const aspect = attributeOf(first);
    if (aspect) known(aspect.attribute, codes(cells.join("|")), [...values(aspect), ...suffixes(aspect), ...moves(aspect)]);
    else gone.push(first ?? "");
  }
  for (const [first, wordCell, moveCell] of table("Attributes", "Every word")) {
    const aspect = attributeOf(first);
    if (!aspect) {
      gone.push(first ?? "");
      continue;
    }
    known(`${aspect.attribute}'s words`, codes(wordCell), restWords(aspect));
    known(`${aspect.attribute}'s moves`, codes(moveCell), [...moveWords(aspect), ...(aspect.moves ? [SHARE] : [])]);
  }
  for (const [first] of table("Precedence", "Owns")) if (!attributeOf(first)) gone.push(first ?? "");
  for (const [variable] of table("Variables", "Is")) known("Variables", codes(variable), publicVariables);
  for (const [variable, option] of table("Configuration", "Default")) {
    known("Configuration", codes(variable), configuration);
    known("Configuration", codes(option).filter((name) => /^[a-z][a-z0-9-]*$/.test(name)), options);
  }
  known("Strict", codes(section("Strict")).filter((name) => /^--[\w-]+-\*$/.test(name)), strictNamespaces);
  for (const cells of table("Lint", "Code")) {
    known("Lint", codes(cells.at(-1)), checks);
    if (!codes(cells.at(-1)).includes("target-variant")) continue;
    // Arbitrary variants (`[&>*]:`) are examples: the engine finds those by compiling them.
    known("Lint's target-variant", codes(cells[0]).filter((name) => name.endsWith(":") && !name.startsWith("[")), targetVariants);
  }
  assert.deepEqual(gone, [], `Remove from packages/core/src/aspects/AGENTS.md: ${gone.join(", ")}`);
});

test("the configuration table gives each setting's place in the toolbar, its range and its default", () => {
  const rows = byName(table("Configuration", "Default"));
  for (const setting of settings) {
    const variable = settingVar(setting.key);
    const cells = rows.get(variable);
    assert.ok(cells, `Add it to packages/core/src/aspects/AGENTS.md: ${variable}`);
    const [, , toolbar = "", range = "", fallback = ""] = cells;
    // The toolbar shows a setting that's part of a color, a range or a light under that field's label.
    const field =
      colorFields.find((entry) => Object.values(entry.channels).includes(setting.key)) ??
      rangeFields.find((entry) => Object.values(entry.ends).includes(setting.key)) ??
      lightFields.find((entry) => Object.values(entry.parts).includes(setting.key));
    const label = field?.label ?? setting.label;
    assert.ok(toolbar.includes(label), `${variable}: the toolbar shows it as "${label}", not "${toolbar}"`);
    const unit = setting.unit ?? "";
    if (setting.options) {
      for (const [index, option] of setting.options.entries()) {
        assert.ok(range.includes(`${index} ${option.label}`), `${variable}: its range lists "${index} ${option.label}"`);
      }
    } else {
      const span = `${setting.min} to ${setting.max}${setting.spacingSteps ? " spacing steps" : unit}`;
      assert.ok(range.startsWith(span) && !/^[\d.]/.test(range.slice(span.length)), `${variable}: its range is "${span}", not "${range}"`);
    }
    assert.equal(fallback.split(/[\s,]/)[0], `${setting.default}${unit}`, `${variable}: its default is ${setting.default}${unit}`);
  }
});

test("every custom property the plugin declares or reads is public, configuration, internal or Tailwind's, named by its aspect", () => {
  // The settings on :root, each aspect's own CSS, every word at rest, every
  // move with and without a share, what a hooked class adds, and the easing.
  const css = [
    toCss({ ":root": { ...settingsToVars(resolveSettings()), [STRICT.variable]: "0" } }),
    ...aspects.map((aspect) => {
      const context = cssContext(aspect);
      const moved = moveWords(aspect)
        .flatMap((word) => [word, `${word}/50`])
        .map((word) => {
          const read = parseWord(aspect, word);
          assert.ok("value" in read, `${aspect.attribute}: ${word}`);
          return aspect.rules(read.value, context);
        });
      const hooked = Object.values(aspect.utilityHooks).map((hook) => hook("4px"));
      return [aspect.css(context), restRules(aspect, context), ...moved, ...hooked].map((rules) => toCss(rules)).join("");
    }),
    toCss(transitionRules()),
  ].join("");
  const declared = new Set([
    ...[...css.matchAll(/(?:^|[\s{;])(--[\w-]+)\s*:/g)].map((match) => match[1]!),
    ...[...css.matchAll(/@property (--[\w-]+)/g)].map((match) => match[1]!),
  ]);
  const read = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((match) => match[1]!));
  // Tailwind's own variables, which density follows and a title's weight falls back to.
  const tailwind = /^--(?:spacing|text-(?:xs|sm|base|lg|[2-9]?xl)|tw-[\w-]+)$/;
  // The draft's shapes: `--config-<aspect>-<name>` (and `--config-strict` and `--config-paint`), `--_<aspect>-<name>`.
  const keys = aspects.map((aspect) => aspect.key).join("|");
  const config = new RegExp(`^--config-(?:(?:${keys})-[a-z0-9-]+|strict|paint)$`);
  const internal = new RegExp(`^--_(?:${keys})-[a-z0-9-]+$`);
  const stray = [...new Set([...declared, ...read])].filter(
    (name) => !internal.test(name) && !(config.test(name) && configuration.includes(name)) && !publicVariables.includes(name) && !tailwind.test(name),
  );
  assert.deepEqual(
    stray,
    [],
    `Name them --config-<aspect>-<name> (a setting), --_<aspect>-<name> (internal) or list them in an aspect's variables: ${stray.join(", ")}`,
  );
  for (const name of configuration) assert.match(name, config, `${name}: --config-<aspect>-<name>`);
  for (const name of publicVariables) assert.ok(declared.has(name), `${name} is in an aspect's variables but its CSS doesn't declare it`);
});

test("the inventory teaches the names' shapes as the draft gives them", () => {
  const shapes = table("The mental model", "Shape").map(([shape]) => codes(shape)[0]);
  assert.deepEqual(shapes, ['data-<aspect>="<token> …"', "--<aspect>-<name>", "--config-<aspect>-<name>", "--_<aspect>-<name>"]);
  assert.ok(section("The mental model").includes(`\`${STRICT.variable}\``), `${STRICT.variable}, the one configuration variable without an aspect`);
});

test("each check in the Lint table is what the lint reports for its examples, with its severity", async () => {
  // A project's CSS that loads whole: an unknown prefix is an error there, as in an app.
  const engine = await loadEngine(fileURLToPath(new URL("browser/fixtures/main.css", import.meta.url)));
  for (const [what = "", example = "", severity = "", code = ""] of table("Lint", "Code")) {
    // Code spans, a double-backticked one whole: `` data-surface={`${bp}:raised`} ``.
    const samples = [...example.matchAll(/`` (.+?) ``|`([^`]+)`/g)].map((match) => match[1] ?? match[2]!).filter((sample) => /^data-[a-z]+=/.test(sample));
    assert.ok(samples.length, `${what}: an example`);
    for (const sample of samples) {
      const found = lintSource([engine], "example.tsx", `<div ${sample} />`);
      const problem = found.find((entry) => entry.code === codes(code)[0]);
      assert.ok(problem, `${sample}: the lint reports ${codes(code)[0]}, not ${found.map((entry) => entry.code).join(", ") || "nothing"}`);
      assert.equal(problem.severity, severity.split(/[;,]/)[0]!.trim(), `${sample}: ${what}`);
    }
  }
});

test("each nesting chain's depth is in the inventory, with its aspect", () => {
  for (const aspect of aspects) {
    // nestingChain()'s rules: one per depth, the selector repeated and not once more, and the last one at any depth past it.
    const keys = Object.keys(aspect.css(cssContext(aspect)));
    const chain = (count: number) => Array<string>(count).fill(`[${aspect.attribute}]`).join(" ");
    let depth = 0;
    while (keys.includes(`${chain(depth + 1)}:not(${chain(depth + 2)})`)) depth++;
    if (!depth) continue;
    if (keys.includes(chain(depth + 1))) depth++;
    const title = `### ${aspect.key[0]!.toUpperCase()}${aspect.key.slice(1)}`;
    const start = doc.indexOf(`\n${title}\n`);
    assert.ok(start >= 0, `AGENTS.md has no "${title}"`);
    const own = doc.slice(start, doc.indexOf("\n#", start + 1));
    assert.match(own, new RegExp(`\\b${depth} deep\\b`), `${title}: how deep it stays relative (${depth})`);
  }
});

test("every attribute, setting and public variable is named by its aspect", () => {
  for (const aspect of aspects) {
    assert.equal(aspect.attribute, `data-${aspect.key}`);
    for (const { key } of aspect.settings) assert.ok(key.startsWith(`${aspect.key}-`), `${key} must start with ${aspect.key}-`);
    for (const name of Object.keys(aspect.variables)) assert.ok(name.startsWith(`--${aspect.key}-`), `${name} must start with --${aspect.key}-`);
  }
});

test("the inventory teaches the attributes alone: no classes and no data-response", () => {
  // Settings are named like an aspect and one of its words (color-tint): they go first.
  const prose = options
    .toSorted((a, b) => b.length - a.length)
    .reduce((text, key) => text.replaceAll(key, ""), doc);
  // A class as the API once had them: an aspect and one of its words (surface-raised, color-red-tint, text-caption-muted).
  const classes = aspects.flatMap((aspect) => [...restWords(aspect), ...moveWords(aspect)].map((word) => `${aspect.key}-${word}`));
  const found = classes.filter((name) => new RegExp(`(?<![\\w-])${name.replaceAll(".", "\\.")}(?![\\w.-])`).test(prose));
  assert.deepEqual(found, [], `surfacent has no classes: ${found.join(", ")}`);
  assert.doesNotMatch(doc, /data-response|response-(?:rise|press)/, "the response is gone: interaction is a move in data-surface");
});

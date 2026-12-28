import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  defaultEngine,
  extractAttributes,
  extractTokens,
  findPluginCss,
  formatDiagnostic,
  generate,
  lintProject,
  listFiles,
  loadEngine,
  pluginOptions,
  sourceFilter,
  sourceFolders,
} from "../src/engine/index.ts";
import type { Diagnostic, Engine } from "../src/engine/index.ts";
import { aspects, cssContext, parseWord, resolveSettings, restWords } from "../src/index.ts";
import type { Aspect } from "../src/types.ts";

// The build's engine on a real design system: Tailwind's variants, a
// @custom-variant and surfacent's own plugin, from a CSS file in a temporary
// project. The aspects' declarations come from their `rules`, so these tests
// check where the engine puts them, not what they are.

const repo = fileURLToPath(new URL("../../..", import.meta.url));
const temporary: string[] = [];
let engine: Engine;
let cssFile: string;

/** A temporary project with these files; `tailwindcss` resolves in it when `modules` is set. */
function project(files: Record<string, string>, modules = false): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "surfacent-engine-"));
  temporary.push(root);
  if (modules) fs.symlinkSync(path.join(repo, "node_modules"), path.join(root, "node_modules"));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), content);
  }
  return root;
}

before(async () => {
  const root = project(
    {
      "src/index.css": [
        '@import "tailwindcss";',
        '@custom-variant selected (&[aria-selected="true"]);',
        "/* A project's variant that styles the element's children. */",
        "@custom-variant kids (& > *);",
        '@plugin "./variants.ts";',
        `@plugin "${path.join(repo, "packages/core/src/tailwind.ts")}" {`,
        "  surface-step: 0.05;",
        "}",
      ].join("\n"),
      // A plugin's variants (`addVariant`), as a library adds them.
      "src/variants.ts": 'export default ({ addVariant }: { addVariant: (name: string, selectors: string[]) => void }) => addVariant("hocus", ["&:hover", "&:focus"]);\n',
    },
    true,
  );
  cssFile = path.join(root, "src/index.css");
  engine = await loadEngine(cssFile);
});

after(() => {
  for (const root of temporary) fs.rmSync(root, { recursive: true, force: true });
});

const aspect = (key: string): Aspect => {
  const found = aspects.find((entry) => entry.key === key);
  assert.ok(found, `the registry has ${key}`);
  return found;
};

/** A token's CSS, or the problem's code and message. */
function compile(key: string, token: string): string {
  const result = engine.compile(aspect(key), token);
  return "css" in result ? result.css : `${result.problem.severity} ${result.problem.code}: ${result.problem.message}`;
}

/** The declarations the aspect gives a word, as the engine writes them on the token's own rule. */
function declarations(key: string, word: string): string[] {
  const read = parseWord(aspect(key), word);
  assert.ok("value" in read, word);
  const rules = aspect(key).rules(read.value, cssContext(aspect(key), resolveSettings({ "surface-step": 0.05 })));
  return Object.entries(rules).flatMap(([property, value]) => (typeof value === "string" ? [`${property}: ${value};`] : []));
}

/**
 * Asserts a token's CSS: its at-rules, every rule on its selector (the
 * aspect's `&…` rules add to it), and the aspect's declarations for its word
 * on the selector itself.
 */
function assertRule(key: string, token: string, word: string, selector: string, wrappers: string[] = []) {
  const css = compile(key, token);
  const lines = css.split("\n");
  for (const [depth, wrapper] of wrappers.entries()) assert.equal(lines[depth], `${"  ".repeat(depth)}${wrapper} {`, `${token}: ${css}`);
  const indent = "  ".repeat(wrappers.length);
  const rules = lines.filter((line) => line.startsWith(indent) && !line.startsWith(`${indent} `) && line.endsWith(" {") && !line.trim().startsWith("@"));
  assert.ok(rules.length, `${token} has rules:\n${css}`);
  for (const rule of rules) assert.ok(rule.startsWith(`${indent}${selector}`), `${token}'s rule ${rule.trim()} is on ${selector}`);
  const own = lines.indexOf(`${indent}${selector} {`);
  const body = own < 0 ? [] : lines.slice(own + 1, lines.indexOf(`${indent}}`, own)).map((line) => line.trim());
  for (const declaration of declarations(key, word)) assert.ok(body.includes(declaration), `${token} declares ${declaration}:\n${css}`);
}

test("a prefix becomes conditions on the element's own rule, each token one attribute selector", () => {
  assert.equal(engine.complete, true);
  assert.equal(engine.error, null);
  assertRule("surface", "md:raised", "raised", '[data-surface~="md:raised"]', ["@media (min-width: 48rem)"]);
  assertRule("surface", "md:aria-selected:raised", "raised", '[data-surface~="md:aria-selected:raised"]:where([aria-selected="true"])', [
    "@media (min-width: 48rem)",
  ]);
  assertRule("color", "group-hover/card:accent", "accent", '[data-color~="group-hover/card:accent"]:where(:is(:where(.group\\/card):hover *))', [
    "@media (hover: hover)",
  ]);
  assertRule("text", "peer-checked:caption", "caption", '[data-text~="peer-checked:caption"]:where(:is(:where(.peer):checked ~ *))');
  // The project's @custom-variant.
  assertRule("surface", "selected:raised", "raised", '[data-surface~="selected:raised"]:where([aria-selected="true"])');
  assertRule("text", "data-[state=open]:caption-muted", "caption-muted", '[data-text~="data-[state=open]:caption-muted"]:where([data-state="open"])');
  assertRule("corner", "md:0.25", "0.25", '[data-corner~="md:0.25"]', ["@media (min-width: 48rem)"]);
  assertRule("text", "in-focus:muted", "muted", '[data-text~="in-focus:muted"]:where(:where(:focus) *)');
  assertRule("density", "md:aria-[current=page]:group-hover/nav:tight", "tight", '[data-density~="md:aria-[current=page]:group-hover/nav:tight"]:where(:is(:where(.group\\/nav):hover [aria-current="page"]))', [
    "@media (min-width: 48rem)",
    "@media (hover: hover)",
  ]);
  // Quotes in a token stay inside its string.
  assertRule("surface", 'aria-[label="a:b"]:raised', "raised", '[data-surface~="aria-[label=\\"a:b\\"]:raised"]:where([aria-label="a:b"])');
  // A word at rest has no condition: it's the rule the Tailwind plugin writes.
  assertRule("surface", "raised", "raised", '[data-surface~="raised"]');
});

test("a plugin's variants are prefixes too", () => {
  assertRule("surface", "hocus:raised", "raised", '[data-surface~="hocus:raised"]:where(:hover, :focus)');
});

test("a move applies only where the element is enabled", () => {
  const when = aspect("surface").moves?.when;
  assert.ok(when, "the surface's moves have a condition");
  assertRule("surface", "hover:up", "up", `[data-surface~="hover:up"]:where(:hover):where(${when})`, ["@media (hover: hover)"]);
  assertRule("surface", "active:down-2/100", "down-2/100", `[data-surface~="active:down-2/100"]:where(:active):where(${when})`);
});

test("a variant made of two rules gives the token both", () => {
  const css = compile("surface", "not-hover:sunken");
  assert.match(css, /^\[data-surface~="not-hover:sunken"\]:where\(:not\(:hover\)\) \{$/m);
  assert.match(css, /^@media not all and \(hover: hover\) \{\n {2}\[data-surface~="not-hover:sunken"\] \{$/m);
});

test("a prefix the design system doesn't know, or one that styles something else, doesn't compile", () => {
  assert.equal(compile("surface", "hovr:raised"), `error unknown-prefix: data-surface: "hovr" in "hovr:raised" isn't a Tailwind variant or one of this project's. Did you mean "hover"?`);
  assert.equal(compile("color", "md:fcous:accent"), `error unknown-prefix: data-color: "fcous" in "md:fcous:accent" isn't a Tailwind variant or one of this project's. Did you mean "focus"?`);
  assert.equal(compile("surface", "*:raised"), `error target-variant: data-surface: "*:raised" styles something other than the element (*:), but the attribute only speaks for its own element.`);
  assert.equal(compile("surface", "before:raised"), `error target-variant: data-surface: "before:raised" styles something other than the element (before:), but the attribute only speaks for its own element.`);
  // Only the design system knows where a project's variant points.
  assert.equal(compile("surface", "md:kids:raised"), `error target-variant: data-surface: "md:kids:raised" styles something other than the element (kids:), but the attribute only speaks for its own element.`);
  // What the attribute shows by itself comes first.
  assert.match(compile("surface", "hover:rasied"), /^error unknown-value: /);
  assert.equal(compile("surface", "raised md:sunken"), `error unknown-value: data-surface: "raised md:sunken" isn't one token.`);
});

test("prefixes take Tailwind's order, so the later of two situations applies", () => {
  const order = engine.order(["md", "aria-selected", "active", "hover", "", "hovr"]);
  const rank = (prefix: string) => order.get(prefix) ?? null;
  assert.equal(rank("hovr"), null);
  assert.ok(rank("") !== null && rank("hover") !== null && rank("active") !== null && rank("aria-selected") !== null && rank("md") !== null);
  assert.ok(rank("")! < rank("hover")!);
  assert.ok(rank("hover")! < rank("active")!);
  assert.ok(rank("active")! < rank("aria-selected")!);
  assert.ok(rank("aria-selected")! < rank("md")!);

  const css = generate(engine, [
    { aspect: aspect("surface"), token: "md:sunken" },
    { aspect: aspect("surface"), token: "aria-selected:raised" },
    { aspect: aspect("surface"), token: "active:down" },
    { aspect: aspect("surface"), token: "hover:up" },
    { aspect: aspect("surface"), token: "hover:up" },
    { aspect: aspect("surface"), token: "hovr:raised" },
  ]);
  assert.ok(css.startsWith("@layer base {\n") && css.endsWith("\n}\n"), css);
  const at = (token: string) => css.indexOf(`[data-surface~="${token}"]`);
  assert.ok(at("hover:up") >= 0 && at("hover:up") < at("active:down") && at("active:down") < at("aria-selected:raised") && at("aria-selected:raised") < at("md:sunken"), css);
  assert.equal(css.split('[data-surface~="hover:up"]').length - 1, 1, "a token written twice gets its CSS once");
  assert.equal(at("hovr:raised"), -1, "a token that doesn't compile is left out");
  assert.equal(generate(engine, []), "");
});

test("the plugin writes every word at rest, and the build's prefixed rules follow them in the same layer", async () => {
  const { compile, optimize } = await import("@tailwindcss/node");
  const compiler = await compile(fs.readFileSync(cssFile, "utf8"), { base: path.dirname(cssFile), onDependency: () => {} });
  const plugin = compiler.build([]);
  for (const entry of aspects) {
    for (const word of restWords(entry)) assert.ok(plugin.includes(cssContext(entry).is(word)), `${entry.key}: ${word}`);
  }
  // What the Vite plugin appends to that CSS, as a bundler reads the whole: valid, and in order.
  const tokens = extractTokens('<a data-surface="flat aria-selected:raised md:sunken hover:up active:down" data-corner="0.25 md:1.5" data-color="data-checked:accent" />');
  const warnings: unknown[] = [];
  const warn = console.warn;
  console.warn = (...args: unknown[]) => void warnings.push(args);
  let css: string;
  try {
    css = optimize(`${plugin}\n${generate(engine, tokens)}`).code;
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(warnings, []);
  const order = (...selectors: string[]) => {
    const at = selectors.map((selector) => css.indexOf(selector));
    assert.ok(at.every((index, position) => index >= 0 && (position === 0 || index > at[position - 1])), `${selectors.join(" < ")}: ${at.join(", ")}`);
  };
  order("[data-surface] {", '[data-surface~="flat"]', '[data-surface~="hover:up"]', '[data-surface~="active:down"]', '[data-surface~="aria-selected:raised"]', '[data-surface~="md:sunken"]');
  order('[data-corner~="0.25"]', '[data-corner~="md:1.5"]');
  order('[data-color~="accent"]', '[data-color~="data-checked:accent"]');
  // The base layer, where the attribute's !important beats any utility's.
  const blocks: { prelude: string; body: string }[] = [];
  for (let index = 0, depth = 0, start = 0, open = 0; index < css.length; index++) {
    if (css[index] === "{" && depth++ === 0) open = index;
    else if (css[index] === "}" && --depth === 0) {
      blocks.push({ prelude: css.slice(start, open).trim(), body: css.slice(open + 1, index) });
      start = index + 1;
    } else if (css[index] === ";" && depth === 0) start = index + 1;
  }
  const holding = blocks.filter((entry) => entry.body.includes("~="));
  assert.ok(holding.length > 0 && holding.every((entry) => entry.prelude === "@layer base"), holding.map((entry) => entry.prelude).join(", "));
});

test("a project with a Tailwind prefix writes its attributes without it", async () => {
  const root = project({ "index.css": `@import "tailwindcss" prefix(tw);\n@plugin "${path.join(repo, "packages/core/src/tailwind.ts")}" {\n  prefix: tw;\n}\n` }, true);
  const prefixed = await loadEngine(path.join(root, "index.css"));
  assert.equal(prefixed.complete, true);
  assert.deepEqual(prefixed.warnings, []);
  const hover = prefixed.compile(aspect("surface"), "hover:up");
  assert.ok("css" in hover && hover.css.includes('[data-surface~="hover:up"]:where(:hover)'), JSON.stringify(hover));
  const written = prefixed.compile(aspect("surface"), "tw:hover:up");
  assert.ok("problem" in written);
  assert.equal(written.problem.message, `data-surface: "tw:" is the project's Tailwind prefix, which attributes don't take: write "hover:up".`);
  const order = prefixed.order(["", "hover", "md"]);
  assert.ok(order.get("")! < order.get("hover")! && order.get("hover")! < order.get("md")!);
});

test("a @plugin block that doesn't repeat Tailwind's prefix is pointed out: density writes the scale under the block's", async () => {
  assert.deepEqual(engine.warnings, []);
  const plugin = `@plugin "${path.join(repo, "packages/core/src/tailwind.ts")}"`;
  const warnings = async (css: string) => (await loadEngine(path.join(project({ "index.css": css }, true), "index.css"))).warnings;
  assert.deepEqual(await warnings(`@import "tailwindcss" prefix(tw);\n${plugin};\n`), [
    "Tailwind's classes take the prefix tw: here, and surfacent's @plugin block doesn't say so: add `prefix: tw;` to it, so density rescales Tailwind's --tw-spacing and tw:p-4, tw:gap-2 and tw:text-sm follow it.",
  ]);
  assert.deepEqual(await warnings(`@import "tailwindcss";\n${plugin} {\n  prefix: tw;\n}\n`), [
    "surfacent's @plugin block says `prefix: tw;`, but Tailwind's classes take no prefix here: remove it, so density rescales Tailwind's --spacing and p-4, gap-2 and text-sm follow it.",
  ]);
  // Quoted, as Tailwind reads it too.
  assert.deepEqual(await warnings(`@import "tailwindcss" prefix(tw);\n${plugin} {\n  prefix: "tw";\n}\n`), []);
});

test("tokens with a prefix are found in any text: attributes, props, strings and keys", () => {
  const found = (content: string) =>
    extractTokens(content)
      .map(({ aspect, token }) => `${aspect.key} ${token}`)
      .sort();
  assert.deepEqual(found('<button data-surface="raised hover:up active:down" data-color="accent">'), ["surface active:down", "surface hover:up"]);
  assert.deepEqual(found('<Tab surface="aria-selected:raised" text="caption-muted aria-selected:caption" />'), ["surface aria-selected:raised", "text aria-selected:caption"]);
  assert.deepEqual(found('const moves = ["hover:up-2/50", \'data-dragging:down\'];'), ["surface data-dragging:down", "surface hover:up-2/50"]);
  assert.deepEqual(found('const props = { "data-corner": "0 md:1", "md:aria-[current=page]:group-hover/nav:raised": true };'), [
    "corner md:1",
    "surface md:aria-[current=page]:group-hover/nav:raised",
  ]);
  assert.deepEqual(found("<div\n  data-surface=\"flat\n    md:sunken\"\n  data-text='muted\\nmd:body'>"), ["surface md:sunken", "text md:body"]);
  assert.deepEqual(found("<div data-density=\"tight lg:same\" data-corner='0.25 md:1.5' data-color=\"neutral group-hover:accent-tint\">"), [
    "color group-hover:accent-tint",
    "corner md:1.5",
    "density lg:same",
  ]);
  // Words at rest always have CSS, Tailwind's classes aren't tokens, and what code puts together isn't there to find.
  assert.deepEqual(found('<div className="md:flex hover:bg-red-500 aria-selected:font-medium" data-surface={`${bp}:raised`} />'), []);
  // Neither is a word that isn't one, nor a share out of range.
  assert.deepEqual(found('data-surface="md:shiny hover:up/150 hover:raised/50 md:up-4"'), []);
});

test("attributes are found with their values: written whole, picked by a condition, or put together", () => {
  const found = (content: string) => extractAttributes(content).map(({ aspect, raw, line, column, kind, literals }) => ({ aspect: aspect.key, raw, line, column, kind, literals }));
  const source = [
    "<div data-surface=\"raised md:sunken\" data-color='accent'>",
    '  <span data-text={"caption"} data-corner={`0 md:1`} />',
    '  <button data-surface={on ? "raised" : "flat"} />',
    "  <a data-surface={`${bp}:raised`} />",
    "  <Card data-surface={surface} data-density={density ?? \"tight\"} />",
    "</div>",
    'const props = { "data-surface": "md:raised", "data-text": selected && "body" };',
    "type Props = { \"data-surface\"?: string };",
  ].join("\n");
  assert.deepEqual(found(source), [
    { aspect: "surface", raw: "raised md:sunken", line: 1, column: 6, kind: "static", literals: ["raised md:sunken"] },
    { aspect: "color", raw: "accent", line: 1, column: 38, kind: "static", literals: ["accent"] },
    { aspect: "text", raw: '"caption"', line: 2, column: 9, kind: "static", literals: ["caption"] },
    { aspect: "corner", raw: "`0 md:1`", line: 2, column: 31, kind: "static", literals: ["0 md:1"] },
    { aspect: "surface", raw: 'on ? "raised" : "flat"', line: 3, column: 11, kind: "conditional", literals: ["raised", "flat"] },
    { aspect: "surface", raw: "`${bp}:raised`", line: 4, column: 6, kind: "dynamic", literals: [] },
    // A word written beside a value passed through is written whole.
    { aspect: "density", raw: 'density ?? "tight"', line: 5, column: 32, kind: "static", literals: ["tight"] },
    { aspect: "surface", raw: '"md:raised"', line: 7, column: 18, kind: "static", literals: ["md:raised"] },
    { aspect: "text", raw: 'selected && "body"', line: 7, column: 47, kind: "conditional", literals: ["body"] },
  ]);
  // Vue binds an expression with a colon; Svelte puts code in braces inside the quotes; HTML can leave quotes out.
  assert.deepEqual(found(`<div :data-surface="on ? 'raised' : 'flat'" data-text=muted>`), [
    { aspect: "surface", raw: "on ? 'raised' : 'flat'", line: 1, column: 7, kind: "conditional", literals: ["raised", "flat"] },
    { aspect: "text", raw: "muted", line: 1, column: 45, kind: "static", literals: ["muted"] },
  ]);
  assert.deepEqual(
    found('<div data-surface="md:{step}" data-text="caption {extra}">').map(({ kind }) => kind),
    ["dynamic", "static"],
  );
});

test("the lint finds the problems in a project's files, with their file and line", () => {
  const root = project({
    "unknown-value.tsx": '<div data-surface="rasied" />',
    "suffix-misfit.tsx": '<div\n  data-surface="flat-2"\n  data-color="neutral-tint" />',
    "suffixes-exclude.tsx": '<p data-text="caption-muted-faint" />',
    "two-values.tsx": '<div data-surface="flat raised" data-corner="0 md:1 md:2" />',
    "move-without-prefix.tsx": '<div data-surface="raised up" />',
    "repeats-rest.tsx": '<div data-surface="raised hover:raised" data-color="accent hover:accent" />',
    "share-on-position.tsx": '<div data-surface="raised/50" />',
    "unknown-prefix.tsx": '<div data-surface="hovr:raised" />',
    "target-variant.tsx": '<ul data-surface="*:raised" data-color="before:accent" />',
    "conditional.tsx": 'export const Tab = ({ on }) => <button data-surface={on ? "raised" : "flat"} />;',
    "dynamic.tsx": "export const Card = ({ bp }) => <div data-surface={`${bp}:raised`} />;",
    "clean.tsx": [
      '<a data-surface="md:aria-[current=page]:group-hover/nav:raised hover:up active:down" />',
      '<div data-surface="flat selected:raised" data-text="muted aria-[current=page]:body" />',
      "<Card data-surface={surface} />",
    ].join("\n"),
    "clean.vue": `<template><div :data-surface="'raised'" data-corner="0 md:1" /></template>`,
    "clean.html": '<div data-density="tight lg:same" data-corner="0.25 md:1.5"></div>',
    // Docs hold examples; ignored and installed files aren't the project's.
    "README.md": '<div data-surface="rasied">',
    "ignored/broken.tsx": '<div data-surface="rasied" />',
    "node_modules/library/index.tsx": '<div data-surface="rasied" />',
    ".gitignore": "ignored/\n",
  });
  const diagnostics = lintProject({ root, engines: [engine] });
  const short = (diagnostic: Diagnostic) =>
    `${path.relative(root, diagnostic.file)}:${diagnostic.line}:${diagnostic.column} ${diagnostic.severity} ${diagnostic.code}`;
  // The repeat and the tokens put together are warnings: every other file fails
  // `surfacent lint`. Each
  // token's problem is where the token is; the value's own, where the attribute is.
  assert.deepEqual(diagnostics.map(short), [
    "conditional.tsx:1:40 error conditional",
    "dynamic.tsx:1:38 warning dynamic",
    "move-without-prefix.tsx:1:27 error move-without-prefix",
    "repeats-rest.tsx:1:27 warning repeats-rest",
    "repeats-rest.tsx:1:60 warning repeats-rest",
    "share-on-position.tsx:1:20 error share-on-position",
    "suffix-misfit.tsx:2:17 error suffix-misfit",
    "suffix-misfit.tsx:3:15 error suffix-misfit",
    "suffixes-exclude.tsx:1:15 error suffixes-exclude",
    "target-variant.tsx:1:19 error target-variant",
    "target-variant.tsx:1:41 error target-variant",
    "two-values.tsx:1:25 error two-values",
    "two-values.tsx:1:53 error two-values",
    "unknown-prefix.tsx:1:20 error unknown-prefix",
    "unknown-value.tsx:1:20 error unknown-value",
  ]);
  const message = (file: string) => diagnostics.find((diagnostic) => diagnostic.file === path.join(root, file))?.message;
  assert.equal(message("conditional.tsx"), 'data-surface: a condition picks the value; write the state as a prefix instead, like data-surface="flat aria-pressed:raised".');
  assert.equal(
    message("dynamic.tsx"),
    "data-surface: tokens put together in code (`${bp}:raised`) get no CSS, like Tailwind classes built from parts: write each token whole.",
  );
  assert.equal(message("unknown-prefix.tsx"), `data-surface: "hovr" in "hovr:raised" isn't a Tailwind variant or one of this project's. Did you mean "hover"?`);
  assert.equal(message("unknown-value.tsx"), `data-surface: "rasied" isn't a value. Did you mean "raised"?`);
  assert.equal(
    formatDiagnostic(diagnostics.find((diagnostic) => diagnostic.code === "unknown-value")!, root),
    `unknown-value.tsx:1:20  error    data-surface: "rasied" isn't a value. Did you mean "raised"?`,
  );
});

test("each problem is placed where its token is written, in a value over several lines too", () => {
  const root = project({
    "Multi.tsx": ["export const M = ({ on }) => (", "  <div", '    data-surface="flat', "      md:sunken", '      rasied hovr:up"', '    data-color={on ? "accent" : "neutral-tint"}', "  />", ");"].join("\n"),
  });
  assert.deepEqual(
    lintProject({ root, engines: [engine] }).map(({ line, column, code }) => `${line}:${column} ${code}`),
    // The condition is the whole value's: where the attribute is.
    ["5:7 unknown-value", "5:14 unknown-prefix", "6:5 conditional", "6:34 suffix-misfit"],
  );
});

test("an unknown prefix only warns when the engine may not know the project's variants", async () => {
  const root = project({ "tab.tsx": '<button data-surface="selected:raised hovr:up" />' });
  const known = lintProject({ root, engines: [engine] });
  assert.deepEqual(
    known.map(({ severity, code }) => `${severity} ${code}`),
    ["error unknown-prefix"],
  );
  // Tailwind's variants alone: the project's `selected:` may be one of its own.
  const tailwind = await defaultEngine(path.dirname(cssFile));
  assert.equal(tailwind.complete, false);
  const partial = lintProject({ root, engines: [tailwind] });
  assert.deepEqual(
    partial.map(({ severity, code }) => `${severity} ${code}`),
    ["warning unknown-prefix", "warning unknown-prefix"],
  );
  assert.match(partial[0].message, /didn't load, so it may be one of theirs\.$/);
  // Without an engine, prefixes go unchecked.
  assert.deepEqual(lintProject({ root, engines: [] }), []);
});

test("a prefix that any of the project's CSS files knows is fine: each file's @custom-variant counts", async () => {
  const plugin = `@plugin "${path.join(repo, "packages/core/src/tailwind.ts")}";\n`;
  const root = project(
    {
      "src/index.css": `@import "tailwindcss";\n@custom-variant selected (&[aria-selected="true"]);\n${plugin}`,
      "src/admin.css": `@import "tailwindcss";\n@custom-variant pinned (&[data-pinned="true"]);\n@custom-variant kids (& > *);\n${plugin}`,
      "src/App.tsx": '<a data-surface="selected:raised" />',
      "src/Admin.tsx": '<a data-surface="pinned:raised" />\n<b data-surface="hovr:up kids:raised" />',
    },
    true,
  );
  const files = findPluginCss(root);
  assert.equal(files.length, 2);
  const engines = await Promise.all(files.map((file) => loadEngine(file)));
  const short = (diagnostics: Diagnostic[]) => diagnostics.map((diagnostic) => `${path.relative(root, diagnostic.file)}:${diagnostic.line} ${diagnostic.severity} ${diagnostic.code}`);
  // Neither file's variant is an error, whichever comes first; one nobody knows still is, and so is one that styles the children.
  for (const order of [engines, [...engines].reverse()]) {
    assert.deepEqual(short(lintProject({ root, engines: order })), ["src/Admin.tsx:2 error unknown-prefix", "src/Admin.tsx:2 error target-variant"]);
  }
  // A CSS that didn't load whole may know a prefix the others don't: only a warning then.
  const tailwind = await defaultEngine(root);
  assert.deepEqual(short(lintProject({ root, engines: [engines[0], tailwind] })).slice(0, 1), ["src/Admin.tsx:2 warning unknown-prefix"]);
});

test("a value the @plugin block names is the project's: its words at rest, its tokens and the lint, whichever of its CSS files names it", async () => {
  const plugin = `@plugin "${path.join(repo, "packages/core/src/tailwind.ts")}"`;
  const root = project(
    {
      "src/index.css": `@import "tailwindcss";\n${plugin} {\n  /* clear; and barely soft: material-frost-blur: 9; */\n  material-ice-clarity: 1;\n  material-ice-blur: 2; /* px */\n}\n`,
      "src/admin.css": `@import "tailwindcss";\n${plugin};\n`,
      "src/App.tsx": '<a data-material="ice md:solid" />\n<b data-material="md:ice" />\n<i data-material="frost md:iced" />\n',
    },
    true,
  );
  const [index, admin] = await Promise.all(["src/index.css", "src/admin.css"].map((file) => loadEngine(path.join(root, file))));
  const values = (from: Engine) => from.aspects.find(({ key }) => key === "material")!.values.map(({ value }) => value);
  assert.deepEqual(values(index), ["glass", "ice", "liquid", "solid"]);
  assert.deepEqual(values(admin), ["glass", "liquid", "solid"]);

  // The build finds its tokens for the CSS that names it, and writes them.
  const code = fs.readFileSync(path.join(root, "src/App.tsx"), "utf8");
  const found = (from: Engine) => extractTokens(code, from.aspects).map(({ token }) => token);
  assert.deepEqual(found(index), ["md:solid", "md:ice"]);
  assert.deepEqual(found(admin), ["md:solid"]);
  assert.match(generate(index, extractTokens(code, index.aspects)), /\[data-material~="md:ice"\][^}]*--_material-blur: var\(--config-material-ice-blur, var\(--config-material-glass-blur\)\)/);

  // The lint takes it whichever CSS names it, and says how to name one that none does.
  for (const engines of [
    [index, admin],
    [admin, index],
  ]) {
    assert.deepEqual(
      lintProject({ root, engines }).map(({ line, column, message }) => `${line}:${column} ${message}`),
      [
        '3:19 data-material: "frost" isn\'t a value. Use glass, ice, liquid or solid, or name it in the @plugin block, like "material-frost-clarity".',
        '3:25 data-material: "iced" isn\'t a value. Did you mean "ice"?',
      ],
    );
  }
  assert.deepEqual(lintProject({ root, engines: [admin] }).filter(({ code }) => code === "unknown-value").map(({ line, column }) => `${line}:${column}`), ["1:19", "2:19", "3:19", "3:25"]);
});

test("a :visited variant is pointed out: browsers take only colors from it, and the attributes work through variables", async () => {
  // Browsers take every link as unvisited for all but its colors: a variant
  // that needs a visited link never applies, a negation always does, and a
  // list that also takes other links takes every link. A negation that tests
  // :visited is dead however it's written: equivalent selectors get the same
  // verdict.
  const root = project(
    {
      "src/index.css": [
        '@import "tailwindcss";',
        "@custom-variant seen (&:visited);",
        "@custom-variant link-states (&:link, &:visited);",
        `@plugin "${path.join(repo, "packages/core/src/tailwind.ts")}";`,
      ].join("\n"),
      "src/links.tsx": [
        '<a data-color="visited:accent" />',
        '<a data-text="group-visited:muted" />',
        '<a data-surface="peer-visited:raised" />',
        '<a data-corner="[&:visited]:1" />',
        '<a data-surface="[&:is(:visited)]:raised" />',
        '<a data-surface="seen:raised" />',
        '<a data-text="not-visited:muted" />',
        '<a data-color="md:not-visited:red" />',
        '<a data-surface="hover:not-visited:raised" />',
        '<a data-surface="[&:not(:visited)]:raised" />',
        '<a data-surface="[&:is(:link,:visited)]:raised" />',
        '<a data-surface="link-states:raised" />',
        '<a data-surface="[&:not(:is(:link,:visited))]:raised" />',
        '<a data-surface="hover:up focus-visible:up" />',
        '<a data-surface="[&:not(:visited,:hover)]:raised" />',
        '<a data-surface="[&:not(:visited):not(:hover)]:raised" />',
        '<a data-surface="[&:not(:hover):not(:visited)]:raised" />',
        '<a data-surface="[&:not(:link,:visited)]:raised" />',
        '<a data-surface="[&:not(:link):not(:visited)]:raised" />',
        '<a data-text="group-not-visited:muted" />',
      ].join("\n"),
    },
    true,
  );
  const links = await loadEngine(path.join(root, "src/index.css"));
  assert.equal(links.complete, true);
  const diagnostics = lintProject({ root, engines: [links] });
  assert.deepEqual(
    diagnostics.map(({ line, severity, code }) => `${line} ${severity} ${code}`),
    [
      "1 error target-variant",
      "2 error target-variant",
      "3 error target-variant",
      "4 error target-variant",
      "5 error target-variant",
      "6 error target-variant",
      "7 warning target-variant",
      "8 warning target-variant",
      "9 warning target-variant",
      "10 warning target-variant",
      "13 warning target-variant",
      "15 warning target-variant",
      "16 warning target-variant",
      "17 warning target-variant",
      "18 warning target-variant",
      "19 warning target-variant",
      "20 warning target-variant",
    ],
  );
  const message = (line: number) => diagnostics.find((diagnostic) => diagnostic.line === line)?.message;
  assert.equal(
    message(1),
    `data-color: "visited:accent" never applies: browsers take only a link's colors from :visited, and attributes work through variables. Style visited links with a class instead.`,
  );
  const unvisited = "browsers take only a link's colors from :visited, and attributes work through variables, so to them no link is visited.";
  assert.equal(message(7), `data-text: "not-visited:muted" is the same as "muted", with no prefix: ${unvisited}`);
  assert.equal(message(8), `data-color: "md:not-visited:red" is the same as "md:red": ${unvisited}`);
  assert.equal(message(9), `data-surface: "hover:not-visited:raised" is the same as "hover:raised": ${unvisited}`);
  // Where something else is left, the warning names the negation that's dead.
  assert.equal(message(16), `data-surface: "[&:not(:visited):not(:hover)]:raised" tests :visited in a negation (:not(:visited)), which every link passes: ${unvisited}`);
  assert.match(message(15) ?? "", /^data-surface: "\[&:not\(:visited,:hover\)\]:raised" tests :visited in a negation \(:not\(:visited, ?:hover\)\), which every link passes: /);
  assert.match(message(20) ?? "", /^data-text: "group-not-visited:muted" tests :visited in a negation \(:not\(:visited\)\), which every link passes: /);
  // What never applies gets no CSS; a negation gets its CSS, which applies everywhere.
  const css = (key: string, token: string) => links.compile(aspect(key), token);
  assert.ok("problem" in css("color", "visited:accent") && "problem" in css("surface", "seen:raised"));
  assert.ok("css" in css("text", "not-visited:muted") && "css" in css("surface", "link-states:raised"));
});

test("an engine finds the project's CSS through the resolvers it's given, as the bundler does (Vite's aliases)", async () => {
  const root = project(
    {
      "src/index.css": `@import "tailwindcss";\n@import "@/styles/variants.css";\n@plugin "@/plugins/hocus.ts";\n@plugin "${path.join(repo, "packages/core/src/tailwind.ts")}";\n`,
      "src/styles/variants.css": '@custom-variant pinned (&[data-pinned="true"]);\n',
      "src/plugins/hocus.ts": variantPlugin("hocus"),
    },
    true,
  );
  const css = path.join(root, "src/index.css");
  const alias = async (id: string) => (id.startsWith("@/") ? path.join(root, "src", id.slice(2)) : undefined);
  // Like Vite's, the stylesheet resolver finds packages too.
  const stylesheets = async (id: string) => (id === "tailwindcss" ? path.join(repo, "node_modules/tailwindcss/index.css") : alias(id));
  // Without them, the alias doesn't resolve: Tailwind's own variants stand in.
  const plain = await loadEngine(css);
  assert.equal(plain.complete, false);
  assert.match(plain.error ?? "", /@\/styles\/variants\.css/);
  // With them, the alias resolves; a plugin they don't find (surfacent's, by its path) resolves as Tailwind does.
  const resolved = await loadEngine(css, { css: stylesheets, js: alias });
  assert.notEqual(resolved, plain, "another engine for other resolvers");
  assert.equal(resolved.error, null);
  assert.equal(resolved.complete, true);
  assert.ok("css" in resolved.compile(aspect("surface"), "pinned:raised"));
  assert.ok("css" in resolved.compile(aspect("surface"), "hocus:raised"));
  assert.ok(resolved.dependencies.includes(path.join(root, "src/styles/variants.css")), resolved.dependencies.join(", "));
  // A CSS the resolvers can't find whole still loads the way Tailwind finds it.
  const elsewhere = project({ "index.css": '@import "tailwindcss";\n@import "./variants.css";\n', "variants.css": '@custom-variant chosen (&[aria-selected="true"]);\n' }, true);
  const nothing = async () => undefined;
  const fallback = await loadEngine(path.join(elsewhere, "index.css"), { css: nothing, js: nothing });
  assert.equal(fallback.error, null);
  assert.ok("css" in fallback.compile(aspect("surface"), "chosen:raised"));
});

test("a CSS file that doesn't load falls back to Tailwind's own variants", async () => {
  const root = project({ "index.css": '@import "tailwindcss";\n@custom-variant selected (&[aria-selected="true"]);\n@plugin "./missing-plugin.js";\n' }, true);
  const fallback = await loadEngine(path.join(root, "index.css"));
  assert.equal(fallback.complete, false);
  assert.match(fallback.error ?? "", /missing-plugin/);
  // Without its plugins, the CSS still gave its @custom-variant.
  assert.ok("css" in fallback.compile(aspect("surface"), "selected:raised"));
});

test("the sources are the project's own files that could hold tokens", () => {
  const root = project({
    "src/App.tsx": "",
    "src/page.html": "",
    "src/Card.vue": "",
    "src/notes.md": "",
    "src/index.css": "",
    "src/logo.png": "",
    "src/generated/schema.ts": "",
    "src/keep/generated.ts": "",
    "dist/app.js": "",
    "build/app.js": "",
    "coverage/index.html": "",
    ".next/page.js": "",
    "node_modules/library/index.js": "",
    "package-lock.json": "",
    "secret.log": "",
    "big.js": "x".repeat(2 * 1024 * 1024 + 1),
    ".gitignore": "*.log\n/src/generated/\n",
  });
  const files = listFiles(root).map((file) => path.relative(root, file));
  // Build output is left to .gitignore, as Tailwind leaves it: this one ignores none.
  const listed = [".gitignore", "build/app.js", "coverage/index.html", "dist/app.js", "src/App.tsx", "src/Card.vue", "src/keep/generated.ts", "src/notes.md", "src/page.html"];
  assert.deepEqual(files, listed.map((file) => path.normalize(file)));
  const accepts = sourceFilter(root);
  for (const file of ["src/App.tsx", "src/keep/generated.ts", "dist/app.js"]) assert.equal(accepts(path.join(root, file)), true, file);
  for (const file of ["src/index.css", "src/generated/schema.ts", ".next/page.js", "node_modules/library/index.js", "secret.log", "big.js", "../outside.tsx"]) {
    assert.equal(accepts(path.join(root, file)), false, file);
  }
});

test("the CSS says where the tokens are: source() on its import, @source and @source not", async () => {
  const root = project(
    {
      // A repository, so its .gitignore applies.
      ".git/HEAD": "ref: refs/heads/main\n",
      ".gitignore": "app/legacy/\napp/src/ignored/\n",
      "app/styles/index.css": [
        '@import "tailwindcss" source("../src");',
        '@source "../../shared/ui";',
        '@source "../content/**/*.{mdx,html}";',
        '@source "../legacy/page.php";',
        '@source "../../vendor/node_modules/acme";',
        '@source not "../src/old";',
      ].join("\n"),
      "app/styles/only.css": '@import "tailwindcss" source(none);\n@source "../content";\n',
      "app/src/App.tsx": '<div data-surface="rasied" />',
      "app/src/old/Old.tsx": '<div data-surface="rasied" />',
      "app/src/ignored/Skip.tsx": '<div data-surface="rasied" />',
      "app/other/Outside.tsx": '<div data-surface="rasied" />',
      "app/content/post.mdx": "",
      "app/content/page.html": "",
      "app/content/notes.txt": "",
      // Ignored, but named: the file counts, its neighbour doesn't.
      "app/legacy/page.php": '<div data-surface="flat raised"></div>',
      "app/legacy/other.php": "",
      "shared/ui/Button.tsx": '<button data-surface="hovr:up" />',
      // An installed package is read whole, build output too, but not what it installs.
      "vendor/node_modules/acme/dist/index.js": "",
      "vendor/node_modules/acme/node_modules/dep/index.js": "",
    },
    true,
  );
  const scoped = await loadEngine(path.join(root, "app/styles/index.css"));
  const from = path.join(root, "app/styles");
  assert.deepEqual(scoped.sources, {
    root: path.join(root, "app/src"),
    entries: [
      { base: from, pattern: "../../shared/ui", negated: false },
      { base: from, pattern: "../content/**/*.{mdx,html}", negated: false },
      { base: from, pattern: "../legacy/page.php", negated: false },
      { base: from, pattern: "../../vendor/node_modules/acme", negated: false },
      { base: from, pattern: "../src/old", negated: true },
    ],
  });
  const relative = (files: string[]) => files.map((file) => path.relative(root, file).split(path.sep).join("/"));
  const listed = ["app/content/page.html", "app/content/post.mdx", "app/legacy/page.php", "app/src/App.tsx", "shared/ui/Button.tsx", "vendor/node_modules/acme/dist/index.js"];
  assert.deepEqual(relative(listFiles(root, scoped.sources)), listed);
  const accepts = sourceFilter(root, scoped.sources);
  for (const file of listed) assert.equal(accepts(path.join(root, file)), true, file);
  for (const file of ["app/src/old/Old.tsx", "app/src/ignored/Skip.tsx", "app/other/Outside.tsx", "app/content/notes.txt", "app/legacy/other.php", "vendor/node_modules/acme/node_modules/dep/index.js", "app/styles/index.css"]) {
    assert.equal(accepts(path.join(root, file)), false, file);
  }
  assert.deepEqual(relative(sourceFolders(root, scoped.sources)).sort(), ["app/content", "app/legacy", "app/src", "shared/ui", "vendor/node_modules/acme"]);
  // The lint reads the same files.
  assert.deepEqual(
    lintProject({ root, engines: [scoped] }).map((diagnostic) => `${relative([diagnostic.file])[0]} ${diagnostic.code}`),
    ["app/legacy/page.php two-values", "app/src/App.tsx unknown-value", "shared/ui/Button.tsx unknown-prefix"],
  );

  // source(none): only what @source names.
  const named = await loadEngine(path.join(root, "app/styles/only.css"));
  assert.equal(named.sources.root, false);
  assert.deepEqual(relative(listFiles(root, named.sources)), ["app/content/notes.txt", "app/content/page.html", "app/content/post.mdx"]);
  // Without a CSS that says, the folder given.
  const tailwind = await defaultEngine(root);
  assert.deepEqual(tailwind.sources, { root: null, entries: [] });
  assert.deepEqual(listFiles(path.join(root, "shared"), tailwind.sources), [path.join(root, "shared/ui/Button.tsx")]);
});

/** A plugin that adds a variant, `name`, for `[data-name]`. */
const variantPlugin = (name: string) =>
  `export default ({ addVariant }: { addVariant: (name: string, selector: string) => void }) => addVariant("${name}", "&[data-${name}]");\n`;

/** Writes a file of a project and moves its modification time on, as an edit a moment later would. */
let edits = 0;
function edit(root: string, file: string, content: string) {
  fs.writeFileSync(path.join(root, file), content);
  const later = new Date(Date.now() + ++edits * 5000);
  fs.utimesSync(path.join(root, file), later, later);
}

test("an engine loads again when a stylesheet it imports or a plugin it loads changes", async () => {
  const root = project(
    {
      "index.css": '@import "tailwindcss";\n@import "./variants.css";\n@plugin "./plugin.ts";\n',
      "variants.css": '@custom-variant picked (&[aria-pressed="true"]);\n',
      "plugin.ts": variantPlugin("hocus"),
    },
    true,
  );
  const css = path.join(root, "index.css");
  const first = await loadEngine(css);
  for (const file of ["variants.css", "plugin.ts"]) assert.ok(first.dependencies.includes(path.join(root, file)), `${file} in ${first.dependencies.join(", ")}`);
  assert.equal(await loadEngine(css), first, "kept while nothing changes");
  assert.ok("problem" in first.compile(aspect("surface"), "chosen:raised"));

  edit(root, "variants.css", '@custom-variant picked (&[aria-pressed="true"]);\n@custom-variant chosen (&[aria-selected="true"]);\n');
  const second = await loadEngine(css);
  assert.notEqual(second, first, "a @custom-variant edited in an imported stylesheet");
  assert.ok("css" in second.compile(aspect("surface"), "chosen:raised"));
  assert.equal(await loadEngine(css), second);

  edit(root, "plugin.ts", variantPlugin("pressing"));
  const third = await loadEngine(css);
  assert.notEqual(third, second, "a plugin's variant edited");
  assert.ok("css" in third.compile(aspect("surface"), "pressing:raised"));
  assert.ok("problem" in third.compile(aspect("surface"), "hocus:raised"));
});

test("a plugin that fails to load is loaded again once it's fixed", async () => {
  const root = project({ "index.css": '@import "tailwindcss";\n@plugin "./variants.ts";\n', "variants.ts": 'throw new Error("not yet");\n' }, true);
  const css = path.join(root, "index.css");
  const broken = await loadEngine(css);
  assert.equal(broken.complete, false);
  assert.match(broken.error ?? "", /not yet/);
  assert.ok(broken.dependencies.includes(path.join(root, "variants.ts")));
  edit(root, "variants.ts", variantPlugin("fixed"));
  const fixed = await loadEngine(css);
  assert.equal(fixed.complete, true);
  assert.ok("css" in fixed.compile(aspect("surface"), "fixed:raised"));
});

test("the engine's CSS is the one with surfacent's @plugin, and its block holds the settings", () => {
  const root = project({
    "src/app.css": '@import "tailwindcss";\n',
    "src/index.css": '@import "tailwindcss";\n@plugin "surfacent/tailwind" {\n  surface-step: 0.05;\n  strict: 1;\n}\n',
  });
  assert.deepEqual(findPluginCss(root), [path.join(root, "src/index.css")]);
  assert.deepEqual(pluginOptions(fs.readFileSync(path.join(root, "src/index.css"), "utf8")), { "surface-step": "0.05", strict: "1" });
  assert.deepEqual(pluginOptions('@plugin "surfacent/tailwind";'), {});
  assert.deepEqual(pluginOptions('@plugin "surfacent/tailwind" {\n  /* a: 1; */ surface-step: 0.05; /* b */\n  strict: 1\n}'), { "surface-step": "0.05", strict: "1" });
  assert.equal(pluginOptions('@import "tailwindcss";'), null);
});

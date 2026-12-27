import assert from "node:assert/strict";
import { test } from "node:test";
import { defineAspect } from "../src/define.ts";
import { namedSetting, withNamed } from "../src/names.ts";
import {
  formatWord,
  groupApplies,
  moveWords,
  parseAttribute,
  parseWord,
  restToken,
  restWords,
  splitVariants,
  TARGET_VARIANTS,
  toggleToken,
  withRest,
} from "../src/syntax.ts";
import type { Aspect, AspectDefinition, AspectMoves, AspectValue, ParsedValue } from "../src/types.ts";

// The syntax of every attribute, read without a design system. The aspects
// are built here, shaped like the real ones, so these tests don't follow their
// texts or CSS.

const words = (...values: string[]): AspectValue[] =>
  values.map((value) => ({ value, label: value, description: `The ${value} word.`, when: `When ${value} fits.` }));
const define = (definition: Partial<AspectDefinition> & Pick<AspectDefinition, "key" | "values">) =>
  defineAspect({ label: definition.key, description: "A test aspect.", why: "It tests the syntax.", agent: {}, css: () => ({}), rules: () => ({}), ...definition });

const surface = define({
  key: "surface",
  values: words("flat", "raised", "sunken", "ground"),
  suffixes: words("2", "3"),
  suffixGroups: [{ label: "Steps", values: ["2", "3"], appliesTo: ["raised", "sunken"], ordered: true, noneLabel: "1" }],
  moves: {
    label: "Movement",
    values: words("up", "down"),
    suffixes: words("2", "3"),
    share: 60,
    when: ':not(:disabled, [aria-disabled="true"])',
    presets: [
      { label: "Hover", token: "hover:up", description: "Rises under the pointer." },
      { label: "Focus", token: "focus:up", description: "Rises while focused." },
      { label: "Press", token: "active:down", description: "Sinks while pressed." },
    ],
  },
});
const COLORS = ["accent", "neutral", "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"];
const color = define({
  key: "color",
  values: words(...COLORS),
  suffixes: words("tint"),
  suffixGroups: [{ label: "Tint", values: ["tint"], appliesTo: COLORS.filter((value) => value !== "neutral") }],
});
const corner = define({ key: "corner", values: words("concentric", "0", "0.25", "0.5", "0.75", "1", "1.25", "1.5", "2", "pill"), restDefault: "concentric" });
const density = define({ key: "density", values: words("tighter", "tight", "same", "loose", "looser"), restDefault: "same" });
const text = define({
  key: "text",
  values: words("display", "figure", "title", "heading", "body", "prose", "caption"),
  suffixes: words("muted", "faint"),
  suffixGroups: [{ label: "Ink", values: ["muted", "faint"] }],
  suffixesAlone: true,
});

const material = define({
  key: "material",
  values: words("glass", "solid"),
  named: "glass",
  settings: (["blur", "bend"] as const).map((name) => ({ key: `material-glass-${name}`, group: "Material", label: `Glass ${name}`, description: `Its ${name}.`, min: 0, max: 40, step: 1, default: 12 })),
});

const parsed = (part: ParsedValue["part"], base: string | null, suffix: string | null = null, share: number | null = null): ParsedValue => ({ part, base, suffix, share });
/** What's wrong with an attribute, as `<code> <token>`. */
const problems = (aspect: Aspect, raw: string) => parseAttribute(aspect, raw).problems.map(({ code, token }) => `${code} ${token}`);
const messages = (aspect: Aspect, raw: string) => parseAttribute(aspect, raw).problems.map(({ message }) => message);
/** The tokens an attribute keeps, as written. */
const kept = (aspect: Aspect, raw: string) => parseAttribute(aspect, raw).tokens.map((token) => token.raw);

test("prefixes split on the colons outside brackets and parentheses, like Tailwind's", () => {
  assert.deepEqual(splitVariants("raised"), ["raised"]);
  assert.deepEqual(splitVariants("md:aria-selected:raised"), ["md", "aria-selected", "raised"]);
  assert.deepEqual(splitVariants("supports-[display:grid]:raised"), ["supports-[display:grid]", "raised"]);
  assert.deepEqual(splitVariants("[&:hover]:raised"), ["[&:hover]", "raised"]);
  assert.deepEqual(splitVariants("[&:is(:hover,:focus)]:raised"), ["[&:is(:hover,:focus)]", "raised"]);
  assert.deepEqual(splitVariants('aria-[label="a:b"]:raised'), ['aria-[label="a:b"]', "raised"]);
  assert.deepEqual(splitVariants("group-hover/card:accent"), ["group-hover/card", "accent"]);
  assert.deepEqual(splitVariants("@md:raised"), ["@md", "raised"]);
  assert.deepEqual(splitVariants("hover:up-2/50"), ["hover", "up-2/50"]);
  assert.deepEqual(splitVariants("md:aria-[current=page]:group-hover/nav:raised"), ["md", "aria-[current=page]", "group-hover/nav", "raised"]);
  assert.deepEqual(splitVariants("hover::raised"), ["hover", "", "raised"]);
});

test("a word is a value, a suffix after a hyphen, and a move's share after a slash", () => {
  const read = (aspect: Aspect, word: string) => {
    const result = parseWord(aspect, word);
    assert.ok("value" in result, word);
    return result.value;
  };
  assert.deepEqual(read(surface, "raised"), parsed("value", "raised"));
  assert.deepEqual(read(surface, "raised-2"), parsed("value", "raised", "2"));
  assert.deepEqual(read(surface, "sunken-3"), parsed("value", "sunken", "3"));
  assert.deepEqual(read(surface, "up"), parsed("move", "up"));
  assert.deepEqual(read(surface, "up-2/50"), parsed("move", "up", "2", 50));
  assert.deepEqual(read(surface, "down-3/100"), parsed("move", "down", "3", 100));
  assert.deepEqual(read(surface, "down/0"), parsed("move", "down", null, 0));
  assert.deepEqual(read(color, "red-tint"), parsed("value", "red", "tint"));
  assert.deepEqual(read(color, "neutral"), parsed("value", "neutral"));
  assert.deepEqual(read(text, "caption-muted"), parsed("value", "caption", "muted"));
  // An ink alone keeps the role around it.
  assert.deepEqual(read(text, "muted"), parsed("value", null, "muted"));
  assert.deepEqual(read(corner, "0.25"), parsed("value", "0.25"));
  assert.deepEqual(read(corner, "1.5"), parsed("value", "1.5"));
  assert.deepEqual(read(density, "tighter"), parsed("value", "tighter"));
  for (const word of ["raised", "raised-2", "up", "up-3", "up-2/50", "down/0", "down-3/100"]) assert.equal(formatWord(read(surface, word)), word);
  for (const word of ["muted", "prose-faint", "body"]) assert.equal(formatWord(read(text, word)), word);
});

test("a word that isn't one says why", () => {
  const problem = (aspect: Aspect, word: string) => {
    const result = parseWord(aspect, word);
    assert.ok("problem" in result, word);
    assert.equal(result.problem.severity, "error");
    return `${result.problem.code}: ${result.problem.message}`;
  };
  assert.equal(problem(surface, "rasied"), `unknown-value: data-surface: "rasied" isn't a value. Did you mean "raised"?`);
  assert.equal(problem(surface, "raised2"), `unknown-value: data-surface: "raised2" isn't a value. Did you mean "raised-2"?`);
  assert.equal(problem(surface, "up2"), `unknown-value: data-surface: "up2" isn't a value. Did you mean "up-2"?`);
  assert.equal(problem(surface, "shiny"), `unknown-value: data-surface: "shiny" isn't a value. Use flat, raised, sunken or ground, or after a prefix up or down.`);
  assert.equal(problem(text, "label"), `unknown-value: data-text: "label" isn't a value. Use display, figure, title, heading, body, prose or caption, or muted or faint alone.`);
  assert.equal(problem(surface, "raised-4"), `unknown-value: data-surface: "raised-4" isn't a value: raised takes -2 or -3.`);
  assert.equal(problem(surface, "up-4"), `unknown-value: data-surface: "up-4" isn't a value: up takes -2 or -3.`);
  assert.equal(problem(corner, "1-2"), `unknown-value: data-corner: "1-2" isn't a value: 1 takes no suffix.`);
  assert.equal(problem(text, "caption-bold"), `unknown-value: data-text: "caption-bold" isn't a value: caption takes -muted or -faint.`);
  assert.equal(problem(surface, "flat-2"), `suffix-misfit: data-surface: "flat-2" isn't a value: -2 goes only with raised, sunken, up or down.`);
  assert.equal(problem(color, "neutral-tint"), `suffix-misfit: data-color: "neutral-tint" isn't a value: -tint goes with every value but neutral.`);
  // A suffix stands alone only where the aspect lets it.
  assert.equal(problem(color, "tint"), `suffix-misfit: data-color: "tint" needs a value before it, like "accent-tint".`);
  assert.equal(problem(surface, "2"), `suffix-misfit: data-surface: "2" needs a value before it, like "raised-2".`);
  assert.equal(problem(text, "caption-muted-faint"), `suffixes-exclude: data-text: -muted and -faint exclude one another in "caption-muted-faint": keep one.`);
  assert.equal(problem(text, "muted-faint"), `suffixes-exclude: data-text: -muted and -faint exclude one another in "muted-faint": keep one.`);
  assert.equal(problem(text, "caption-muted-muted"), `suffixes-exclude: data-text: "caption-muted-muted" repeats -muted: keep one.`);
  assert.equal(problem(surface, "raised/50"), `share-on-position: data-surface: only a movement (up or down) takes a share after "/", so "raised/50" can't: use "raised".`);
  assert.equal(problem(color, "red/50"), `share-on-position: data-color: only a movement takes a share after "/", so "red/50" can't: use "red".`);
  assert.equal(problem(text, "muted/50"), `share-on-position: data-text: only a movement takes a share after "/", so "muted/50" can't: use "muted".`);
  for (const word of ["up/150", "up/", "up/abc", "up/-1", "up/05", "up/50.5", "up-2/101"]) {
    assert.match(problem(surface, word), /^bad-share: data-surface: the share in ".+" must be a whole percentage from 0 to 100, like "up(-2)?\/50"\.$/, word);
  }
  // The word decides first: a share can't fix a value that doesn't exist.
  assert.match(problem(surface, "rasied/50"), /^unknown-value: data-surface: "rasied" isn't a value/);
  assert.match(problem(surface, "flat-2/50"), /^suffix-misfit/);
  assert.equal(problem(surface, "/50"), `unknown-value: data-surface: "/50" has no value before "/".`);
  assert.equal(problem(surface, ""), `unknown-value: data-surface: a token needs a value, like "flat".`);
  // A number is no slip of another: the message lists the values instead.
  assert.equal(problem(corner, "0.3"), `unknown-value: data-corner: "0.3" isn't a value. Use concentric, 0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2 or pill.`);
  assert.equal(problem(corner, "pil"), `unknown-value: data-corner: "pil" isn't a value. Did you mean "pill"?`);
  assert.equal(problem(surface, "Raised"), `unknown-value: data-surface: "Raised" isn't a value. Did you mean "raised"?`);
});

test("a token is a word behind its prefixes", () => {
  const { tokens, problems } = parseAttribute(surface, "flat md:sunken aria-selected:raised hover:up");
  assert.deepEqual(problems, []);
  assert.deepEqual(tokens, [
    { raw: "flat", variants: [], prefix: "", word: "flat", value: parsed("value", "flat") },
    { raw: "md:sunken", variants: ["md"], prefix: "md", word: "sunken", value: parsed("value", "sunken") },
    { raw: "aria-selected:raised", variants: ["aria-selected"], prefix: "aria-selected", word: "raised", value: parsed("value", "raised") },
    { raw: "hover:up", variants: ["hover"], prefix: "hover", word: "up", value: parsed("move", "up") },
  ]);
  const stacked = parseAttribute(surface, "md:aria-[current=page]:group-hover/nav:raised").tokens[0];
  assert.deepEqual(stacked.variants, ["md", "aria-[current=page]", "group-hover/nav"]);
  assert.equal(stacked.prefix, "md:aria-[current=page]:group-hover/nav");
  assert.deepEqual(parseAttribute(surface, "hover:up-2/50").tokens[0].value, parsed("move", "up", "2", 50));
});

test("any Tailwind variant is a prefix: stacked, arbitrary, a group's, a container's or the project's own", () => {
  const prefixes = [
    "md",
    "hover",
    "focus",
    "active",
    "aria-selected",
    "aria-[current=page]",
    "data-[state=open]",
    "data-checked",
    "data-dragging",
    "group-hover",
    "group-hover/card",
    "md:aria-selected",
    "peer-checked",
    "has-checked",
    "in-focus",
    "not-first",
    "focus-within",
    "max-md",
    "min-[900px]",
    "@md",
    "motion-safe",
    "dark",
    "print",
    // A project's @custom-variant: whether it exists is the build's to say.
    "selected",
    "supports-[display:grid]",
    "[&:hover]",
    "[.dark_&]",
    "[&[aria-busy=true]]",
    "[&:has(>img)]",
    "[&:not(.a_.b)]",
    "[&:nth-child(2n+1)]",
    "[p]",
    "[@supports(display:grid)]",
    "md:aria-[current=page]:group-hover/nav",
  ];
  for (const prefix of prefixes) {
    const { tokens, problems } = parseAttribute(surface, `flat ${prefix}:raised`);
    assert.deepEqual(problems, [], prefix);
    assert.equal(tokens[1].prefix, prefix);
    assert.deepEqual(tokens[1].variants, splitVariants(prefix));
    assert.deepEqual(tokens[1].value, parsed("value", "raised"));
  }
  // Without the design system, a misspelled variant is just a variant: the build says it doesn't exist.
  assert.deepEqual(problems(surface, "hovr:raised"), []);
  assert.deepEqual(kept(surface, "hovr:raised"), ["hovr:raised"]);
});

test("the order of tokens and the whitespace between them don't matter", () => {
  const sorted = (raw: string) => kept(surface, raw).sort();
  assert.deepEqual(sorted("md:sunken flat"), sorted("flat md:sunken"));
  assert.equal(restToken(surface, "md:sunken flat")?.raw, "flat");
  assert.deepEqual(parseAttribute(surface, "  flat\n\t  md:sunken\n  hover:up "), parseAttribute(surface, "flat md:sunken hover:up"));
  for (const empty of [null, "", "  \n "]) assert.deepEqual(parseAttribute(surface, empty), { tokens: [], problems: [] });
  // The dot is part of the word.
  assert.deepEqual(kept(corner, "0.25 md:1.5"), ["0.25", "md:1.5"]);
  assert.deepEqual(problems(corner, "0.25 md:1.5"), []);
  assert.deepEqual(parseAttribute(corner, "0.25 md:1.5").tokens[1].value, parsed("value", "1.5"));
});

test("only HTML's whitespace separates tokens, the characters CSS's ~= splits on: any other space is pointed out", () => {
  assert.deepEqual(kept(surface, "flat\tmd:sunken\r\nhover:up\factive:down"), ["flat", "md:sunken", "hover:up", "active:down"]);
  const spaces = { "no-break space": " ", "vertical tab": "\v", "line separator": " ", "ideographic space": "　", "zero width no-break space": "﻿" };
  for (const [name, space] of Object.entries(spaces)) {
    const raw = `flat${space}md:sunken`;
    assert.deepEqual(problems(surface, raw), [`unknown-value ${raw}`], name);
    assert.deepEqual(kept(surface, raw), [], name);
    const code = space.codePointAt(0)?.toString(16).toUpperCase().padStart(4, "0");
    assert.deepEqual(messages(surface, raw), [`data-surface: "${raw}" holds U+${code}, a space that doesn't separate tokens: write a plain space.`], name);
  }
  // The toolbar's edits keep such a token whole too.
  assert.equal(toggleToken("flat md:sunken", "hover:up", true), "flat md:sunken hover:up");
  assert.equal(withRest(surface, "flat md:sunken hover:up", "raised"), "raised flat md:sunken hover:up");
});

test("a situation is its prefixes in any order, so two values there are two values in the same situation", () => {
  assert.deepEqual(problems(surface, "flat md:aria-selected:raised aria-selected:md:sunken"), ["two-values aria-selected:md:sunken"]);
  assert.deepEqual(problems(surface, "flat hover:focus:raised focus:hover:sunken"), ["two-values focus:hover:sunken"]);
  assert.deepEqual(messages(surface, "flat md:aria-selected:raised aria-selected:md:sunken"), [
    'data-surface: "md:aria-selected:raised" and "aria-selected:md:sunken" are two values in the same situation (md:aria-selected): keep one.',
  ]);
  // The same word there is written twice.
  assert.deepEqual(problems(surface, "flat md:hover:up hover:md:up"), ["two-values hover:md:up"]);
  assert.deepEqual(messages(surface, "flat md:hover:up hover:md:up"), ['data-surface: "hover:md:up" is "md:hover:up" written again: keep one.']);
  assert.equal(parseAttribute(surface, "flat md:hover:up hover:md:up").problems[0].severity, "warning");
  // A move is still a part of its own.
  assert.deepEqual(problems(surface, "flat md:hover:raised hover:md:up"), []);
  // A suffix written apart joins its value in that situation, whatever the order.
  assert.deepEqual(messages(color, "neutral hover:md:red md:hover:tint"), ['data-color: "tint" goes after the value, with a hyphen: "hover:md:red-tint".']);
});

test("each situation is one whole value, and a move is a part of its own", () => {
  const clean: [Aspect, string][] = [
    // AGENTS.md's examples.
    [surface, "raised"],
    [surface, "raised hover:up active:down"],
    [surface, "hover:up active:down"],
    [surface, "sunken focus:up"],
    [surface, "sunken"],
    [surface, "raised-2"],
    [surface, "hover:up active:down aria-selected:raised"],
    [surface, "hover:up active:down aria-[current=page]:raised"],
    [surface, "sunken focus-within:up"],
    [surface, "raised-2 hover:up active:down data-dragging:down"],
    [surface, "raised group-hover:up"],
    [surface, "raised hover:up-2 active:down"],
    [surface, "flat"],
    [surface, "raised md:sunken lg:raised"],
    // Each situation has the whole value.
    [surface, "raised-2 aria-selected:raised"],
    [surface, "raised-2 hover:up"],
    [surface, "flat hover:sunken"],
    [surface, "flat aria-selected:raised md:sunken"],
    [surface, "aria-selected:raised"],
    [surface, "sunken md:raised"],
    [surface, "md:aria-selected:raised"],
    [surface, "raised hover:up-2/50"],
    [surface, "raised hover:up-3"],
    [surface, "raised active:down-2/100"],
    [surface, "md:aria-[current=page]:group-hover/nav:raised"],
    [color, "accent"],
    [color, "neutral"],
    [color, "red-tint"],
    [color, "green"],
    [color, "aria-invalid:red-tint"],
    [color, "data-checked:accent"],
    [color, "aria-checked:accent"],
    [color, "neutral hover:accent"],
    [color, "neutral group-hover:accent"],
    [color, "neutral group-hover/card:accent"],
    [corner, "1"],
    [corner, "concentric"],
    [corner, "pill"],
    [corner, "0 md:1"],
    [corner, "md:1"],
    [density, "tight lg:same"],
    [text, "heading"],
    [text, "prose-muted"],
    [text, "caption"],
    [text, "faint"],
    [text, "caption-muted aria-selected:caption"],
    [text, "caption-muted hover:caption"],
    [text, "muted aria-[current=page]:body"],
  ];
  for (const [aspect, raw] of clean) {
    assert.deepEqual(problems(aspect, raw), [], `${aspect.attribute}="${raw}"`);
    assert.deepEqual(kept(aspect, raw), raw.split(" "), `${aspect.attribute}="${raw}"`);
  }
  // A prefix replaces only the part it writes: hovered, raised-2 stays and moves up.
  const [position, move] = parseAttribute(surface, "raised-2 hover:up").tokens;
  assert.deepEqual([position.prefix, position.value.part], ["", "value"]);
  assert.deepEqual([move.prefix, move.value.part], ["hover", "move"]);
  // The selected value is whole: one step, not two.
  assert.deepEqual(parseAttribute(surface, "raised-2 aria-selected:raised").tokens[1].value, parsed("value", "raised"));
});

test("the lint finds every mistake the attribute shows by itself", () => {
  const table: [Aspect, string, string[]][] = [
    [surface, "rasied", ["unknown-value rasied"]],
    [surface, "flat-2", ["suffix-misfit flat-2"]],
    [color, "neutral-tint", ["suffix-misfit neutral-tint"]],
    [text, "caption-muted-faint", ["suffixes-exclude caption-muted-faint"]],
    [surface, "flat raised", ["two-values raised"]],
    [corner, "0 md:1 md:2", ["two-values md:2"]],
    [surface, "raised hover:up hover:down", ["two-values hover:down"]],
    [surface, "raised up", ["move-without-prefix up"]],
    [surface, "raised hover:raised", ["repeats-rest hover:raised"]],
    [color, "accent hover:accent", ["repeats-rest hover:accent"]],
    [surface, "raised/50", ["share-on-position raised/50"]],
    [surface, "raised hover:up/150", ["bad-share hover:up/150"]],
    [surface, "*:raised", ["target-variant *:raised"]],
    [surface, "before:raised", ["target-variant before:raised"]],
  ];
  for (const [aspect, raw, expected] of table) {
    assert.deepEqual(problems(aspect, raw), expected, `${aspect.attribute}="${raw}"`);
    for (const problem of parseAttribute(aspect, raw).problems) {
      assert.equal(problem.severity, problem.code === "repeats-rest" ? "warning" : "error", raw);
      assert.ok(problem.message.startsWith(`${aspect.attribute}: `), problem.message);
    }
  }
  assert.deepEqual(messages(surface, "raised up"), ['data-surface: "up" moves the element, so it needs a prefix: "hover:up".']);
  assert.deepEqual(messages(surface, "down-2"), ['data-surface: "down-2" moves the element, so it needs a prefix: "active:down-2".']);
  assert.deepEqual(messages(surface, "flat raised"), ['data-surface: "flat" and "raised" are two values at rest: keep one.']);
  assert.deepEqual(messages(corner, "0 md:1 md:2"), ['data-corner: "md:1" and "md:2" are two values in the same situation (md): keep one.']);
  assert.deepEqual(messages(surface, "hover:up hover:down-2"), ['data-surface: "hover:up" and "hover:down-2" are two movements in the same situation (hover): keep one.']);
  assert.deepEqual(messages(surface, "raised hover:raised"), ['data-surface: "hover:raised" repeats the value at rest, so it changes nothing: remove it.']);
  assert.deepEqual(messages(surface, "*:raised"), ['data-surface: "*:raised" styles something other than the element (*:), but the attribute only speaks for its own element.']);
  // A token with an error of its own is left out; one in a problem with another stays.
  assert.deepEqual(kept(surface, "rasied md:sunken *:raised hover:up/150 raised/50 up"), ["md:sunken"]);
  assert.deepEqual(kept(surface, "flat raised hover:raised"), ["flat", "raised", "hover:raised"]);
});

test("a variant that styles something other than the element is an error", () => {
  for (const variant of TARGET_VARIANTS) assert.deepEqual(problems(surface, `${variant}:raised`), [`target-variant ${variant}:raised`], variant);
  const elsewhere = ["[&>*]", "[&_p]", "[&_*]", "[&+*]", "[&~*]", "[>img]", "[&::before]", "[&:hover::after]", "[&:after]", "[&:hover,&_p]", "[.dark_&_p]"];
  for (const variant of elsewhere) assert.deepEqual(problems(surface, `${variant}:raised`), [`target-variant ${variant}:raised`], variant);
  // Wherever it is in the stack.
  assert.deepEqual(problems(surface, "hover:*:raised md:before:sunken"), ["target-variant hover:*:raised", "target-variant md:before:sunken"]);
});

test("an empty prefix or a prefix without a value is an error", () => {
  assert.deepEqual(problems(surface, "hover::raised"), ["unknown-prefix hover::raised"]);
  assert.deepEqual(problems(surface, ":raised"), ["unknown-prefix :raised"]);
  assert.deepEqual(problems(surface, "hover:"), ["unknown-value hover:"]);
  assert.deepEqual(messages(surface, "hover:"), ['data-surface: "hover:" has no value after its prefix.']);
});

test("a prefix repeats the rest only where nothing else can apply with it", () => {
  // Where another prefix sets something else, Tailwind's order decides which applies: the build knows it.
  assert.deepEqual(problems(surface, "raised md:sunken lg:raised"), []);
  assert.deepEqual(problems(surface, "raised hover:raised md:sunken"), []);
  assert.deepEqual(problems(surface, "raised hover:raised focus:raised"), ["repeats-rest hover:raised", "repeats-rest focus:raised"]);
  // A move is a part of its own: it never repeats the rest.
  assert.deepEqual(problems(surface, "raised hover:raised hover:up"), ["repeats-rest hover:raised"]);
  // Steps make another value.
  assert.deepEqual(problems(surface, "raised-2 hover:raised"), []);
  assert.deepEqual(problems(text, "caption-muted hover:caption-muted"), ["repeats-rest hover:caption-muted"]);
  // An ink alone keeps the role around, so it isn't the role with that ink.
  assert.deepEqual(problems(text, "caption-muted hover:muted"), []);
  // With only prefixed tokens, the rest is the aspect's default, when it has one.
  assert.deepEqual(problems(corner, "md:concentric"), ["repeats-rest md:concentric"]);
  assert.deepEqual(messages(corner, "md:concentric"), ['data-corner: "md:concentric" repeats what the element is at rest (concentric), so it changes nothing: remove it.']);
  assert.deepEqual(problems(corner, "md:1 lg:concentric"), []);
  assert.deepEqual(problems(density, "md:same"), ["repeats-rest md:same"]);
  assert.deepEqual(problems(density, "md:tight lg:same"), []);
  assert.deepEqual(problems(color, "hover:accent"), []);
});

test("a token written twice is a warning", () => {
  assert.deepEqual(problems(surface, "raised raised"), ["two-values raised"]);
  assert.deepEqual(messages(surface, "raised hover:up hover:up"), ['data-surface: "hover:up" is written twice: keep one.']);
  assert.equal(parseAttribute(surface, "raised raised").problems[0].severity, "warning");
  assert.deepEqual(kept(surface, "raised raised"), ["raised"]);
});

test("a suffix written as a token of its own points to the word it belongs in", () => {
  assert.deepEqual(messages(color, "red tint"), ['data-color: "tint" goes after the value, with a hyphen: "red-tint".']);
  assert.deepEqual(messages(color, "neutral hover:red hover:tint"), ['data-color: "tint" goes after the value, with a hyphen: "hover:red-tint".']);
  assert.deepEqual(messages(surface, "raised 2"), ['data-surface: "2" goes after the value, with a hyphen: "raised-2".']);
  assert.deepEqual(messages(color, "neutral tint"), ['data-color: "tint" needs a value before it, like "accent-tint".']);
  // An ink stands alone, so beside a role it's a second value.
  assert.deepEqual(messages(text, "caption muted"), ['data-text: "caption" and "muted" are two values at rest: join them as "caption-muted", or keep one.']);
  assert.deepEqual(messages(text, "muted caption"), ['data-text: "muted" and "caption" are two values at rest: join them as "caption-muted", or keep one.']);
  assert.deepEqual(messages(text, "body hover:caption hover:faint"), [
    'data-text: "hover:caption" and "hover:faint" are two values in the same situation (hover): join them as "hover:caption-faint", or keep one.',
  ]);
});

test("the token at rest is the one without a prefix", () => {
  assert.equal(restToken(surface, "flat md:sunken")?.word, "flat");
  assert.equal(restToken(surface, "md:sunken flat")?.word, "flat");
  assert.equal(restToken(surface, "flat raised")?.word, "flat");
  assert.equal(restToken(surface, "aria-selected:raised hover:up"), null);
  assert.equal(restToken(surface, "rasied md:sunken"), null);
  assert.equal(restToken(surface, null), null);
  assert.deepEqual(restToken(text, "muted hover:caption")?.value, parsed("value", null, "muted"));
  assert.deepEqual(restToken(surface, "raised-2 hover:up")?.value, parsed("value", "raised", "2"));
});

test("changing the value at rest keeps every prefixed token where it was", () => {
  assert.equal(withRest(surface, "flat md:sunken", "raised"), "raised md:sunken");
  assert.equal(withRest(surface, "md:sunken flat", "raised"), "md:sunken raised");
  assert.equal(withRest(surface, "md:sunken", "raised"), "raised md:sunken");
  assert.equal(withRest(surface, "hover:up active:down", "flat"), "flat hover:up active:down");
  assert.equal(withRest(surface, "flat md:sunken", null), "md:sunken");
  assert.equal(withRest(surface, "flat md:sunken", ""), "md:sunken");
  assert.equal(withRest(surface, "flat", null), null);
  assert.equal(withRest(surface, null, "raised"), "raised");
  assert.equal(withRest(surface, null, null), null);
  // Two values at rest become the one picked, and a misspelled one goes too.
  assert.equal(withRest(surface, "flat raised md:sunken", "sunken-2"), "sunken-2 md:sunken");
  assert.equal(withRest(surface, "rasied md:sunken", "raised"), "raised md:sunken");
  assert.equal(withRest(surface, "  flat\n  md:sunken hover:up ", "raised"), "raised md:sunken hover:up");
  // A move without a prefix isn't the rest: it stays for the lint.
  assert.equal(withRest(surface, "raised up", "flat"), "flat up");
  assert.equal(withRest(text, "muted aria-[current=page]:body", "caption-faint"), "caption-faint aria-[current=page]:body");
  assert.equal(withRest(corner, "md:1", "0"), "0 md:1");
});

test("the toolbar's movements turn one exact token on and off", () => {
  assert.equal(toggleToken("raised", "hover:up", true), "raised hover:up");
  assert.equal(toggleToken("raised hover:up", "hover:up", true), "raised hover:up");
  assert.equal(toggleToken("hover:up raised", "hover:up", true), "hover:up raised");
  assert.equal(toggleToken("raised hover:up active:down", "hover:up", false), "raised active:down");
  assert.equal(toggleToken("raised hover:up-2", "hover:up", false), "raised hover:up-2");
  assert.equal(toggleToken("hover:up", "hover:up", false), null);
  assert.equal(toggleToken(null, "active:down", true), "active:down");
  assert.equal(toggleToken(null, "active:down", false), null);
  assert.equal(toggleToken(" raised\n hover:up ", "active:down", true), "raised hover:up active:down");
});

test("the words at rest are every value with each suffix it takes, never a move", () => {
  assert.deepEqual(restWords(surface), ["flat", "raised", "raised-2", "raised-3", "sunken", "sunken-2", "sunken-3", "ground"]);
  assert.deepEqual(moveWords(surface), ["up", "up-2", "up-3", "down", "down-2", "down-3"]);
  assert.deepEqual(restWords(corner), ["concentric", "0", "0.25", "0.5", "0.75", "1", "1.25", "1.5", "2", "pill"]);
  assert.deepEqual(restWords(density), ["tighter", "tight", "same", "loose", "looser"]);
  assert.deepEqual(moveWords(corner), []);
  const colors = restWords(color);
  assert.equal(colors.length, 18 + 17);
  assert.deepEqual(colors.slice(0, 5), ["accent", "accent-tint", "neutral", "red", "red-tint"]);
  assert.ok(!colors.includes("neutral-tint"));
  const texts = restWords(text);
  assert.equal(texts.length, 7 * 3 + 2);
  assert.deepEqual(texts.slice(0, 3), ["display", "display-muted", "display-faint"]);
  assert.deepEqual(texts.slice(-5), ["caption", "caption-muted", "caption-faint", "muted", "faint"]);
  for (const aspect of [surface, color, corner, density, text]) {
    for (const word of restWords(aspect)) {
      const result = parseWord(aspect, word);
      assert.ok("value" in result && result.value.part === "value" && formatWord(result.value) === word, word);
      assert.deepEqual(problems(aspect, word), [], word);
    }
  }
  for (const word of moveWords(surface)) {
    assert.deepEqual(problems(surface, `hover:${word}`), [], word);
    assert.deepEqual(problems(surface, word), [`move-without-prefix ${word}`], word);
  }
});

test("a suffix group goes with the values it applies to", () => {
  const [steps] = surface.suffixGroups;
  assert.equal(groupApplies(steps, "raised"), true);
  assert.equal(groupApplies(steps, "flat"), false);
  assert.equal(groupApplies(steps, null), false);
  const [ink] = text.suffixGroups;
  assert.equal(groupApplies(ink, "caption"), true);
  assert.equal(groupApplies(ink, null), true);
});

test("an app's options name values, by a setting of the one they're like", () => {
  const own = withNamed(material, ["surface-step", "material-glass-blur", "material-ice-blur", "material-thick-ice-bend", "material-ice-bend"]);
  // Right after the one they're like, each once.
  assert.deepEqual(own.values.map(({ value, label }) => `${value}: ${label}`), ["glass: glass", "ice: Ice", "thick-ice: Thick ice", "solid: solid"]);
  assert.deepEqual(own.settings.slice(2).map(({ key, label, max }) => `${key}: ${label}, ${max}`), ["material-ice-blur: Ice blur, 40", "material-thick-ice-bend: Thick ice bend, 40", "material-ice-bend: Ice bend, 40"]);
  assert.deepEqual(kept(own, "ice md:thick-ice hover:solid"), ["ice", "md:thick-ice", "hover:solid"]);
  assert.deepEqual(problems(own, "ice md:thick-ice hover:solid"), []);
  // Taking them again changes nothing, and options that name none leave the aspect as it is.
  assert.deepEqual(withNamed(own, ["material-ice-blur"]).values.map(({ value }) => value), ["glass", "ice", "thick-ice", "solid"]);
  assert.equal(withNamed(material, ["material-glass-blur", "material-ice-shine", "material-solid-blur", "material-Ice-blur", "material--blur", "material-blur"]), material);
  assert.equal(withNamed(surface, ["surface-ice-blur"]), surface);
  assert.equal(namedSetting(material, "material-glass-blur"), undefined);

  // Without its option, a word says how to name it, unless it's a slip away from one there is.
  assert.deepEqual(messages(material, "ice"), ['data-material: "ice" isn\'t a value. Use glass or solid, or name it in the @plugin block, like "material-ice-blur".']);
  assert.deepEqual(messages(material, "glas"), ['data-material: "glas" isn\'t a value. Did you mean "glass"?']);
  assert.deepEqual(messages(material, "2x"), ['data-material: "2x" isn\'t a value. Use glass or solid.']);
  assert.deepEqual(messages(surface, "ice"), ['data-surface: "ice" isn\'t a value. Use flat, raised, sunken or ground, or after a prefix up or down.']);
});

test("defineAspect checks suffixes, moves and the rest default", () => {
  const throws = (definition: Partial<AspectDefinition>, message: RegExp) =>
    assert.throws(() => define({ key: "x", values: words("a", "b"), ...definition }), message);
  throws({ values: words("a", "a") }, /The value "a" of "x" is listed twice/);
  for (const name of ["a:b", "a/b", "a b", "A", "-a", "a-", ""]) throws({ values: words(name) }, /must be lowercase letters, digits and dots/);
  throws({ restDefault: "c" }, /rest default "c" isn't one of its values/);
  throws({ defaultValue: "c" }, /default "c" isn't one of its values/);
  throws({ suffixesAlone: true }, /lets suffixes stand alone but has none/);
  throws({ named: "c" }, /named values are like "c", which isn't one of its values/);
  throws({ named: "a" }, /lets an app name values like "a" by its settings, but "a" has none: name them x-a-<name>/);
  throws({ named: "a", settings: [{ key: "x-a-blur", group: "X", label: "A blur", description: "Its blur.", min: 0, max: 1, step: 1, default: 0 }], suffixes: words("z") }, /lets an app name values, so it can't have suffixes or moves/);
  throws({ suffixGroups: [{ label: "G", values: ["z"] }] }, /names "z", which isn't one of its suffixes/);
  throws({ suffixes: words("z"), suffixGroups: [{ label: "G", values: ["z"], appliesTo: ["c"] }] }, /applies to "c", which isn't one of its values/);
  throws({ suffixes: words("z"), suffixGroups: [{ label: "G", values: ["z"], appliesTo: [] }] }, /applies to no value/);
  throws({ suffixes: words("z"), suffixGroups: [{ label: "G", values: ["z"] }, { label: "H", values: ["z"] }] }, /is in two groups/);
  throws({ suffixes: words("z"), suffixGroups: [{ label: "G", values: ["z"], noneLabel: "1" }] }, /has a none label but isn't ordered/);
  // Every word reads one way.
  throws({ values: words("a", "a-b"), suffixes: words("b") }, /"a-b" of "x" reads more than one way/);
  throws({ suffixes: words("a"), suffixesAlone: true }, /"a" of "x" reads more than one way/);

  const moves = (change: Partial<AspectMoves> = {}): AspectMoves => ({ label: "Movement", values: words("up"), suffixes: [], share: 60, presets: [], ...change });
  throws({ moves: moves({ values: [] }) }, /has moves but lists none/);
  for (const share of [-1, 101, 12.5, Number.NaN]) {
    throws({ moves: moves({ share }) }, /The share the moves of "x" travel without "\/" must be a whole percentage from 0 to 100/);
  }
  throws({ moves: moves({ values: words("a") }) }, /"a" of "x" reads more than one way/);
  for (const token of ["up", "hover:a", "hover:up focus:up", "*:up", "hover:up/150"]) {
    throws({ moves: moves({ presets: [{ label: "Hover", token, description: "Rises." }] }) }, /Preset "Hover" of "x" must be one move after a prefix/);
  }
  define({ key: "x", values: words("a"), moves: moves({ presets: [{ label: "Hover", token: "hover:up", description: "Rises." }] }) });

  const plain = define({ key: "plain", values: words("a") });
  assert.equal(plain.attribute, "data-plain");
  assert.deepEqual(plain.suffixes, []);
  assert.deepEqual(plain.suffixGroups, []);
  assert.equal(plain.moves, undefined);
  assert.ok(Object.isFrozen(plain));
});

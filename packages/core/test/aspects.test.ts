import assert from "node:assert/strict";
import { test } from "node:test";
import {
  agentGuide,
  aspects,
  cssContext,
  defineAspect,
  describeChanges,
  getAspect,
  intentError,
  isStrict,
  migrationPrompt,
  moveWords,
  parseWord,
  restRules,
  restWords,
  settings,
  suggestGuide,
  toCss,
  transitionRules,
} from "../src/index.ts";
import { PHILOSOPHY } from "../src/philosophy.ts";
import tailwind from "../src/tailwind.ts";
import type { Aspect, AspectDefinition, CssRules, ParsedValue } from "../src/types.ts";

const aspect = (key: string) => getAspect(key)!;
/** A word, read: every word the registry lists parses. */
const read = (of: Aspect, word: string): ParsedValue => {
  const result = parseWord(of, word);
  assert.ok("value" in result, `${of.key}: ${word}`);
  return result.value;
};
/** A word's rules. */
const rules = (of: Aspect, word: string) => of.rules(read(of, word), cssContext(of));
/** What rules declare, as `<where> <property>`: `&` for the element, or the nested rule's key. */
const declared = (css: CssRules): string[] =>
  Object.entries(css).flatMap(([key, value]) =>
    typeof value === "string" ? [`& ${key}`] : Object.keys(value).map((property) => `${key} ${property}`),
  );
const sameKeys = (of: Aspect, words: string[], drop: (key: string) => boolean = () => false) => {
  const [first, ...others] = words.map((word) => declared(rules(of, word)).filter((key) => !drop(key)).sort());
  for (const [index, keys] of others.entries()) assert.deepEqual(keys, first, `${of.key}: ${words[index + 1]} declares what ${words[0]} does`);
};
/** Every text an agent reads from an aspect. */
const texts = (of: Aspect) => [
  of.why,
  of.description,
  ...[...of.values, ...of.suffixes, ...(of.moves?.values ?? []), ...(of.moves?.suffixes ?? [])].flatMap((option) => [option.description, option.when]),
  ...(of.moves?.presets ?? []).map((preset) => preset.description),
  of.agent.global ?? "",
  of.agent.replaces ?? "",
  ...(of.agent.notes ?? []),
  ...(of.agent.migrate ?? []),
];

test("the registry is surface, color, material, corner, density and text: the response is gone into surface moves", () => {
  assert.deepEqual(
    aspects.map((entry) => entry.key),
    ["surface", "color", "material", "corner", "density", "text"],
  );
  assert.equal(getAspect("response"), undefined);
  assert.deepEqual(settings.filter((setting) => setting.key.startsWith("response-")), []);
  assert.match(String(intentError("response", "hover press")), /Unknown aspect "response"/);
  // Every move travels the same share without `/`, which no setting changes: one element changes its own with `/`.
  assert.equal(getAspect("surface")!.moves!.share, 60);
  assert.deepEqual(settings.filter((setting) => /^surface-(up|down)$/.test(setting.key)), []);
  assert.deepEqual(
    getAspect("surface")!.moves!.presets.map((preset) => preset.token),
    ["hover:up", "focus:up", "active:down"],
  );
});

test("every aspect says why it exists, and every value, suffix and move when it fits", () => {
  for (const entry of aspects) {
    assert.ok(entry.why.trim().length > 20, `${entry.key} needs a why`);
    for (const option of [...entry.values, ...entry.suffixes, ...(entry.moves?.values ?? []), ...(entry.moves?.suffixes ?? [])]) {
      assert.ok(option.when.trim().length > 10, `${entry.key}=${option.value} needs a when`);
    }
  }
});

test("the agent texts speak the new syntax: hyphen suffixes and prefixes inside the attribute, no classes and no response", () => {
  // An intent class as the API once had them (surface-raised, color-red-tint, text-caption-muted, corner-pill):
  // not a setting (color-accent-hue) or an app's own class (text-accent, text-sm).
  const words = (entry: Aspect) => [...entry.values, ...entry.suffixes].map((option) => option.value.replaceAll(".", "\\."));
  const intentClass = new RegExp(aspects.map((entry) => `\\b${entry.key}-(?:${words(entry).join("|")})(?![\\w.-])`).join("|"));
  // A suffix written apart, as the attribute once took it: "raised 2", "red tint", "caption muted".
  const apart = /"[a-z]+ (?:2|3|tint|muted|faint)"/;
  // Settings are named like the aspects' words (color-tint): they aren't classes.
  const setting = new RegExp(`\\b(?:${settings.map((entry) => entry.key).join("|")})\\b`, "g");
  const prose = (text: string) => text.replace(setting, "");
  for (const entry of aspects) {
    for (const text of texts(entry).map(prose)) {
      assert.doesNotMatch(text, /data-response|response-(?:hover|focus|press)|"hover press"/, `${entry.key}: ${text}`);
      assert.doesNotMatch(text, intentClass, `${entry.key}: ${text}`);
      assert.doesNotMatch(text, apart, `${entry.key}: ${text}`);
      // A position behind an interaction's prefix shows only as what it is: a new position, with no move, where moves are preferred.
      for (const sentence of text.split(/(?<=[.!?])\s+/)) {
        if (/(?:hover|focus|active):(?:raised|flat|sunken|ground)\b/.test(sentence)) {
          assert.match(sentence, /no move|prefer|never/i, `${entry.key}: interaction is a move: ${sentence}`);
        }
      }
    }
  }
  for (const text of [agentGuide(), suggestGuide(), migrationPrompt(), PHILOSOPHY].map(prose)) {
    assert.doesNotMatch(text, /data-response|"hover press"/);
    assert.doesNotMatch(text, intentClass);
    assert.doesNotMatch(text, apart);
  }
  // Interaction is moves: buttons, fields, a field's wrapper, a dragged thumb.
  const surface = texts(aspect("surface")).join("\n");
  for (const usage of ["hover:up active:down", "focus:up", "focus-within:up", "data-dragging:down", "aria-selected:raised"]) assert.ok(surface.includes(usage), usage);
});

test("the agent guide explains the syntax once, then each aspect's values, suffixes and moves", () => {
  const guide = agentGuide();
  for (const entry of aspects) {
    assert.ok(guide.includes(entry.why), entry.key);
    for (const option of [...entry.values, ...entry.suffixes, ...(entry.moves?.values ?? []), ...(entry.moves?.suffixes ?? [])]) {
      assert.ok(guide.includes(option.when), `${entry.key}=${option.value}`);
    }
  }
  assert.equal(guide.split("Every attribute is written the same way").length, 2);
  for (const part of ["after a hyphen", "any Tailwind variant", "one whole value", "the one Tailwind applies last wins", "The attribute wins"]) assert.ok(guide.includes(part), part);
  assert.ok(guide.includes("- `-2`, after raised or sunken (`raised-2`)"));
  assert.ok(guide.includes("- `-tint`, after any value but neutral (`accent-tint`)"));
  assert.ok(guide.includes("- `-muted`, after any value or alone (`display-muted`, `muted`)"));
  assert.ok(guide.includes("- `up`, a move, only after a prefix (`hover:up`)"));
  assert.ok(guide.includes("- `down`, a move, only after a prefix (`active:down`)"));
  assert.ok(guide.includes("- `/<share>` after a move (`up-2/50`)"));
  // What an attribute with only prefixed values is at rest.
  assert.ok(guide.includes("- With only prefixed values: `concentric` until one applies."));
  assert.ok(guide.includes("- With only prefixed values: `same` until one applies."));
  // Only the aspects asked for.
  assert.ok(!agentGuide(["corner"]).includes("**data-surface**"));
  assert.equal(agentGuide([]), "");
  assert.ok(suggestGuide().includes(guide));
  assert.match(suggestGuide(), /^## The idea/);
  assert.ok(migrationPrompt().includes(guide.trimEnd()));
  assert.match(migrationPrompt(), /## The idea/);
});

test("intents are checked the way the attributes take them, prefixes included", () => {
  for (const [key, value] of [
    ["surface", "raised"],
    ["surface", "raised hover:up active:down"],
    ["surface", "hover:up active:down aria-selected:raised"],
    ["surface", "sunken-2 focus:up"],
    ["surface", "raised-2 hover:up-2/50 active:down data-dragging:down"],
    ["surface", "flat md:sunken"],
    ["color", "red-tint"],
    ["color", "aria-invalid:red-tint"],
    ["color", "neutral group-hover:accent"],
    ["corner", "0 md:1"],
    ["corner", "0.25 md:1.5"],
    ["density", "tight lg:same"],
    ["text", "caption-muted"],
    ["text", "caption-muted aria-selected:caption"],
    // An ink alone keeps the role around it.
    ["text", "muted"],
    ["text", "faint"],
  ] as const) {
    assert.equal(intentError(key, value), null, `${key}="${value}"`);
  }
  assert.equal(intentError("surface", null), null);
  // A warning doesn't block: a prefix that repeats the value at rest changes nothing, and that's all.
  assert.equal(intentError("surface", "raised hover:raised"), null);
  assert.match(String(intentError("surface", "")), /data-surface needs a value/);
  assert.match(String(intentError("text", "label")), /"label" isn't a value/);
  assert.match(String(intentError("surface", "rasied")), /Did you mean "raised"\?/);
  // A tint leans a neutral toward a color: the neutral has none.
  assert.match(String(intentError("color", "neutral-tint")), /-tint goes with every value but neutral/);
  assert.match(String(intentError("color", "tint")), /needs a value before it/);
  assert.match(String(intentError("color", "red tint")), /goes after the value, with a hyphen: "red-tint"/);
  assert.match(String(intentError("surface", "flat-2")), /-2 goes only with raised, sunken, up or down/);
  assert.match(String(intentError("surface", "flat raised")), /two values at rest/);
  assert.match(String(intentError("surface", "raised up")), /needs a prefix: "hover:up"/);
  assert.match(String(intentError("surface", "raised/50")), /only a movement \(up or down\) takes a share/);
  assert.match(String(intentError("surface", "*:raised")), /something other than the element/);
  assert.match(String(intentError("text", "caption-muted-faint")), /exclude one another/);
  assert.match(String(intentError("text", "caption muted")), /join them as "caption-muted"/);
  assert.match(String(intentError("shape", "round")), /Unknown aspect "shape"/);
});

test("every word at rest gets its rules, in an attribute selector, right after the aspect's own CSS", () => {
  for (const entry of aspects) {
    const context = cssContext(entry);
    const css = restRules(entry, context);
    assert.deepEqual(
      Object.keys(css),
      restWords(entry).map((word) => context.is(word)),
      entry.key,
    );
    for (const word of restWords(entry)) assert.deepEqual(css[context.is(word)], rules(entry, word), `${entry.key}: ${word}`);
  }
  assert.ok(restWords(aspect("surface")).includes("raised-2"));
  assert.ok(restWords(aspect("text")).includes("caption-muted"));
  assert.ok(restWords(aspect("color")).includes("red-tint"));
  // A token is one whole word among the attribute's, quotes escaped.
  const context = cssContext(aspect("surface"));
  assert.equal(context.is("raised-2"), '[data-surface~="raised-2"]');
  assert.equal(context.is('aria-[label="a b"]:raised'), '[data-surface~="aria-[label=\\"a b\\"]:raised"]');
});

test("rules speak only for the element: declarations, or rules on the same element", () => {
  for (const entry of aspects) {
    for (const word of [...restWords(entry), ...moveWords(entry).map((move) => `${move}/50`), ...moveWords(entry)]) {
      for (const [key, value] of Object.entries(rules(entry, word))) {
        if (typeof value === "string") continue;
        // The element with another attribute, or not, or where what's around it says (an ink alone inside a title).
        assert.match(key, /^(?:&(?:\[[\w-]+\]|:not\(\[[\w-]+\]\))+|@container style\(--_[\w-]+: [\w.]+\)(?: or style\(--_[\w-]+: [\w.]+\))*)$/, `${entry.key}: ${word}: ${key}`);
        for (const declaration of Object.values(value)) assert.equal(typeof declaration, "string");
      }
    }
  }
});

test("each situation is whole: every value of a part declares what any other does", () => {
  const surface = aspect("surface");
  sameKeys(surface, restWords(surface));
  sameKeys(surface, moveWords(surface));
  sameKeys(aspect("corner"), restWords(aspect("corner")));
  sameKeys(aspect("density"), restWords(aspect("density")));
  // A color is its pigment's number, the one thing every formula reads: its hue, past 1000 for a tint, -1 for the neutral.
  // Where a value applies, it eases its mark, which it keeps from around it
  // without one; its ink eases everywhere, through its variable, and so does
  // the full ink inside, which text there is worked out from on every frame.
  // On a ghost at rest, its text is its ink, or for the neutral the color around it.
  const color = aspect("color");
  sameKeys(color, restWords(color));
  const eases = { "--_color-eases": "--_color-color, --_surface-ink-kept, accent-color" };
  const ink = { "--_color-ink-rest": "var(--_color-ink)" };
  assert.deepEqual(rules(color, "red"), { "--_color-id": "25", ...ink, ...eases });
  assert.deepEqual(rules(color, "red-tint"), { "--_color-id": "1025", ...ink, ...eases });
  assert.deepEqual(rules(color, "accent"), { "--_color-id": "var(--config-color-accent-hue)", ...ink, ...eases });
  assert.deepEqual(rules(color, "accent-tint"), { "--_color-id": "calc(var(--config-color-accent-hue) + 1000)", ...ink, ...eases });
  assert.deepEqual(rules(color, "neutral"), { "--_color-id": "-1", "--_color-ink-rest": "currentColor", ...eases });
  // A role is whole, an ink alone too: it's the role around it with that ink.
  // Every word sets the weight's variable, which a later one replaces; only a
  // title declares the weight, and an ink alone declares it inside a title.
  const text = aspect("text");
  sameKeys(text, restWords(text), (key) => key.endsWith(" font-weight"));
  const owned = "var(--_text-weight, var(--tw-font-weight)) !important";
  const inTitle = "@container style(--_text-weight: 600)";
  for (const word of restWords(text)) {
    const { base } = read(text, word);
    const title = base !== null && ["display", "figure", "title", "heading"].includes(base);
    assert.equal(rules(text, word)["--_text-weight"], base === null ? "inherit" : title ? "600" : "initial", word);
    assert.equal(rules(text, word)["font-weight"], title ? owned : undefined, word);
    assert.deepEqual(rules(text, word)[inTitle], base === null ? { "font-weight": owned } : undefined, word);
  }
  // An ink is a share of the full ink and the contrast it keeps on the fill where it is.
  assert.deepEqual(rules(text, "muted"), {
    "--_text-step": "inherit",
    "--_text-leading": "inherit",
    "--_text-tracking": "inherit",
    "--_text-weight": "inherit",
    "--_text-ink": "0.7",
    "--_text-floor": "3",
    [inTitle]: { "font-weight": owned },
  });
  assert.equal(rules(text, "faint")["--_text-floor"], "2");
  assert.equal(rules(text, "caption")["--_text-ink"], "1");
  assert.equal(rules(text, "caption-faint")["--_text-ink"], "0.48");
});

test("a position is measured from the parent, a move from where the element is", () => {
  const surface = aspect("surface");
  // What a position draws follows from its level at rest: it names no shadow.
  // It shows its paint, so its text is its own ink, and so is the full ink
  // inside, each through what eases where it isn't placed (D14). Its numbers
  // are as much as the page paints: none with --config-paint at 0.
  assert.deepEqual(rules(surface, "raised"), {
    "--_surface-position": "var(--config-paint)",
    "--_surface-dz-rest": "var(--config-paint)",
    "--_surface-from-ground": "0",
    "--_surface-color": "var(--_surface-ink-own)",
    "--_surface-ink-kept": "var(--_surface-ink-own)",
  });
  assert.equal(rules(surface, "raised-2")["--_surface-dz-rest"], "calc(2 * var(--config-paint))");
  assert.equal(rules(surface, "sunken-3")["--_surface-dz-rest"], "calc(-3 * var(--config-paint))");
  assert.equal(rules(surface, "flat")["--_surface-dz-rest"], "0");
  assert.equal(rules(surface, "ground")["--_surface-from-ground"], "var(--config-paint)");
  // Without a share, a move goes 60% of its levels; with one, exactly that.
  const dz = (word: string) => surface.rules(read(surface, word), cssContext(surface))["--_surface-dz-move"];
  assert.equal(dz("up"), "calc(0.6 * var(--config-paint))");
  assert.equal(dz("down-2"), "calc(-1.2 * var(--config-paint))");
  assert.equal(dz("up-3"), "calc(1.8 * var(--config-paint))");
  assert.equal(dz("up-2/50"), "var(--config-paint)");
  assert.equal(dz("up-3/60"), "calc(1.8 * var(--config-paint))");
  assert.equal(dz("down-3/100"), "calc(-3 * var(--config-paint))");
  assert.equal(dz("down/0"), "0");
  // Moving, a ghost shows its paint, and its text and the text inside take its ink; at rest it keeps the ink around it.
  assert.equal(rules(surface, "up")["--_surface-ink-kept"], "var(--_surface-ink-own)");
  assert.equal(rules(surface, "up")["--_surface-color"], "var(--_surface-ink-own)");
  // A move never sets a position: a ghost stays one, and shows its paint only while it moves.
  for (const word of moveWords(surface)) assert.ok(!("--_surface-position" in rules(surface, word)), word);
  const css = toCss(surface.css(cssContext(surface)));
  assert.match(css, /--_surface-shown: max\(var\(--_surface-position\), var\(--_surface-rising\), var\(--_surface-sinking\)\);/);
  assert.match(css, /background-color: oklch\(from var\(--_surface-fill\) l c h \/ calc\(alpha \* var\(--_surface-alpha\)\)\) !important;/);
  assert.match(css, /@property --_surface-position \{\n\s+syntax: "<number>";\n\s+inherits: false;\n\s+initial-value: 0;/);
  assert.match(css, /@property --_surface-dz-move \{/);
  assert.doesNotMatch(css, /dz-state|_surface-steps|data-response/);
  // Moves only apply to an element that can be used, and not inside one that
  // can't, but in a disabled fieldset's first legend, which HTML leaves enabled.
  assert.equal(
    surface.moves!.when,
    ':not(:disabled, [aria-disabled="true"], [aria-disabled="true"] *, :disabled:not(fieldset) *, fieldset:disabled > :not(legend:first-of-type), fieldset:disabled > :not(legend:first-of-type) *)',
  );
  // D8: its shadows come from its level above its parent, whatever moved it: above it, lit and
  // casting as far as its height, so pushed in it casts less; below it, a recess as deep as it is.
  assert.match(css, /--_surface-lit: clamp\(0, var\(--_surface-dz\) \* 1000, 1\);/);
  assert.match(css, /--_surface-below: clamp\(0, var\(--_surface-dz\) \* -1000, 1\);/);
  assert.match(css, /--_surface-recess: calc\(max\(0, -1 \* var\(--_surface-dz\)\) \* /);
  // D11 and D14: a move keeps its fill on the side of the switch it rests on,
  // and what sits on it steps from there; a fill at rest never moves. Every
  // color is worked out on every frame from the tone painted then, which eases.
  assert.match(css, /--_surface-l: clamp\(calc\(var\(--_surface-light-rest\) \* min\(var\(--_surface-limit\), var\(--_surface-l-rest\)\)\), var\(--_surface-l-target\), /);
  assert.match(css, /--_surface-l-now: var\(--_surface-l\);/);
  assert.match(css, /--_surface-fill: oklch\(var\(--_surface-l-now\) /);
  // D14: the side its ink takes is one or the other, never between.
  assert.match(css, /--_surface-light-rest: max\(0, sign\(var\(--_surface-y-rest\) - 0\.179129\)\);/);
  assert.match(css, /@property --_surface-l-now \{\n\s+syntax: "<number>";\n\s+inherits: false;/);
});

test("the attribute wins on what it owns, and only there", () => {
  const css = (key: string) => toCss(aspect(key).css(cssContext(aspect(key))));
  const surface = css("surface");
  for (const property of ["background-color", "color", "border-color", "box-shadow"]) {
    assert.match(surface, new RegExp(`\\[data-surface\\] \\{[^}]*\\n\\s+${property}: [^;]+ !important;`), property);
  }
  // Its box-shadow is whole: none of Tailwind's shadow, ring or inset layers.
  assert.doesNotMatch(surface, /--tw-/);
  // Automatic paint stays a default that classes override.
  assert.match(surface, /body \{\n\s+background-color: var\(--_surface-fill\);\n\s+color: var\(--_surface-ink\);/);
  assert.match(surface, /::file-selector-button \{\n\s+border-color: var\(--_surface-edge\);/);
  assert.match(css("corner"), /border-radius: calc\(var\(--_corner-r\) \* var\(--config-paint\)\) !important;/);
  const text = css("text");
  for (const property of ["font-size", "line-height", "letter-spacing", "color"]) {
    assert.match(text, new RegExp(`\\[data-text\\] \\{[^}]*\\n\\s+${property}: [^;]+ !important;`), property);
  }
  // Placeholders take the faint ink where they are, as a default.
  // Its floor reads the full ink's luminance, `y` in XYZ, colored or not.
  assert.match(text, /::placeholder \{\n\s+color: color\(from var\(--_surface-ink-full\) srgb r g b \/ calc\(alpha \* min\(1, max\(0\.48, [^;]+\)\);\n/);
  // Only titles own their weight, in their own words' rules: nothing every element with the attribute has declares one.
  assert.doesNotMatch(text, /font-weight/);
  // Density owns nothing: the size the body's role gives, and what a region
  // inherits (the role there, plus its distance from the role around,
  // rescaled), are classes' to change. Past the regions density measures, the
  // text a region inherits stays as it is.
  assert.match(text, /body \{[^}]*\n\s+font-size: var\(--_text-font-size\);/);
  assert.match(
    text,
    /\[data-density\]:not\(body, \[data-density\] \[data-density\] \[data-density\] \[data-density\] \[data-density\]\) \{\n\s+font-size: calc\(var\(--_text-font-size\) \+ \(1em - round\([^;]+ \* sqrt\(var\(--_density-scale-parent\)\), 1px\)\) \* sqrt\(var\(--_density-scale\) \/ var\(--_density-scale-parent\)\)\);\n\}/,
  );
  assert.doesNotMatch(text, /\[data-density\][^{]*\{[^}]*!important/);
  assert.doesNotMatch(css("density"), /!important|font-size/);
  // Off a surface, a color owns the text color and the mark of a native control; without a value they're the ones around it.
  // The text color goes through its variable, which is currentcolor without a value.
  const color = css("color");
  assert.match(color, /\[data-color\]:not\(\[data-surface\]\):not\(\[data-text\]\) \{\n\s+--_color-color: var\(--_color-ink\);\n\s+color: var\(--_color-color\) !important;/);
  // D14: off a surface, its ink is found for where the surface around lands, so it eases once with it.
  assert.match(
    color,
    /\[data-color\]:not\(\[data-surface\]\) \{\n\s+--_color-fill-y: var\(--_surface-luminance\);\n\s+--_color-dark: max\(0, sign\(var\(--_color-fill-y\) - var\(--_surface-switch\)\)\);\n\s+--_color-reach: [^;]+;\n\s+--_surface-ink-kept: var\(--_color-ink\);\n\s+--_surface-ink-full: var\(--_surface-ink-kept\);\n\s+accent-color: var\(--_color-ink\) !important;/,
  );
  // On a surface it's its pigment: the surface paints it.
  assert.match(color, /\[data-color\]\[data-surface\] \{\n\s+--_surface-pigment: var\(--_color-painted, calc\(/);
});

test("the plugin adds no classes: each aspect's own CSS, then its words at rest, in registry order", () => {
  const bases: CssRules[] = [];
  const utilities: string[] = [];
  const api = {
    addBase: (css: CssRules) => bases.push(css),
    matchUtilities: (entries: Record<string, unknown>) => utilities.push(...Object.keys(entries)),
    theme: () => ({ px: "1px" }),
  };
  (tailwind as unknown as (options: Record<string, unknown>) => { handler: (api: unknown) => void })({ "surface-step": 0.04 }).handler(api);
  assert.deepEqual(utilities, ["p", "px", "py", "ps", "pe", "pbs", "pbe", "pt", "pr", "pb", "pl"]);
  const [root, ...rest] = bases;
  assert.equal((root[":root"] as CssRules)["--config-surface-step"], "0.04");
  assert.equal((root[":root"] as CssRules)["--config-strict"], "0");
  assert.equal(rest.length, aspects.length * 2 + 1);
  for (const [index, entry] of aspects.entries()) {
    const context = cssContext(entry);
    assert.deepEqual(Object.keys(rest[index * 2]), Object.keys(entry.css(context)), `${entry.key}'s own CSS`);
    assert.deepEqual(Object.keys(rest[index * 2 + 1]), Object.keys(restRules(entry, context)), `${entry.key}'s words at rest`);
  }
  // Last, the one transition, reading what each attribute eases.
  assert.deepEqual(rest.at(-1), transitionRules());
});

// D10: an element eases what its own attributes paint, and only that.
test("each element eases what its own attributes paint, in one transition, never with reduced motion", () => {
  assert.deepEqual(aspect("surface").eases, ["background-color", "color", "border-color", "box-shadow"]);
  assert.deepEqual(aspect("color").eases, ["color", "accent-color"]);
  assert.deepEqual(aspect("material").eases, ["backdrop-filter"]);
  assert.deepEqual(aspect("corner").eases, ["border-radius"]);
  assert.deepEqual(aspect("text").eases, ["color"]);
  assert.deepEqual(aspect("density").eases, []);
  // What it keeps from around it without a value (a ghost's text, a color's ink
  // and mark) follows what's around it there. The text color eases everywhere
  // through a variable that is currentcolor where it's kept, so a return to no
  // value eases back to the color around it; the mark eases only where a value applies.
  assert.deepEqual(aspect("surface").keepsAround, ["color"]);
  assert.deepEqual(aspect("color").keepsAround, ["color", "accent-color"]);
  for (const key of ["material", "corner", "density", "text"]) assert.deepEqual(aspect(key).keepsAround, [], key);
  const motion = "var(--config-surface-motion)";
  const inert = "--_surface-inert";
  const universal = { syntax: '"*"', inherits: "false" };
  const kept = { syntax: '"<color>"', inherits: "false", "initial-value": "currentcolor" };
  const all = transitionRules();
  // Each aspect's own list, never inherited: an element doesn't ease what an attribute around it paints.
  for (const key of ["surface", "color", "material", "corner", "text"]) assert.deepEqual(all[`@property --_${key}-eases`], universal, key);
  assert.equal(all["@property --_density-eases"], undefined);
  assert.deepEqual(all["@media (prefers-reduced-motion: no-preference)"], {
    // Density eases nothing, so an element with only data-density keeps the transitions its classes give it.
    "body, [data-surface], [data-color], [data-material], [data-corner], [data-text]": {
      transition: motion,
      "transition-property": `var(--_surface-eases, ${inert}), var(--_color-eases, ${inert}), var(--_material-eases, ${inert}), var(--_corner-eases, ${inert}), var(--_text-eases, ${inert})`,
    },
  });
  const list = (rule: string, variable: string) => String((all[rule] as Record<string, string>)[variable]).split(", ");
  // The text color of what keeps it from around it eases through its own variable, never as color itself.
  assert.deepEqual(all["@property --_surface-color"], kept);
  assert.deepEqual(all["@property --_color-color"], kept);
  for (const [key, rule] of [["surface", ":where([data-surface])"], ["color", ":where([data-color])"]]) {
    assert.ok(list(rule, `--_${key}-eases`).includes(`--_${key}-color`), key);
    assert.ok(!list(rule, `--_${key}-eases`).includes("color"), key);
  }
  for (const property of ["background-color", "border-color", "box-shadow"]) assert.ok(list(":where([data-surface])", "--_surface-eases").includes(property), property);
  // Without a value, a color's mark follows the one around it; a value eases it.
  assert.ok(!list(":where([data-color])", "--_color-eases").includes("accent-color"));
  assert.deepEqual(all[":where([data-corner])"], { "--_corner-eases": "border-radius" });
  assert.equal(all["@property --_text-color"], undefined);
  // D14: a surface's ink and a text's are worked out on every frame from what
  // eases in their place, so neither eases across its fill (easesThrough).
  for (const name of ["--_surface-l-now", "--_surface-position-now", "--_surface-shown-now", "--_surface-ink-kept"]) {
    assert.ok(list(":where([data-surface])", "--_surface-eases").includes(name), name);
  }
  assert.ok(list(":where([data-color])", "--_color-eases").includes("--_surface-ink-kept"));
  assert.deepEqual(all[":where([data-text])"], { "--_text-eases": "--_text-ink, --_text-floor" });
  // A sheet's blur, its bend and how much its fill covers ease through the numbers they're made of.
  assert.deepEqual(all[":where([data-material])"], { "--_material-eases": "--_material-clarity-now, --_material-soft, --_material-edge" });
  // A value eases all of it: a color its mark too. Where the list is the same at
  // rest (a surface eases its text color everywhere), the attribute's says it all.
  for (const word of [...restWords(aspect("surface")), ...moveWords(aspect("surface"))]) {
    assert.equal(rules(aspect("surface"), word)["--_surface-eases"], undefined, word);
  }
  assert.deepEqual(rules(aspect("color"), "red")["--_color-eases"]?.toString().split(", "), [...list(":where([data-color])", "--_color-eases"), "accent-color"]);
  assert.equal(rules(aspect("corner"), "1")["--_corner-eases"], undefined);
  assert.equal(rules(aspect("text"), "caption")["--_text-eases"], undefined);
  // The page is the ground: it eases a surface's paint, which a new dimmer changes.
  assert.match(toCss(aspect("surface").css(cssContext(aspect("surface")))), /body \{[^}]*\n\s+--_surface-eases: background-color, color, border-color, box-shadow;/);
  // No aspect writes a transition of its own on an element, which would replace the others' on one with both. A sheet's layer has its own.
  for (const entry of aspects) {
    const own = Object.entries(entry.css(cssContext(entry))).filter(([selector]) => !selector.endsWith("::before"));
    assert.doesNotMatch(toCss(Object.fromEntries(own)), /transition/, entry.key);
  }
  const throws = (fields: Pick<AspectDefinition, "eases" | "keepsAround" | "easesThrough">, message: RegExp) =>
    assert.throws(
      () => defineAspect({ key: "x", label: "X", description: "An aspect.", why: "A test.", values: [{ value: "a", label: "A", description: "A.", when: "Always." }], agent: {}, css: () => ({}), rules: () => ({}), ...fields }),
      message,
    );
  throws({ eases: ["--_surface-l"] }, /"--_surface-l" in what "x" eases isn't a CSS property/);
  throws({ eases: ["Color"] }, /isn't a CSS property/);
  throws({ eases: ["color", "color"] }, /"color" is listed twice in what "x" eases/);
  throws({ eases: ["color"], keepsAround: ["accent-color"] }, /"accent-color", which "x" keeps from around it, isn't one of what it eases/);
  throws({ eases: ["color"], keepsAround: ["color", "color"] }, /"color" is listed twice in what "x" keeps from around it/);
  throws({ eases: ["color"], easesThrough: { "box-shadow": ["--_x-a"] } }, /"box-shadow", which "x" eases through internal variables, isn't one of what it eases/);
  throws({ eases: ["color"], easesThrough: { color: ["x-a"] } }, /"x-a", which "color" of "x" eases through, must be an internal variable/);
});

test("a change is the attribute's whole value, and the classes it owns there", () => {
  assert.deepEqual(describeChanges({ surface: "raised hover:up active:down" }, "flex bg-white p-4 shadow-sm hover:bg-gray-50"), [
    "Set data-surface=\"raised hover:up active:down\" and remove `bg-white` `shadow-sm` `hover:bg-gray-50`.",
  ]);
  assert.deepEqual(describeChanges({ text: "caption-muted aria-selected:caption", corner: null }, "text-xs text-gray-500"), [
    "Remove data-corner.",
    "Set data-text=\"caption-muted aria-selected:caption\" and remove `text-xs` `text-gray-500`.",
  ]);
});

test("accepted suggestions appear in the migration prompt, by page", () => {
  const prompt = migrationPrompt({
    elements: [{ page: "/demo/", element: 'button "Deploy"', source: "src/ColorLab.tsx:49:7", instruction: 'Set data-surface="raised" on this element.' }],
  });
  assert.match(prompt, /### Elements already decided/);
  assert.match(prompt, /#### \/demo\/\n\n- \*\*button "Deploy"\*\* \(src\/ColorLab\.tsx:49:7\)/);
  // Every setting goes in the block.
  assert.match(prompt, /\n {2}surface-motion: 1;\n {2}color-accent-hue: 262;\n/);
});

test("strict turns off the Tailwind scales the aspects replace", () => {
  assert.equal(isStrict({}), false);
  assert.equal(isStrict({ strict: 1 }), true);
  assert.equal(isStrict({ strict: "1" }), true);
  assert.equal(isStrict({ strict: 0 }), false);
  const config = (options: Record<string, unknown>) => (tailwind as unknown as (options: Record<string, unknown>) => { config?: { theme?: Record<string, unknown> } })(options).config;
  assert.deepEqual(config({})?.theme, undefined);
  assert.deepEqual(Object.keys(config({ strict: 1 })?.theme ?? {}).sort(), ["borderRadius", "boxShadow", "colors", "fontSize", "insetShadow"]);
});

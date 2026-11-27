import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { aspects, cssContext, DIMMER, groupApplies, intentClasses, settings, settingVar, STRICT, strictTheme, toCss } from "../src/index.ts";

// packages/core/src/aspects/AGENTS.md lists every name an app can use. These
// tests keep it exact (nothing the registry defines is missing from it, and
// nothing it lists is gone) and keep every name in the taxonomy it teaches.

const doc = readFileSync(new URL("../src/aspects/AGENTS.md", import.meta.url), "utf8");
const codes = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1]!);
const section = (title: string) => {
  const start = doc.indexOf(`## ${title}\n`);
  assert.ok(start >= 0, `AGENTS.md has no "## ${title}" section`);
  const end = doc.indexOf("\n## ", start + 1);
  return doc.slice(start, end < 0 ? undefined : end);
};
/** A section's table rows, as their cells, without the header. */
const rows = (title: string) =>
  section(title)
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2)
    .map((line) => line.split("|").slice(1, -1));
const add = "Add it to packages/core/src/aspects/AGENTS.md";

const publicVariables = aspects.flatMap((aspect) => Object.keys(aspect.variables));

test("the inventory lists every attribute, value, class, variable and setting", () => {
  const listed = new Set(codes(doc));
  const names = [
    ...aspects.flatMap((aspect) => [aspect.attribute, ...[...aspect.values, ...aspect.modifiers].map((option) => option.value)]),
    ...intentClasses.keys(),
    ...publicVariables,
    ...settings.flatMap((setting) => [setting.key, settingVar(setting.key)]),
    DIMMER,
    STRICT.option,
    STRICT.variable,
    ...strictTheme.map((namespace) => `--${namespace}-*`),
  ];
  const missing = names.filter((name) => !listed.has(name));
  assert.deepEqual(missing, [], `${add}: ${missing.join(", ")}`);
});

test("the inventory lists nothing that's gone", () => {
  const gone: string[] = [];
  for (const [attribute, ...cells] of rows("Attributes")) {
    const aspect = aspects.find((entry) => entry.attribute === codes(attribute!)[0]);
    if (!aspect) {
      gone.push(attribute!.trim());
      continue;
    }
    const tokens = [...aspect.values, ...aspect.modifiers].map((option) => option.value);
    gone.push(...codes(cells.join("|")).filter((code) => !code.includes("=") && !tokens.includes(code)));
  }
  for (const [, classes] of rows("Classes")) gone.push(...codes(classes!).filter((name) => !intentClasses.has(name)));
  for (const [variable] of rows("Variables")) gone.push(...codes(variable!).filter((name) => !publicVariables.includes(name)));
  const configuration = [DIMMER, STRICT.variable, ...settings.map((setting) => settingVar(setting.key))];
  const options = [STRICT.option, ...settings.map((setting) => setting.key)];
  for (const [variable, option] of rows("Configuration")) {
    gone.push(...codes(variable!).filter((name) => !configuration.includes(name)));
    gone.push(...codes(option!).filter((name) => /^[a-z][a-z0-9-]*$/.test(name) && !options.includes(name)));
  }
  assert.deepEqual(gone, [], `Remove from packages/core/src/aspects/AGENTS.md: ${gone.join(", ")}`);
});

test("every value has its class, named like the attribute, and no other class exists", () => {
  for (const aspect of aspects) {
    const expected = aspect.values.map((option) => `${aspect.key}-${option.value}`);
    for (const modifier of aspect.modifiers) {
      const group = aspect.modifierGroups.find((entry) => entry.values.includes(modifier.value));
      for (const option of aspect.values) {
        if (!group || groupApplies(group, option.value)) expected.push(`${aspect.key}-${option.value}-${modifier.value}`);
      }
      if (aspect.modifiersAlone) expected.push(`${aspect.key}-${modifier.value}`);
    }
    const actual = [...intentClasses].filter(([, key]) => key === aspect.key).map(([name]) => name);
    assert.deepEqual([...actual].sort(), [...expected].sort(), `${aspect.key}'s classes mirror its values`);
  }
});

test("every custom property the plugin declares is public, configuration or internal", () => {
  const css = aspects
    .map((aspect) => toCss({ ...aspect.css(cssContext(aspect)), ...aspect.classes?.(cssContext(aspect)) }))
    .join("");
  const declared = new Set([
    ...[...css.matchAll(/(?:^|[\s{;])(--[\w-]+)\s*:/g)].map((match) => match[1]!),
    ...[...css.matchAll(/@property (--[\w-]+)/g)].map((match) => match[1]!),
  ]);
  // Tailwind's own variables, which density and the surface shadow follow.
  const tailwind = /^--(spacing|text-(xs|sm|base|lg|[2-9]?xl)|tw-[\w-]+)$/;
  const stray = [...declared].filter(
    (name) => !name.startsWith("--config-") && !name.startsWith("--_") && !publicVariables.includes(name) && !tailwind.test(name),
  );
  assert.deepEqual(stray, [], `Name them --config-* (settings), --_* (internal) or list them in an aspect's variables: ${stray.join(", ")}`);
  for (const name of publicVariables) assert.ok(declared.has(name), `${name} is in an aspect's variables but its CSS doesn't declare it`);
});

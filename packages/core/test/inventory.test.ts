import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { aspects, DIMMER, intentClasses, settings } from "../src/index.ts";

// packages/core/src/aspects/AGENTS.md lists every name an app can use. These
// tests keep it exact: nothing the registry defines is missing from it, and
// nothing it lists is gone.

const doc = readFileSync(new URL("../src/aspects/AGENTS.md", import.meta.url), "utf8");
const codes = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1]!);
const section = (title: string) => {
  const start = doc.indexOf(`## ${title}\n`);
  assert.ok(start >= 0, `AGENTS.md has no "## ${title}" section`);
  const end = doc.indexOf("\n## ", start + 1);
  return doc.slice(start, end < 0 ? undefined : end);
};
/** A section's table rows, as their cells. */
const rows = (title: string) =>
  section(title)
    .split("\n")
    .filter((line) => line.startsWith("| `"))
    .map((line) => line.split("|").slice(1, -1));
const add = "Add it to packages/core/src/aspects/AGENTS.md";

test("the inventory lists every attribute, value, class, theme name and setting", () => {
  const listed = new Set(codes(doc));
  const names = [
    ...aspects.flatMap((aspect) => [
      aspect.attribute,
      ...aspect.values.map((option) => option.value),
      ...aspect.modifiers.map((option) => option.value),
      ...Object.keys(aspect.colors),
      ...Object.keys(aspect.spacing),
    ]),
    ...intentClasses.keys(),
    ...settings.map((setting) => setting.key),
    DIMMER,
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
  for (const [, classes] of rows("Intent classes")) gone.push(...codes(classes!).filter((name) => !intentClasses.has(name)));
  const colors = aspects.flatMap((aspect) => Object.keys(aspect.colors));
  for (const [color] of rows("Theme colors")) gone.push(...codes(color!).filter((name) => !colors.includes(name)));
  const measures = aspects.flatMap((aspect) => Object.keys(aspect.spacing));
  for (const [measure] of rows("Theme measures")) gone.push(...codes(measure!).filter((name) => !measures.includes(name)));
  for (const [setting] of rows("Settings")) gone.push(...codes(setting!).filter((key) => !settings.some((entry) => entry.key === key)));
  assert.deepEqual(gone, [], `Remove from packages/core/src/aspects/AGENTS.md: ${gone.join(", ")}`);
});

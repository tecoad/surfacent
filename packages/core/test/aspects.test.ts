import assert from "node:assert/strict";
import { test } from "node:test";
import { agentGuide, aspects, getAspect, intentClasses, intentError, isStrict, migrationPrompt, suggestGuide, valueTokens } from "../src/index.ts";
import tailwind from "../src/tailwind.ts";

test("every aspect says why it exists, and every value and modifier when it fits", () => {
  for (const aspect of aspects) {
    assert.ok(aspect.why.trim().length > 20, `${aspect.key} needs a why`);
    for (const option of [...aspect.values, ...aspect.modifiers]) {
      assert.ok(option.when.trim().length > 10, `${aspect.key}=${option.value} needs a when`);
    }
  }
});

test("the agent guide, the suggestion guide and the migration prompt carry the same reasons", () => {
  const guide = agentGuide();
  for (const aspect of aspects) {
    assert.ok(guide.includes(aspect.why), aspect.key);
    for (const option of aspect.values) assert.ok(guide.includes(option.when), `${aspect.key}=${option.value}`);
  }
  assert.ok(suggestGuide().includes(guide));
  assert.match(suggestGuide(), /^## The idea/);
  assert.ok(migrationPrompt().includes(guide.trimEnd()));
  assert.match(migrationPrompt(), /## The idea/);
});

test("intents are checked the way the attributes take them", () => {
  assert.equal(intentError("surface", "raised"), null);
  assert.equal(intentError("surface", null), null);
  assert.equal(intentError("response", "hover press"), null);
  assert.equal(intentError("color", "red tint"), null);
  assert.equal(intentError("text", "caption muted"), null);
  // An ink alone keeps the role around it.
  assert.equal(intentError("text", "muted"), null);
  assert.deepEqual(valueTokens(getAspect("text")!, "faint"), ["faint"]);
  assert.match(String(intentError("text", "label")), /not "label"/);
  // A tint leans a neutral toward a color: the neutral has none.
  assert.match(String(intentError("color", "neutral tint")), /only go with/);
  assert.match(String(intentError("color", "tint")), /not "tint"/);
  assert.match(String(intentError("surface", "raised flat")), /modifiers/);
  assert.equal(intentError("surface", "sunken 2"), null);
  assert.match(String(intentError("surface", "flat 2")), /only go with raised or sunken/);
  // A step left on a value it doesn't go with is dropped, as the CSS ignores it.
  assert.deepEqual(valueTokens(getAspect("surface")!, "flat 2"), ["flat"]);
  assert.match(String(intentError("text", "caption muted faint")), /exclude one another/);
  assert.match(String(intentError("text", "muted faint")), /exclude one another/);
  assert.match(String(intentError("response", "hover click")), /not click/);
  assert.match(String(intentError("shape", "round")), /Unknown aspect "shape"/);
});

test("accepted suggestions appear in the migration prompt, by page", () => {
  const prompt = migrationPrompt({
    elements: [{ page: "/demo/", element: 'button "Deploy"', source: "src/ColorLab.tsx:49:7", instruction: 'Set data-surface="raised" on this element.' }],
  });
  assert.match(prompt, /### Elements already decided/);
  assert.match(prompt, /#### \/demo\/\n\n- \*\*button "Deploy"\*\* \(src\/ColorLab\.tsx:49:7\)/);
});

test("states switch intents with classes that stand for their values", () => {
  for (const name of ["surface-raised", "surface-ground", "color-accent", "color-red-tint", "color-neutral"]) {
    assert.ok(intentClasses.has(name), name);
  }
  assert.equal(intentClasses.get("color-accent"), "color");
  // A surface class resets what any other value set, so it can stand in for the attribute.
  const classes = getAspect("surface")!.classes!({} as never);
  const raised = JSON.stringify(classes["surface-raised"]);
  for (const property of ["--_surface-dz-rest", "--_surface-shadow", "--_surface-n", "--_surface-l-target", "--_surface-z", "background-color"]) {
    assert.ok(raised.includes(property), property);
  }
  // Its steps too: surface-raised is one step whatever the attribute says, surface-raised-2 two.
  assert.match(raised, /"--_surface-steps":"1"/);
  assert.match(JSON.stringify(classes["surface-raised-2"]), /"--_surface-steps":"2"/);
  assert.match(JSON.stringify(classes["surface-sunken-3"]), /"--_surface-steps":"3"/);
  assert.equal(classes["surface-flat-2"], undefined);
});

test("the mirror classes of the other aspects", () => {
  for (const [name, key] of [
    ["response-hover", "response"],
    ["corner-0.5", "corner"],
    ["corner-concentric", "corner"],
    ["density-loose", "density"],
    ["text-body", "text"],
    ["text-caption-muted", "text"],
    ["text-faint", "text"],
  ]) {
    assert.equal(intentClasses.get(name!), key, name);
  }
  // A role class is the whole value: its size and full ink. An ink alone keeps the role.
  const text = getAspect("text")!.classes!({} as never);
  assert.match(JSON.stringify(text["text-caption"]), /"font-size".*"color":"var\(--_surface-ink\)"/);
  assert.deepEqual(text["text-muted"], { color: "var(--_surface-ink-muted)" });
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

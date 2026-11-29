// `surfacent lint [root]`, as CI runs it: a process that prints each problem
// and exits 1 while there's an error, so the build that only warns has a
// check that fails.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../..", import.meta.url));
const cli = path.join(repo, "packages/mcp/src/cli.ts");
const plugin = `@plugin "${path.join(repo, "packages/core/src/tailwind.ts")}";\n`;
const temporary: string[] = [];

after(() => {
  for (const root of temporary) fs.rmSync(root, { recursive: true, force: true });
});

/** A project with these files and the repo's packages installed, its CSS loading surfacent's plugin unless the files give one. */
function project(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "surfacent-lint-"));
  temporary.push(root);
  fs.symlinkSync(path.join(repo, "node_modules"), path.join(root, "node_modules"));
  for (const [name, content] of Object.entries({ "src/index.css": `@import "tailwindcss";\n${plugin}`, ...files })) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), content);
  }
  return root;
}

/** Runs `surfacent lint` from the project's folder: the exit code, each problem (stdout) and the notes (stderr). */
function lint(root: string, folder = ".") {
  const result = spawnSync(process.execPath, [cli, "lint", folder], { cwd: root, encoding: "utf8" });
  return { code: result.status, problems: result.stdout.split("\n").filter(Boolean), notes: result.stderr.split("\n").filter(Boolean) };
}

test("an error fails: each problem with its file, line and column, and a count", () => {
  const root = project({ "src/App.tsx": 'export const App = () => <div data-surface="rasied" />;\n' });
  const { code, problems, notes } = lint(root);
  assert.equal(code, 1);
  assert.deepEqual(problems, [`src/App.tsx:1:45  error    data-surface: "rasied" isn't a value. Did you mean "raised"?`]);
  assert.deepEqual(notes, ["surfacent lint: 1 error and 0 warnings in 1 file."]);
});

test("warnings alone pass, and so does clean code", () => {
  const warned = project({
    "src/App.tsx": ['<div data-surface="raised hover:raised" />', "export const Card = ({ bp }) => <div data-surface={`${bp}:raised`} />;"].join("\n"),
  });
  const result = lint(warned);
  assert.equal(result.code, 0, result.problems.join("\n"));
  assert.deepEqual(
    result.problems.map((line) => line.split(/\s+/).slice(0, 2).join(" ")),
    ["src/App.tsx:1:27 warning", "src/App.tsx:2:38 warning"],
  );
  assert.deepEqual(result.notes, ["surfacent lint: 0 errors and 2 warnings in 1 file."]);

  const clean = project({ "src/App.tsx": '<button data-surface="raised hover:up active:down" data-color="accent" data-corner="concentric" />\n' });
  assert.deepEqual(lint(clean), { code: 0, problems: [], notes: ["surfacent lint: no problems."] });
});

test("a value a condition picks in JSX fails: the draft's table catches it, and only the repeat is a warning", () => {
  const root = project({ "src/Tab.tsx": 'export const Tab = ({ on }) => <button data-surface={on ? "raised" : "flat"} />;\n' });
  const { code, problems } = lint(root);
  assert.equal(code, 1);
  assert.deepEqual(problems, [
    'src/Tab.tsx:1:40  error    data-surface: a condition picks the value; write the state as a prefix instead, like data-surface="flat aria-pressed:raised".',
  ]);
});

test("with several CSS files that load the plugin, a prefix any of them knows passes, whichever comes first", () => {
  const files = {
    "src/admin.css": `@import "tailwindcss";\n@custom-variant pinned (&[data-pinned="true"]);\n${plugin}`,
    "src/index.css": `@import "tailwindcss";\n@custom-variant selected (&[aria-selected="true"]);\n${plugin}`,
    "src/App.tsx": '<a data-surface="selected:raised" />\n',
    "src/Admin.tsx": '<a data-surface="pinned:raised" />\n',
  };
  const root = project(files);
  assert.deepEqual(lint(root), { code: 0, problems: [], notes: ["surfacent lint: no problems."] });
  // A prefix none of them knows still fails.
  fs.writeFileSync(path.join(root, "src/Admin.tsx"), '<a data-surface="pined:raised" />\n');
  const { code, problems } = lint(root);
  assert.equal(code, 1);
  assert.deepEqual(problems, [`src/Admin.tsx:1:18  error    data-surface: "pined" in "pined:raised" isn't a Tailwind variant or one of this project's. Did you mean "pinned"?`]);
});

test("a :visited variant fails: it never applies to an attribute", () => {
  const root = project({ "src/Link.tsx": '<a data-color="visited:accent" />\n' });
  const { code, problems } = lint(root);
  assert.equal(code, 1);
  assert.match(problems[0] ?? "", /^src\/Link\.tsx:1:16 {2}error {4}data-color: "visited:accent" never applies: /);
  // A negation applies everywhere, the same as no prefix: a warning, which passes.
  fs.writeFileSync(path.join(root, "src/Link.tsx"), '<a data-color="not-visited:accent" />\n<a data-color="[&:is(:link,:visited)]:accent" />\n');
  const negated = lint(root);
  assert.equal(negated.code, 0, negated.problems.join("\n"));
  assert.deepEqual(negated.problems, [`src/Link.tsx:1:16  warning  data-color: "not-visited:accent" is the same as "accent", with no prefix: browsers take only a link's colors from :visited, and attributes work through variables, so to them no link is visited.`]);
  // The same negation written as a list or one :not() after another: the same warning, naming the negation.
  fs.writeFileSync(path.join(root, "src/Link.tsx"), '<a data-surface="[&:not(:visited,:hover)]:raised" />\n<a data-surface="[&:not(:visited):not(:hover)]:raised" />\n');
  const equivalent = lint(root);
  assert.equal(equivalent.code, 0, equivalent.problems.join("\n"));
  assert.deepEqual(
    equivalent.problems.map((problem) => problem.replace(/: browsers take .*$/, "")),
    [
      'src/Link.tsx:1:18  warning  data-surface: "[&:not(:visited,:hover)]:raised" tests :visited in a negation (:not(:visited, :hover)), which every link passes',
      'src/Link.tsx:2:18  warning  data-surface: "[&:not(:visited):not(:hover)]:raised" tests :visited in a negation (:not(:visited)), which every link passes',
    ],
  );
});

test("a root that isn't a folder fails", () => {
  const root = project({});
  const { code, notes } = lint(root, "missing");
  assert.equal(code, 1);
  assert.deepEqual(notes, ["surfacent lint: missing isn't a folder."]);
});

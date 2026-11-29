import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { extractAttributes, extractTokens, lintSource, listFiles, loadEngine, sourceFilter } from "../src/engine/index.ts";

// How the build reads a project's code, as Tailwind reads it for classes:
// the files (Tailwind's rules: the folders it leaves out, .gitignore, links),
// the tokens they hold (they get CSS), and the data-<aspect> attributes the
// lint checks, in each format the draft lists and each way code writes a
// value. The lint runs without an engine here: prefixes go unchecked.

const temporary: string[] = [];

after(() => {
  for (const root of temporary) fs.rmSync(root, { recursive: true, force: true });
});

/** A temporary folder with these files. A value `-> target` is a link to the target, relative to the link's folder. */
function project(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "surfacent-scan-"));
  temporary.push(root);
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (content.startsWith("-> ")) fs.symlinkSync(content.slice(3), file);
    else fs.writeFileSync(file, content);
  }
  return root;
}

/** Each attribute found, as `<aspect> <kind> <literals>`. */
const read = (content: string, file?: string) =>
  extractAttributes(content, file).map(({ aspect, kind, literals }) => `${aspect.key} ${kind} ${JSON.stringify(literals)}`);

/** What the lint says about a file, as `<line> <code>`. */
const lint = (file: string, content: string) => lintSource([], file, content).map(({ line, code }) => `${line} ${code}`);

test("files are found where Tailwind finds classes: its own folders left out, build output left to .gitignore, links followed", () => {
  // Tailwind's ignored-content-dirs.
  const skipped = [".git", ".hg", ".jj", ".next", ".parcel-cache", ".pnpm-store", ".svelte-kit", ".svn", ".turbo", ".venv", ".vercel", ".yarn", "__pycache__", "node_modules", "venv"];
  const kept = ["build", "dist", "coverage", ".cache", ".nuxt", ".output", ".netlify"];
  const root = project({
    ...Object.fromEntries([...skipped, ...kept].map((folder) => [`src/${folder}/Panel.tsx`, ""])),
    "src/.gitignore": "/out/\n",
    "src/out/app.js": "",
    "shared/Linked.tsx": "",
    "shared/back": "-> ../src",
    "src/linked": "-> ../shared",
    "src/file.tsx": "-> ../shared/Linked.tsx",
    "src/loop": "-> ..",
  });
  const src = path.join(root, "src");
  const files = listFiles(src).map((file) => path.relative(src, file).split(path.sep).join("/"));
  assert.deepEqual(files.filter((file) => file !== ".gitignore"), [
    ".cache/Panel.tsx",
    ".netlify/Panel.tsx",
    ".nuxt/Panel.tsx",
    ".output/Panel.tsx",
    "build/Panel.tsx",
    "coverage/Panel.tsx",
    "dist/Panel.tsx",
    "file.tsx",
    "linked/Linked.tsx",
  ]);
  const accepts = sourceFilter(src);
  for (const file of kept.map((folder) => `${folder}/Panel.tsx`)) assert.equal(accepts(path.join(src, file)), true, file);
  for (const file of [...skipped.map((folder) => `${folder}/Panel.tsx`), "out/app.js"]) assert.equal(accepts(path.join(src, file)), false, file);
});

test("every spelling of a condition is one, and the words written whole in it are checked", () => {
  assert.deepEqual(read('<div data-surface={`flat ${on ? "md:raised" : ""}`} />'), ['surface conditional ["flat","md:raised"]']);
  assert.deepEqual(read('<div data-surface={`rasied ${on ? "md:sunken" : ""}`} />'), ['surface conditional ["rasied","md:sunken"]']);
  assert.deepEqual(read('<div data-surface={["flat", on && "md:raised"].join(" ")} />'), ['surface conditional ["flat","md:raised"]']);
  assert.deepEqual(read(`<div data-surface="flat {on ? 'md:raised' : ''}"></div>`), ['surface conditional ["flat","md:raised"]']);
  assert.deepEqual(read('<div data-surface={clsx("flat", { "md:raised": on })} />'), ['surface conditional ["flat","md:raised"]']);
  assert.deepEqual(read('<div data-surface={cn("flat", on && "md:raised", { "lg:sunken": big, hovered })} />'), [
    'surface conditional ["flat","md:raised","lg:sunken","hovered"]',
  ]);
  assert.deepEqual(read('<div data-surface={a ? "raised" : b ? "sunken" : surface} />'), ['surface conditional ["raised","sunken"]']);
  // A condition between values passed through is one too.
  assert.deepEqual(read("<div data-surface={on ? selected : surface} />"), ["surface conditional []"]);
  // A fallback beside a value passed through is checked, but no condition picks it.
  assert.deepEqual(read('<div data-surface={surface ?? "rasied"} />'), ['surface static ["rasied"]']);
  assert.deepEqual(read('<div data-surface={surface || "rasied"} />'), ['surface static ["rasied"]']);
  // Words beside a value passed through.
  assert.deepEqual(read("<div data-surface={`rasied ${extra}`} />"), ['surface static ["rasied"]']);
  assert.deepEqual(read('<div data-surface={"flat " + extra} />'), ['surface static ["flat"]']);
  // Put together: by +, by a join that isn't on whitespace, or a condition glued to a word.
  assert.deepEqual(read('<div data-surface={"flat " + bp + ":raised"} />'), ['surface dynamic ["flat"]']);
  assert.deepEqual(read('<div data-surface={[bp, "raised"].join(":")} />'), ["surface dynamic []"]);
  assert.deepEqual(read('<div data-surface={"md:" + "raised"} />'), ["surface dynamic []"]);
  assert.deepEqual(read('<div data-surface={`md:${on ? "raised" : "sunken"}`} />'), ["surface conditional []"]);
  // A function's arguments aren't the value, a member's key neither.
  assert.deepEqual(read("<div data-surface={getSurface(on ? 1 : 2)} />"), []);
  assert.deepEqual(read('<div data-surface={surfaces[on ? "on" : "off"]} />'), []);
  assert.deepEqual(read('<div data-surface={(on ? "raised" : "flat") as Surface} />'), ['surface conditional ["raised","flat"]']);

  // The lint, on the spellings it missed.
  const spellings = [
    'export const A = ({ on }) => <div data-surface={`flat ${on ? "md:raised" : ""}`} />;',
    'export const B = ({ on }) => <div data-surface={`rasied ${on ? "md:sunken" : ""}`} />;',
    'export const C = ({ on }) => <div data-surface={["flat", on && "md:raised"].join(" ")} />;',
    'export const D = ({ s }) => <div data-surface={s ?? "rasied"} />;',
    'export const E = ({ s }) => <div data-surface={s || "rasied"} />;',
  ].join("\n");
  assert.deepEqual(lint("TemplateCond.tsx", spellings), ["1 conditional", "2 conditional", "2 unknown-value", "3 conditional", "4 unknown-value", "5 unknown-value"]);
  const svelte = ["<script>let on = false;</script>", `<div data-surface="flat {on ? 'md:raised' : ''}"></div>`, `<div data-surface="rasied {on ? 'md:raised' : ''}"></div>`].join("\n");
  assert.deepEqual(lint("Svelte.svelte", svelte), ["2 conditional", "3 conditional", "3 unknown-value"]);
});

test("markup in a JS string is read with its quotes unescaped; a selector and prose aren't attributes", () => {
  assert.deepEqual(read('el.innerHTML = "<div data-surface=\\"raised md:sunken\\"></div>";'), ['surface static ["raised md:sunken"]']);
  assert.deepEqual(read("const badge = '<span data-text=\\'caption\\'>';"), ['text static ["caption"]']);
  assert.deepEqual(read('const html = "<p data-text=\\"muted\\nmd:body\\">";'), ['text static ["muted md:body"]']);
  assert.deepEqual(read(`export const odd = () => document.querySelector('[data-surface="flat raised"]');`), []);
  assert.deepEqual(read('test("Marca de gráfico: data-color=blue, fill=currentColor", () => {});'), []);
  // Prose that names an attribute isn't markup; JSX written in a string is text.
  assert.deepEqual(read('const text = "data-surface={selected ? \\"raised\\" : undefined} becomes data-surface=\\"aria-selected:raised\\"";'), []);
  assert.deepEqual(read('const text = `Never (\\`data-surface={on ? "raised" : "flat"}\\`): write the prefix.`;'), []);
  assert.deepEqual(read('test(\'a conditional (data-surface={on ? "raised" : "flat"}): works\', () => {});'), []);
  assert.deepEqual(read('const html = "<div data-surface={on ? \\"raised\\" : \\"flat\\"}>";'), []);
  // HTML's own quotes may be left out, in a tag.
  assert.deepEqual(read("<div data-text=muted>"), ['text static ["muted"]']);
  // A tag holds the attributes before it, whatever their values hold.
  assert.deepEqual(read('<button onClick={() => go(a > b)} title="a > b" data-surface="rasied" />'), ['surface static ["rasied"]']);
  // Pug, Slim and HAML write no angle brackets.
  assert.deepEqual(read('article(data-surface="rasied") Card', "card.pug"), ['surface static ["rasied"]']);
  assert.deepEqual(lint("card.pug", 'article(data-surface="rasied") Card'), ["1 unknown-value"]);

  const render = ["export const render = (el: HTMLElement) => {", '  el.innerHTML = "<div data-surface=\\"raised md:sunken\\"></div>";', "};"].join("\n");
  assert.deepEqual(lint("render.ts", render), []);
  const selector = [
    `export const cards = () => document.querySelectorAll('[data-surface="raised-2"], [data-text="caption"]');`,
    `export const odd = () => document.querySelector('[data-surface="flat raised"]');`,
  ].join("\n");
  assert.deepEqual(lint("Selector.ts", selector), []);
  assert.deepEqual(lint("badge.ts", '"<span data-surface=\\"flat\\" data-color=\\"red-tint\\">"'), []);
});

test("a value in a JS string or template literal is read with the string's escapes, as the runtime reads it", () => {
  assert.deepEqual(read('mount(`<div data-surface="flat\\tmd:sunken">`);', "probe.ts"), ['surface static ["flat md:sunken"]']);
  assert.deepEqual(read(`el.innerHTML = '<div data-surface="flat\\n  md:sunken">';`, "probe.ts"), ['surface static ["flat md:sunken"]']);
  assert.deepEqual(read('html`<div data-surface="flat\\nmd:sunken ${extra}">`;', "probe.ts"), ['surface static ["flat md:sunken"]']);
  // A template's ${} may hold the quote; an escape is placed where its backslash is.
  assert.deepEqual(read('html`<div data-surface="flat ${on ? "md:raised" : ""}">`;', "probe.ts"), ['surface conditional ["flat","md:raised"]']);
  const [tab] = extractAttributes('mount(`<div data-surface="flat\\tmd:sunken">`);', "probe.ts");
  assert.deepEqual(tab.positions, [
    [
      { token: "flat", line: 1, column: 27 },
      { token: "md:sunken", line: 1, column: 33 },
    ],
  ]);
  assert.deepEqual(lint("probe.ts", `el.innerHTML = '<div data-surface="flat\\n  md:sunken">';`), []);
  // A JSX attribute's string and HTML keep a backslash as written.
  assert.deepEqual(read('export const A = () => <div data-surface="flat\\tmd:sunken" />;', "Card.tsx"), ['surface static ["flat\\\\tmd:sunken"]']);
  assert.deepEqual(read('<div data-surface="flat\\tmd:sunken"></div>', "card.html"), ['surface static ["flat\\\\tmd:sunken"]']);
});

test("a token the lint reads in a JS string gets its CSS: the build reads the string's escapes too, every one", () => {
  // The tokens the lint reads, and those the build writes CSS for.
  const linted = (content: string) =>
    extractAttributes(content, "probe.ts").flatMap(({ aspect, literals }) =>
      literals.flatMap((literal) => literal.split(" ").filter((token) => token.includes(":")).map((token) => `${aspect.key} ${token}`)),
    );
  const built = (content: string) => extractTokens(content).map(({ aspect, token }) => `${aspect.key} ${token}`);
  for (const escape of ["\\t", "\\n", "\\r\\n", "\\f", "\\x20", "\\x0A", "\\u0009", "\\u{9}", "\\u{000020}", "\\u{0000020}", "\\u{00000000000009}", " \\\n"]) {
    const content = `mount(\`<div data-surface="flat${escape}md:sunken">\`);\nconst badge = '<p data-text="muted${escape}md:body">';`;
    assert.deepEqual(linted(content), ["surface md:sunken", "text md:body"], JSON.stringify(escape));
    assert.deepEqual(lint("probe.ts", content), [], JSON.stringify(escape));
    for (const token of linted(content)) assert.ok(built(content).includes(token), `${JSON.stringify(escape)}: ${token} gets CSS`);
  }
  // An escape that spells a letter is read too: `\x6d` is the m of md:.
  const letter = "el.innerHTML = '<div data-surface=\"flat \\x6dd:sunken \\u0068over:up\">';";
  assert.deepEqual(linted(letter), ["surface md:sunken", "surface hover:up"]);
  assert.ok(built(letter).includes("surface md:sunken") && built(letter).includes("surface hover:up"), built(letter).join(", "));
  // So is a line continuation inside a token, whatever its line break.
  for (const lineBreak of ["\n", "\r\n", "\r", "\u2028"]) {
    const continued = `el.innerHTML = '<div data-surface="flat md:sun\\${lineBreak}ken">';`;
    assert.deepEqual(linted(continued), ["surface md:sunken"], JSON.stringify(lineBreak));
    assert.ok(built(continued).includes("surface md:sunken"), `${JSON.stringify(lineBreak)}: ${built(continued).join(", ")}`);
  }
  // Text that isn't a string is read as written as well: a backslash there is no escape.
  assert.ok(built('<div data-surface="[&[data-x=\\"1\\"]]:raised">').includes('surface [&[data-x=\\"1\\"]]:raised'));
  // In one pass, however long a run of text without a space (an image's data in a string).
  const image = `const icon = "\\n"; const image = "data:image/png;base64,${"A".repeat(1_000_000)}\\n";`;
  const started = performance.now();
  extractTokens(image);
  assert.ok(performance.now() - started < 2000, `${Math.round(performance.now() - started)} ms`);
});

test("a server template's tags pass a value through, as JSX's braces do", () => {
  const passed = {
    "card.php": '<article data-surface="<?= $surface ?>">Card</article>\n<article data-surface="<?php echo $surface; ?>">Card</article>',
    "card.html.erb": '<article data-surface="<%= surface %>">Card</article>',
    "card.ejs": '<article data-surface="<%- surface %>">Card</article>',
    "Card.cshtml": '<article data-surface="@Model.Surface">Card</article>\n<article data-surface="@(Model.Surface)">Card</article>',
    "card.twig": '<article data-surface="{{ surface }}">Card</article>',
    "card.hbs": '<article data-surface="{{surface}}">Card</article>',
    "card.heex": "<article data-surface={@surface}>Card</article>",
  };
  for (const [file, content] of Object.entries(passed)) assert.deepEqual(lint(file, content), [], file);
  assert.deepEqual(read('<article data-surface="flat <?= $extra ?>">'), ['surface static ["flat"]']);
  assert.deepEqual(read('<article data-surface="rasied @Model.Extra">'), ['surface static ["rasied"]']);
  assert.deepEqual(read(`<article data-surface="flat <?= $on ? 'md:raised' : '' ?>">`), ['surface conditional ["flat","md:raised"]']);
  assert.deepEqual(read('<article data-surface="flat {% if on %}md:raised{% endif %}">'), ['surface conditional ["flat","md:raised"]']);
  assert.deepEqual(read('<article data-surface="flat {{#if on}}md:raised{{else}}md:sunken{{/if}}">'), ['surface conditional ["flat","md:raised","md:sunken"]']);
  // Tailwind's container variants aren't Razor's.
  assert.deepEqual(read('<article data-surface="@md:raised @max-lg:sunken">'), ['surface static ["@md:raised @max-lg:sunken"]']);
});

test("a server template's if picks the value, PHP's and Blade's too, glued or spaced", () => {
  const conditionals: [string, string][] = [
    ["f.php", '<div data-surface="<?php if ($on): ?>raised<?php else: ?>flat<?php endif; ?>">'],
    ["g.php", '<div data-surface="<?php if ($on): ?> raised <?php else: ?> flat <?php endif; ?>">'],
    ["h.php", '<div data-surface="<?php if ($on) { ?>raised<?php } else { ?>flat<?php } ?>">'],
    ["i.blade.php", '<div data-surface="@if($on) raised @else flat @endif">'],
    ["j.blade.php", '<div data-surface="@if ($on)raised @else flat @endif">'],
    ["k.erb", '<div data-surface="<% if on %>raised<% else %>flat<% end %>">'],
    ["l.twig", '<div data-surface="{% if on %}raised{% else %}flat{% endif %}">'],
    ["m.hbs", '<div data-surface="{{#if on}}raised{{else}}flat{{/if}}">'],
  ];
  for (const [file, content] of conditionals) {
    assert.deepEqual(read(content, file), ['surface conditional ["raised","flat"]'], file);
    assert.deepEqual(lint(file, content), ["1 conditional"], file);
  }
  assert.deepEqual(read('<div data-surface="flat <?php if ($on): ?>md:raised<?php endif ?>">', "n.php"), ['surface conditional ["flat","md:raised"]']);
  assert.deepEqual(read('<div data-surface="flat @unless($compact) md:raised @endunless">', "o.blade.php"), ['surface conditional ["flat","md:raised"]']);
  // An echo or a call passes a value through.
  assert.deepEqual(read('<div data-surface="flat <?php the_surface(); ?>">', "p.php"), ['surface static ["flat"]']);
});

test("an attribute after a server template's tag, or on a TSX element with a type argument, is in its tag", () => {
  const php = [
    '<article id="post-<?php the_ID(); ?>" <?php post_class(); ?> data-surface="rasied">',
    `<input type="checkbox" <?= $checked ? 'checked' : '' ?> data-surface="sunken flat-2">`,
    "<div <?php if ($a > $b) echo 'hidden'; ?> data-surface=\"rasied\"></div>",
    '<div data-surface="rasied"></div>',
  ].join("\n");
  assert.deepEqual(lint("single.php", php), ["1 unknown-value", "2 suffix-misfit", "3 unknown-value", "4 unknown-value"]);
  const erb = ['<div <%= tag.attributes(id: "x") %> data-surface="rasied">', '<div <%- attrs %> <% if on %>hidden<% end %> data-surface="rasied">', '<div data-surface="rasied">'].join("\n");
  assert.deepEqual(lint("show.html.erb", erb), ["1 unknown-value", "2 unknown-value", "3 unknown-value"]);
  assert.deepEqual(lint("card.twig", '<div {{ attributes }} {% if a > b %}hidden{% endif %} data-surface="rasied"></div>'), ["1 unknown-value"]);
  assert.deepEqual(lint("card.blade.php", '<input @if($a > $b) checked @endif data-surface="rasied">'), ["1 unknown-value"]);
  const tsx = [
    'export const A = () => <Select<Option> data-surface="rasied" />;',
    'export const B = () => <Table<Map<string, Row>> rows={rows} data-surface="rasied" />;',
    'export const C = () => <List<() => void> data-surface="rasied" />;',
  ].join("\n");
  assert.deepEqual(lint("Select.tsx", tsx), ["1 unknown-value", "2 unknown-value", "3 unknown-value"]);
  // Prose still isn't a tag, past a server tag or a closed tag.
  assert.deepEqual(read('<p>Use <?= $name ?> data-surface="raised" here</p>', "a.php"), []);
  assert.deepEqual(read('<p>Write <b>data-surface="raised"</b> on a card.</p>', "a.html"), []);
});

test("an attribute after a comment, or after braces whose string holds a brace, is in its tag: neither holds the tag's quotes or braces", () => {
  const tsx = [
    'export const A = () => <div /* it\'s */ data-surface="rasied" />;',
    'export const B = () => <div title={"{"} data-surface="rasied" />;',
    'export const C = () => <div title={"}"} data-surface="rasied" />;',
    "export const D = () => <div title={`a ${b} }`} data-surface=\"rasied\" />;",
    'export const E = () => <div title={a /* } */} data-surface="rasied" />;',
    "export const F = () => <div title={'it\\'s'} data-surface=\"rasied\" />;",
    // A line comment between the attributes, as apps/demo/src/DsToolSections.tsx writes one.
    "export const G = () => (",
    "  <button",
    "    onClick={() => !disabled && onClick()}",
    "    // Pressed, it's in full ink.",
    '    data-text="aria-presed:captoin"',
    "  />",
    ");",
  ].join("\n");
  assert.deepEqual(lint("Card.tsx", tsx), ["1 unknown-value", "2 unknown-value", "3 unknown-value", "4 unknown-value", "5 unknown-value", "6 unknown-value", "11 unknown-value"]);
  // In a template, the code in its ${} too.
  assert.deepEqual(lint("card.ts", 'html`<div title=${"}"} data-surface="rasied"></div>`;'), ["1 unknown-value"]);
  // What a comment or a string says still isn't a tag.
  assert.deepEqual(read('const note = "a } b"; // it\'s data-surface="raised"\nconst text = "{ it\'s" + \' data-surface="raised"\';', "notes.ts"), []);
});

test("comments and Markdown's code show code: no attribute there is live, and their tokens still get CSS", () => {
  const tsx = [
    '// <div data-surface="rasied" />',
    '/* <div data-surface="hovr:raised" /> */',
    "export const X = () => (",
    "  <>",
    '    {/* <div data-surface="flat raised" /> */}',
    '    <div data-surface="raised" />',
    "  </>",
    ");",
  ].join("\n");
  assert.deepEqual(read(tsx), ['surface static ["raised"]']);
  assert.deepEqual(lint("Comments.tsx", tsx), []);
  const html = ['<!-- old: <div data-surface="rasied"></div> -->', '<div data-surface="raised"></div>'].join("\n");
  assert.deepEqual(read(html), ['surface static ["raised"]']);
  assert.deepEqual(lint("Comments.html", html), []);
  const docs = ["# Don't", "", "```html", '<div data-surface="rasied"></div>', '<div data-surface={on ? "raised" : "flat"}></div>', "```", "", 'Inline code: `data-surface="flat-2"`.'].join("\n");
  assert.deepEqual(read(docs, "Docs.mdx"), []);
  assert.deepEqual(lint("Docs.mdx", docs), []);
  // In Markdown, any code span; a fence that never closes runs to the end.
  const spans = ['Write `<div data-surface="rasied">` or ``data-text=`caption` ``, not this:', "", '<div data-surface="raised" />', "", "~~~", '<div data-surface="rasied" />'].join("\n");
  assert.deepEqual(read(spans, "Spans.mdx"), ['surface static ["raised"]']);
  // Tailwind reads classes in code too, so tokens there still get CSS.
  assert.deepEqual(
    extractTokens(`${tsx}\n${docs}\n<!-- <i data-color="md:red"> -->`).map(({ aspect, token }) => `${aspect.key} ${token}`),
    ["surface hovr:raised", "color md:red"],
  );
  // Not comments: a URL, a glob in a string, a slash in text.
  assert.deepEqual(read('<a href="https://example.com/a/*" data-surface="raised"></a>'), ['surface static ["raised"]']);
  assert.deepEqual(read(['const glob = "src/**/*.tsx";', '<div data-surface="raised" />', "/* A comment. */"].join("\n")), ['surface static ["raised"]']);
  assert.deepEqual(read('<p>and/or</p> <div data-surface="raised" />'), ['surface static ["raised"]']);
});

test("only JS code has JS comments: markup text never does, and an HTML comment hides what it holds", () => {
  // A glob or a double slash in the text of each format that writes markup.
  const html = ["<p>Use /* for globs</p>", '<div data-surface="rasied"></div>', "<style>/* x */</style>", '<p>a // b</p> <div data-surface="rasied"></div>'].join("\n");
  assert.deepEqual(lint("page.html", html), ["2 unknown-value", "4 unknown-value"]);
  assert.deepEqual(lint("Note.vue", '<template><p>See docs // here</p> <div data-surface="rasied" /></template>'), ["1 unknown-value"]);
  assert.deepEqual(lint("Note.svelte", ["<p>Use /* for globs</p>", '<div data-surface="rasied"></div>', "{#if on}<p>a // b</p>{/if}", "<style>/* x */</style>"].join("\n")), ["2 unknown-value"]);
  assert.deepEqual(lint("Note.astro", ["---", "const on = true; // a comment", "---", '<p>a // b</p> <div data-surface="rasied"></div>'].join("\n")), ["4 unknown-value"]);
  assert.deepEqual(lint("Note.mdx", ["Use /* for globs", "", '<div data-surface="rasied" />', "", "And */ here."].join("\n")), ["3 unknown-value"]);
  const jsx = ['export const N = () => <p>See docs // here <b data-surface="rasied" /> and /* this</p>;', 'export const M = () => <i data-surface="rasied" />; // */'].join("\n");
  assert.deepEqual(lint("Note.tsx", jsx), ["1 unknown-value", "2 unknown-value"]);
  const lit = ['import { html } from "lit";', "export const note = () => html`", "  <p>Use /* for globs</p>", '  <div data-surface="rasied"></div>', "  <style>/* x */</style>", "`;"].join("\n");
  assert.deepEqual(lint("note.ts", lit), ["4 unknown-value"]);
  // Comments still hide: JS in a script, a JSX expression or a template's braces, Astro's frontmatter, CSS, and an HTML comment anywhere.
  const hidden: Record<string, string> = {
    "page.html": ["<script>", "  // el.innerHTML = '<div data-surface=\"rasied\">';", '  /* <div data-surface="rasied"> */', "</script>", '<style>/* <div data-surface="rasied"> */</style>', '<!-- <div data-surface="rasied"> -->'].join("\n"),
    "Note.vue": ['<template><!-- <div data-surface="rasied"> --></template>', "<script setup>", '// <div data-surface="rasied">', "</script>"].join("\n"),
    "Note.svelte": ["<script>", '  // <div data-surface="rasied">', "</script>", '<p>{value /* <i data-surface="rasied"> */}</p>'].join("\n"),
    "Note.astro": ["---", '// <div data-surface="rasied">', "---", '{/* <div data-surface="rasied"> */}'].join("\n"),
    "Note.tsx": 'export const N = () => <p>{/* <b data-surface="rasied" /> */}</p>; // <i data-surface="rasied" />',
    // A type parameter, a shift or a comparison after `++` opens no JSX.
    "Generic.tsx": ["type F = <T>(x: T) => T;", "const g = <const T,>(x: T) => x;", "const n = 1 << 2 < 3 && i++ < n;", '// <i data-surface="rasied" />'].join("\n"),
    "note.ts": 'export const note = html`<!-- <div data-surface="rasied"> --><p>Hi</p>`;',
  };
  for (const [file, content] of Object.entries(hidden)) assert.deepEqual(lint(file, content), [], file);
});

test("a whole value passed through a JS template's ${}, as Lit writes it, is passed through", () => {
  const lit = [
    'import { html } from "lit";',
    'export const card = (surface: string) => html`<article data-surface="${surface}">Card</article>`;',
    'export const panel = (extra: string) => html`<div data-surface="flat ${extra}">Panel</div>`;',
    'export const raw = (surface: string) => `<section data-surface="${surface}"></section>`;',
  ].join("\n");
  assert.deepEqual(read(lit), ['surface static ["flat"]']);
  assert.deepEqual(lint("card.ts", lit), []);
  assert.deepEqual(read('html`<a data-surface="md:${step}">`'), ["surface dynamic []"]);
});

test("an attribute's name is read in any case, as HTML reads it", () => {
  const upper = ['<div data-Surface="rasied"></div>', '<DIV DATA-SURFACE="rasied"></DIV>'].join("\n");
  assert.deepEqual(read(upper), ['surface static ["rasied"]', 'surface static ["rasied"]']);
  assert.deepEqual(lint("Upper.html", upper), ["1 unknown-value", "2 unknown-value"]);
});

test("each token of a value is placed where it's written", () => {
  const multiline = ["export const M = () => (", "  <div", '    data-surface="flat', "      md:sunken", '      rasied"', "  />", ");"].join("\n");
  const [attribute] = extractAttributes(multiline);
  assert.deepEqual([attribute.line, attribute.column], [3, 5]);
  assert.deepEqual(attribute.positions, [
    [
      { token: "flat", line: 3, column: 19 },
      { token: "md:sunken", line: 4, column: 7 },
      { token: "rasied", line: 5, column: 7 },
    ],
  ]);
  // Each value a condition picks, where it's written; an escape counts as written.
  const [conditional] = extractAttributes('<a data-surface={on ? "raised" : "flat"} />\nx = "<b data-text=\\"caption\\nmd:body\\">";');
  assert.deepEqual(conditional.positions, [[{ token: "raised", line: 1, column: 24 }], [{ token: "flat", line: 1, column: 35 }]]);
  const [, escaped] = extractAttributes('<a data-surface={on ? "raised" : "flat"} />\nx = "<b data-text=\\"caption\\nmd:body\\">";');
  assert.deepEqual(escaped.positions, [
    [
      { token: "caption", line: 2, column: 21 },
      { token: "md:body", line: 2, column: 30 },
    ],
  ]);
});

test("HTML, JSX, Vue, Svelte, Astro and MDX: each format's own way of writing a value is read", () => {
  const sources: Record<string, [string, string[]]> = {
    "card.html": [
      [
        "<!doctype html>",
        "<!-- <div data-surface=\"flat raised\"> -->",
        "<article data-surface='rasied' data-text=muted>Card</article>",
        '<p data-text="caption hover:body">Note</p>',
      ].join("\n"),
      ["3 unknown-value"],
    ],
    "Card.jsx": [
      [
        "export const Card = ({ on, surface }) => (",
        '  <article data-surface={"rasied"} data-color={on ? "accent" : "red"} {...{ "data-corner": "md:3" }}>',
        "    {/* <div data-surface=\"rasied\" /> */}",
        "    <Tab data-surface={surface} />",
        "  </article>",
        ");",
      ].join("\n"),
      ["2 unknown-value", "2 conditional", "2 unknown-value"],
    ],
    "Card.tsx": [
      [
        "export const Card = ({ on, extra }: { on: boolean; extra: string }) => (",
        "  <article data-surface={`rasied ${extra}`} data-color={cn(\"neutral\", { \"aria-checked:accent\": on })} />",
        ");",
      ].join("\n"),
      ["2 unknown-value", "2 conditional"],
    ],
    "Card.vue": [
      [
        "<template>",
        "  <!-- <div data-surface=\"rasied\"> -->",
        "  <article v-bind:data-surface=\"'rasied'\" :data-color=\"on ? 'accent' : 'red'\"><slot /></article>",
        "</template>",
      ].join("\n"),
      ["3 unknown-value", "3 conditional"],
    ],
    "Card.svelte": [
      [
        "<script>",
        "  // <div data-surface=\"rasied\">",
        "  let on = false;",
        "</script>",
        "<article data-surface=\"rasied {extra}\" data-color={on ? \"accent\" : \"red\"}><slot /></article>",
        "<div data-surface=\"flat {on ? 'md:raised' : ''}\"></div>",
      ].join("\n"),
      ["5 unknown-value", "5 conditional", "6 conditional"],
    ],
    "Card.astro": [
      ["---", "// <div data-surface=\"rasied\">", "const { on, surface } = Astro.props;", "---", '<article data-surface={surface} data-color={on ? "accent" : "red"} data-text="rasied"><slot /></article>'].join("\n"),
      ["5 conditional", "5 unknown-value"],
    ],
    "card.mdx": [
      [
        "# Card",
        "",
        "```html",
        '<article data-surface="rasied">Card</article>',
        "```",
        "",
        "{/* <article data-surface=\"rasied\" /> */}",
        '<article data-surface="rasied">Card</article>',
        "",
        'export const X = ({ on }) => <div data-color={on ? "accent" : "red"} />',
      ].join("\n"),
      ["8 unknown-value", "10 conditional"],
    ],
  };
  for (const [file, [content, expected]] of Object.entries(sources)) assert.deepEqual(lint(file, content), expected, file);
});

test("a JS plugin's variants (addVariant), ES module or CommonJS, are prefixes the lint knows", async () => {
  const root = project({
    "node_modules": `-> ${fileURLToPath(new URL("../../../node_modules", import.meta.url))}`,
    "package.json": '{ "type": "module" }\n',
    "index.css": '@import "tailwindcss";\n@plugin "./hocus.js";\n@plugin "./pressed.cjs";\n',
    "hocus.js": 'export default function ({ addVariant }) {\n  addVariant("hocus", ["&:hover", "&:focus"]);\n}\n',
    "pressed.cjs": 'module.exports = function ({ addVariant }) {\n  addVariant("pressed", "&[aria-pressed=true]");\n};\n',
  });
  const engine = await loadEngine(path.join(root, "index.css"));
  assert.deepEqual([engine.complete, engine.error], [true, null]);
  assert.deepEqual(
    lintSource([engine], "Tab.tsx", '<button data-surface="flat hocus:up pressed:raised hovr:up" />').map(({ code, message }) => `${code} ${message}`),
    [`unknown-prefix data-surface: "hovr" in "hovr:up" isn't a Tailwind variant or one of this project's. Did you mean "hover"?`],
  );
});

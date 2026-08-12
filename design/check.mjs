#!/usr/bin/env node
// Mechanical checks on the design library. Run: npm run design:check
//
// These exist because every one of them has already caught a real bug:
//   · a renamed class left previews rendering unstyled (.pill, .swatch, .amount)
//   · the type foundation documented sizes the tokens no longer had
//   · a hex typed into a component silently broke the token contract
//   · a <button> nested inside a <button>
// Eyeballing a preview does not catch any of these. Exits non-zero on failure.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const lib = join(root, "design", "library");
const fails = [];
const fail = (m) => fails.push(m);

const walk = (dir) =>
  readdirSync(dir).flatMap((e) => {
    const p = join(dir, e);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") ? [p] : [];
  });

const files = walk(lib).sort();
const css = readFileSync(join(lib, "styles.css"), "utf8");
const defined = new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
const rel = (f) => relative(root, f);

for (const f of files) {
  const src = readFileSync(f, "utf8");
  const name = rel(f);

  // 1. @dsCard marker on the first line (thumbnail.html is the project card).
  if (!f.endsWith("thumbnail.html") && !src.split("\n")[0].includes("@dsCard"))
    fail(`${name}: no @dsCard marker on line 1 — the card index is built from it`);

  // 2. Every class must resolve, in styles.css or the file's own demo <style>.
  const local = new Set(
    [...src.matchAll(/<style>([\s\S]*?)<\/style>/g)]
      .flatMap((m) => [...m[1].matchAll(/\.([a-zA-Z][\w-]*)/g)].map((x) => x[1]))
  );
  for (const m of src.matchAll(/class="([^"]+)"/g))
    for (const c of m[1].split(/\s+/).filter(Boolean))
      if (!defined.has(c) && !local.has(c))
        fail(`${name}: .${c} is used but defined nowhere — it will render unstyled`);

  // 3. No hex as a declaration VALUE. Printed hex in page copy is documentation
  //    and is fine; a hex after a colon is a token-contract violation.
  for (const m of src.matchAll(/([a-z-]+)\s*:\s*(#[0-9a-fA-F]{3,8})/g))
    fail(`${name}: literal ${m[2]} in "${m[1]}:" — components read tokens only`);

  // 4. A button inside a button is invalid HTML and swallows the inner tap.
  let depth = 0;
  for (const m of src.matchAll(/<(\/?)button\b/g)) {
    if (m[1]) depth = Math.max(0, depth - 1);
    else if (++depth > 1) fail(`${name}: <button> nested inside <button>`);
  }
}

for (const m of readFileSync(join(root, "design", "components.css"), "utf8")
  .matchAll(/([a-z-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\()/g))
  fail(`design/components.css: literal colour in "${m[1]}:" — edit tokens.json instead`);

// 5. The type foundation prints "step size/line · weight". Those numbers are
//    hand-typed and drifted from tokens.json once already, which makes the
//    reference sheet actively misleading. Compare them.
const tokens = JSON.parse(readFileSync(join(root, "design", "tokens.json"), "utf8"));
const typeHtml = readFileSync(join(lib, "foundations", "type.html"), "utf8");
const camel = (s) => s.replace(/\.(\w)/g, (_, c) => c.toUpperCase());
let checked = 0;
for (const m of typeHtml.matchAll(/<span class="meta">([\w.]+) (\d+)\/(\d+)(?: · (\d+))?/g)) {
  const [, label, size, line, weight] = m;
  const t = tokens.type.scale[camel(label)];
  if (!t) { fail(`design/library/foundations/type.html: prints "${label}", no such token`); continue; }
  checked++;
  if (+size !== t.size || +line !== t.line)
    fail(`type.html: ${label} printed ${size}/${line}, tokens say ${t.size}/${t.line}`);
  if (weight && +weight !== t.weight)
    fail(`type.html: ${label} printed weight ${weight}, tokens say ${t.weight}`);
}
if (checked < 8) fail(`type.html: only ${checked} type steps matched the meta pattern — the check has gone blind`);

if (fails.length) {
  console.error(`design:check FAIL — ${fails.length} problem(s)\n`);
  for (const f of fails) console.error("  " + f);
  process.exit(1);
}
console.log(`design:check OK — ${files.length} previews, ${defined.size} classes, ${checked} type steps verified against tokens.json`);

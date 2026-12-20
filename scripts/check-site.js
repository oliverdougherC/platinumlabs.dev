#!/usr/bin/env node
// Check local asset references on the static homepage and project pages.
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const errors = [];
const warnings = [];
const err = msg => errors.push(msg);
const warn = msg => warnings.push(msg);

const pages = ['index.html', '404.html'];
for (const project of fs.readdirSync(path.join(ROOT, 'projects'), { withFileTypes: true })) {
  if (project.isDirectory()) pages.push(`projects/${project.name}/index.html`);
}
const linked = new Set();
for (const page of pages) {
  const file = path.join(ROOT, page);
  if (!fs.existsSync(file)) {
    err(`${page} is missing.`);
    continue;
  }
  const html = fs.readFileSync(file, 'utf8');
  for (const m of html.matchAll(/(?:src|href)="((?:\.\/|\/(?!\/))[^"]+)"/g)) {
    const ref = m[1].split(/[?#]/)[0];
    const asset = ref.startsWith('/') ? path.join(ROOT, ref) : path.join(path.dirname(file), ref);
    if (!fs.existsSync(asset)) err(`${page} references ${m[1]} which does not exist.`);
    linked.add(asset);
  }
  if (!/rel="icon"/.test(html)) warn(`${page} has no favicon link.`);
}

// A missing CSS mask makes an otherwise valid image disappear.
const cssDir = path.join(ROOT, 'css');
for (const file of fs.readdirSync(cssDir)) {
  const stylesheet = path.join(cssDir, file);
  if (!linked.has(stylesheet)) {
    warn(`./css/${file} is not linked from any page.`);
    continue;
  }
  const css = fs.readFileSync(stylesheet, 'utf8');
  for (const [, ref] of css.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/g)) {
    if (/^(?:[a-z]+:|#|\/\/)/i.test(ref)) continue;
    const local = ref.split(/[?#]/)[0];
    const asset = path.join(local.startsWith('/') ? ROOT : cssDir, local);
    if (!fs.existsSync(asset)) err(`css/${file} references missing asset ${ref}.`);
  }
}

/* --- report --- */
for (const w of warnings) console.log(`WARN  ${w}`);
for (const e of errors) console.error(`ERROR ${e}`);
if (errors.length) {
  console.error(`\nSite check failed: ${errors.length} error(s), ${warnings.length} warning(s).`);
  process.exit(1);
}
console.log(`Site check passed for ${pages.length} pages. All linked assets resolve.`);

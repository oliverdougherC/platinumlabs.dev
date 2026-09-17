#!/usr/bin/env node
/**
 * Site doctor: fails (exit 1) when the blog content and the committed
 * manifest, or the page's asset references, have drifted apart.
 *
 *   npm run check
 *
 * The manifest is committed on purpose (GitHub Pages serves this repo as a
 * static site, with no build step), so it can silently go stale: a post that
 * exists on disk but not in blogs/manifest.json simply never appears on the
 * site, with no error anywhere. This script is the guard against that.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BLOGS_DIR = path.join(ROOT, 'blogs');
const MANIFEST_PATH = path.join(BLOGS_DIR, 'manifest.json');

const errors = [];
const warnings = [];
const err = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

/* CRLF-tolerant, same shape as the parser in js/blog.js. */
function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const sep = line.indexOf(':');
    if (sep === -1) continue;
    const key = line.slice(0, sep).trim();
    const value = line.slice(sep + 1).trim();
    if (key && value) meta[key] = value;
  }
  return meta;
}

function slugify(filename) {
  return filename
    .replace(/\.md$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/* --- 1. manifest <-> files consistency --- */
const onDisk = fs.existsSync(BLOGS_DIR)
  ? fs.readdirSync(BLOGS_DIR).filter((f) => f.endsWith('.md') && fs.statSync(path.join(BLOGS_DIR, f)).isFile())
  : [];

if (!fs.existsSync(MANIFEST_PATH)) {
  err('blogs/manifest.json is missing. Run: npm run build:blog');
}

let manifest = [];
if (fs.existsSync(MANIFEST_PATH)) {
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (e) {
    err(`blogs/manifest.json is not valid JSON: ${e.message}`);
  }
}

/* Drafts live in the repo but are deliberately unpublished: the build script
   leaves them out of the manifest, so they are neither listed nor reachable. */
const drafts = new Set();
for (const name of onDisk) {
  const meta = parseFrontmatter(fs.readFileSync(path.join(BLOGS_DIR, name), 'utf8'));
  const value = String((meta && (meta.draft || meta.hidden)) || '').toLowerCase();
  if (value === 'true' || value === 'yes' || value === '1') drafts.add(name);
}

const listed = manifest.map((e) => e.filename);
for (const f of onDisk.filter((f) => !listed.includes(f) && !drafts.has(f))) {
  err(`${f} exists on disk but is NOT in blogs/manifest.json — it will not appear on the site. Run: npm run build:blog (or set "draft: true" in its frontmatter to keep it unpublished)`);
}
for (const f of listed.filter((f) => drafts.has(f))) {
  err(`${f} is marked "draft: true" but is still listed in blogs/manifest.json — it is live on the site. Run: npm run build:blog`);
}
for (const f of listed.filter((f) => !onDisk.includes(f))) {
  err(`blogs/manifest.json lists ${f} but the file is missing — the blog engine will fail to fetch it. Run: npm run build:blog`);
}

/* --- 2. per-post checks --- */
const slugs = [];
for (const name of onDisk) {
  const content = fs.readFileSync(path.join(BLOGS_DIR, name), 'utf8');
  const entry = manifest.find((e) => e.filename === name);
  const isDraft = drafts.has(name);

  if (/\s/.test(name)) {
    err(`${name}: filename contains spaces. GitHub Pages 404s these — rename to a slug (e.g. ${slugify(name)}.md).`);
  }
  if (!/^[a-z0-9-]+\.md$/.test(name)) {
    err(`${name}: filename must be lowercase slug form (a-z, 0-9, dashes).`);
  }

  const meta = parseFrontmatter(content);
  if (!meta) {
    err(`${name}: no frontmatter block. Add:\n    ---\n    date: June 2 2026\n    title: My Post\n    ---`);
  } else {
    /* A draft is allowed to be unfinished; a published post is not. */
    if (!meta.title) (isDraft ? warn : err)(`${name}: frontmatter is missing "title" (the sidebar falls back to the raw filename).`);
    if (!meta.date) (isDraft ? warn : err)(`${name}: frontmatter is missing "date" (post ordering falls back to file birthtime).`);
    if (meta.date && entry && entry.date && entry.date !== meta.date) {
      err(`${name}: manifest date "${entry.date}" != frontmatter date "${meta.date}". Run: npm run build:blog`);
    }
  }

  if (entry) {
    const expected = slugify(name);
    if (entry.slug !== expected) err(`${name}: manifest slug "${entry.slug}" != expected "${expected}".`);
    if (!entry.createdAt) err(`${name}: manifest entry has no createdAt.`);
  }
  /* Only published posts can collide on #post=<slug>. */
  if (entry) slugs.push(entry.slug);
  /* marked renders these literally, so they show up as raw characters. */
  if (/^[^`\n]*==[^=\n]+==/m.test(content)) {
    warn(`${name}: contains Obsidian ==highlight== syntax, which renders literally. Use <mark>…</mark>.`);
  }
  if (/\bTODO\b|\bFIXME\b/.test(content)) warn(`${name}: contains a TODO/FIXME marker.`);
  if (/http:\/\/(?!localhost)/.test(content)) warn(`${name}: contains an insecure http:// link.`);
  if (!content.endsWith('\n')) warn(`${name}: does not end with a newline.`);
}

const dupes = slugs.filter((s, i) => slugs.indexOf(s) !== i);
if (dupes.length) err(`duplicate slugs: ${[...new Set(dupes)].join(', ')} — two posts would collide on #post=<slug>.`);

/* --- 3. page asset references must resolve --- */
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
for (const m of index.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)) {
  const rel = m[1].replace(/^\.\//, '').split(/[?#]/)[0];
  if (!fs.existsSync(path.join(ROOT, rel))) err(`index.html references ${m[1]} which does not exist.`);
}
if (!/rel="icon"/.test(index)) warn('index.html has no favicon link.');

/* --- 4. stylesheets referenced but no longer used, and vice versa --- */
const cssDir = path.join(ROOT, 'css');
const cssOnDisk = fs.readdirSync(cssDir).map((f) => `./css/${f}`);
for (const f of cssOnDisk.filter((f) => !index.includes(f))) warn(`${f} exists but is not linked from index.html.`);

/* --- report --- */
for (const w of warnings) console.log(`WARN  ${w}`);
for (const e of errors) console.error(`ERROR ${e}`);
if (errors.length) {
  console.error(`\nSite check failed: ${errors.length} error(s), ${warnings.length} warning(s).`);
  process.exit(1);
}
const draftNote = drafts.size ? `, ${drafts.size} draft(s) withheld: ${[...drafts].join(', ')}` : '';
console.log(
  `Site check passed: ${listed.length} published post(s) in sync with manifest.json, all page assets resolve${draftNote}` +
  `${warnings.length ? ` (${warnings.length} warning(s))` : ''}.`
);

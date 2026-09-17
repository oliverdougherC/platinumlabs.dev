#!/usr/bin/env node
/**
 * Scans blogs/ directory for .md files and writes blogs/manifest.json.
 * Each entry contains the filename, slug, and optional frontmatter date.
 */

const fs = require('fs');
const path = require('path');

const BLOGS_DIR = path.join(__dirname, '..', 'blogs');
const MANIFEST_PATH = path.join(BLOGS_DIR, 'manifest.json');

function slugify(filename) {
  return filename
    .replace('.md', '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function parseFrontmatter(content) {
  /* CRLF-tolerant: with core.autocrlf=true a Windows checkout has \r\n on disk,
     and a \n-only regex silently yields no date for every post. */
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};

  const result = {};
  for (const line of match[1].split(/\r?\n/)) {
    const sep = line.indexOf(':');
    if (sep === -1) continue;
    const key = line.slice(0, sep).trim();
    const value = line.slice(sep + 1).trim();
    if (key && value) {
      result[key] = value;
    }
  }
  return result;
}

function loadExistingManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) return {};
  try {
    const raw = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    const map = {};
    for (const entry of raw) {
      if (entry.filename && entry.createdAt) {
        map[entry.filename] = entry.createdAt;
      }
    }
    return map;
  } catch (_) {
    return {};
  }
}

function isDraft(frontmatter) {
  const value = String(frontmatter.draft || frontmatter.hidden || '').toLowerCase();
  return value === 'true' || value === 'yes' || value === '1';
}

function main() {
  if (!fs.existsSync(BLOGS_DIR)) {
    console.error('blogs/ directory not found');
    process.exit(1);
  }

  const existingCreatedAt = loadExistingManifest();
  const entries = [];
  const drafts = [];

  for (const name of fs.readdirSync(BLOGS_DIR)) {
    if (!name.endsWith('.md')) continue;

    const filePath = path.join(BLOGS_DIR, name);
    if (!fs.statSync(filePath).isFile()) continue;

    const content = fs.readFileSync(filePath, 'utf8');
    const frontmatter = parseFrontmatter(content);

    /* draft: true keeps the file in the repo but out of the manifest, so the
       post is not listed and not reachable by #post=<slug>. */
    if (isDraft(frontmatter)) {
      drafts.push(name);
      continue;
    }

    /* Preserve existing createdAt; only use filesystem birthtime for new files */
    let createdAt;
    if (existingCreatedAt[name]) {
      createdAt = existingCreatedAt[name];
    } else {
      const stats = fs.statSync(filePath);
      const createdAtMs = stats.birthtimeMs || stats.ctimeMs || stats.mtimeMs;
      createdAt = new Date(createdAtMs).toISOString();
    }

    entries.push({
      filename: name,
      slug: slugify(name),
      date: frontmatter.date || null,
      createdAt: createdAt
    });
  }

  entries.sort((a, b) => {
    const tsA = a.date ? new Date(a.date).getTime() : 0;
    const tsB = b.date ? new Date(b.date).getTime() : 0;
    if (tsA !== tsB) {
      if (tsA && tsB) return tsB - tsA;
      if (tsA) return -1;
      if (tsB) return 1;
    }

    const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (createdA !== createdB) return createdB - createdA;

    return a.filename.localeCompare(b.filename);
  });

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(entries, null, 2) + '\n');
  const skipped = drafts.length ? ` (${drafts.length} draft, not listed: ${drafts.join(', ')})` : '';
  console.log(`Wrote ${entries.length} entries to manifest.json${skipped}`);
}

main();

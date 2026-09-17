# platinumlabs.dev — blog

A static blog. No build step, no bundler, no framework: GitHub Pages serves the
files exactly as committed, and `js/blog.js` fetches and renders the markdown
in the browser.

## Layout

```
index.html          the single page (shell only — content comes from JS)
blogs/              one .md file per post + manifest.json
css/                design-system.css (tokens + base) -> schematic.css -> blog.css
js/blog.js          manifest loader, frontmatter parser, router (#post=<slug>)
js/blog-code-highlight.js   Prism wiring + copy buttons
js/blog-math.js     KaTeX wiring
scripts/            build-blog-manifest.js, check-site.js  (dev-time only)
```

## Adding a post

1. Write the post, then drop it in `blogs/` with a **lowercase slug filename**
   — no spaces or capitals. GitHub Pages 404s URLs containing spaces.
2. Give it frontmatter. Both keys are required: the sidebar title falls back to
   the raw filename, and post ordering falls back to file birthtime.

   ```markdown
   ---
   date: September 16 2026
   title: Humanity
   ---

   First paragraph...
   ```

   Dates are written as `Month D YYYY` (`June 2 2026`), no comma.
3. Regenerate the manifest:

   ```sh
   npm run build:blog
   ```

4. Check your work, then commit **both** the post and `blogs/manifest.json`:

   ```sh
   npm run check
   ```

`blogs/manifest.json` is committed on purpose. A post that is on disk but not
in the manifest does not error — it just never appears on the site. If you skip
step 3, CI fails and tells you.

Posts are plain markdown: `==text==` (Obsidian highlight) is not supported and
renders literally — use `<mark>text</mark>`.

## Working locally

```sh
npm run serve     # http://localhost:4173
```

## Line endings

`.gitattributes` forces LF. Keep `blogs/*.md` LF: the frontmatter parser reads
those files both at build time and in the browser. (A `\r` before the newline
used to make every post's frontmatter fail to parse, silently dropping dates
and titles.)

## Front-end dependencies

Loaded from jsDelivr in `index.html`, pinned by version. KaTeX carries SRI
`integrity` hashes; if you bump KaTeX you must regenerate them:

```sh
openssl dgst -sha384 -binary katex.min.js | openssl base64 -A
```

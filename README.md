# platinumlabs.dev

Run `npm run serve` from this directory and open the root URL. Use `/#ending`
to preview the last stanza and the Platinum Labs reveal. Tap or press Space
to pause and use the arrow keys to move between scenes.

The homepage player reads each `data-verse` block in `index.html` in order.
Each direct child holds one line. The same markup serves as the illustrated
reading page if playback is unavailable. Reduced motion starts the player paused.
Scene timing and composition live in `js/illumination/score.js`, pixel effects
in `light.js`, and the 160° logo arc in `rays.js`.

## Artwork

The two landscapes use Thomas Cole’s [The Consummation of Empire](https://commons.wikimedia.org/wiki/File:Cole_Thomas_The_Consummation_The_Course_of_the_Empire_1836.jpg)
and [Desolation](https://commons.wikimedia.org/wiki/File:Cole_Thomas_The_Course_of_Empire_Desolation_1836.jpg).
The custom 404 page uses [Gustave Doré’s engraving for Inferno, Canto III](https://commons.wikimedia.org/wiki/File:Gustave_Dor%C3%A9_-_Dante_Alighieri_-_Inferno_-_Plate_8_%28Canto_III_-_Abandon_all_hope_ye_who_enter_here%29.jpg).
The homepage uses the finished SVGs. Only the 404 page dithers a JPEG in
the browser. The two Cole SVGs keep the original 13 px and 22 px dot grids.
After changing a grid or the edge decay, run `node scripts/build-hero-mask.js desolation`
with the appropriate artwork name (`hero`, `david`, `empire`, `icarus`, `desolation` or `gate`).
The generated masks in `assets/art/` ship with the site.

## Scroll-based type effects

Load `css/decay.css` and `js/voice.js` on a scrolling page. Add `data-decay="1"`
through `data-decay="5"` to a paragraph on black. Leave the attribute off
for pristine text. A span with class `echo` marks a word or fragment to
revisit. Stage 1 targets that fragment first. Stage 2 introduces permanent
wear. Stages 3–5 add displaced rows and work best on short, plain lines.
Stage 5 also varies the brightness between faults and periodically splits
the entire line before dimming almost to black and recovering.

Tune the `stages` table in `js/voice.js` to change pixel loss or quiet
intervals in milliseconds. Reduced motion keeps the static wear. To
review timing, leave the ending visible for at least 20 seconds, then
scroll away and back. The two lines should fail independently.

## Scroll-based artwork deterioration

The artwork and type modules share the timing and visibility controls in
`js/decay.js`. Each `data-art-decay` wrapper selects a painting in
`js/art-decay.js`. Keep the image's HTML dimensions equal to the SVG viewBox.
The dot size and fault locations refer to the original image before CSS
mirroring. The edge mask on the wrapper clips both the image and its effects.

While a painting is visible, patches of missing dots spread toward a
per-painting limit. The loss persists until reload. Displaced rows keep
recurring after the limit. Reduced motion shows the original masked art.

## Adding a project

1. Copy `projects/usb-c-psu/` to a new slug. Update the page title, heading,
   poster, alt text, opening artwork, button label and module reference.
2. Point the new module at the project's GLB. Its `pose` function controls the
   camera over scroll progress from 0 to 1 and returns the opening artwork's
   scale. Keep the camera perpendicular to the mark through the first 18% of
   the opening shot so the artwork and model stay aligned as they crossfade.
3. Add a direct link to the dropdown in `js/nav.js`. There is no projects index.
4. Check desktop and mobile framing, then enable reduced motion to verify
   the still image and title. Run `npm run check` for asset checks.

Shared styles and scroll behavior live in `css/project.css` and `js/project.js`.
`js/viewer.js` loads the local Three.js bundle and Draco decoder. The built
files in `assets/vendor/` ship with the site. After changing those dependencies
or the bundled exports, run `npm ci` and `npm run build:viewer`.

## USB-C PSU v1.15.1 · Onyx 02C

The page loads [onyx-02c.glb](assets/models/onyx-02c.glb). It combines the
v1.15.1 board, contact shadows and 128 × 64 startup artwork from the earlier
web model with the 02C revision. Only the renders in
`assets/models/Platinum-Labs-PSU-v1.15.1-Onyx-Web-Rev/Views/` ship from
that local engineering archive. Keep the CAD and print sources backed up
separately from this site.
The enclosure, optics, standoffs and cooler come from `Inspection/solids`.
`Viewer/finish.cjs` defines the black board finish and the sage engraving.
The project notes use `Views/installed-960.webp` and `Views/exploded-960.webp`
directly from the revision.

`projects/usb-c-psu/psu.js` plays the Disassemble clip backwards relative
to the board. The cover track includes the 3.2 mm sideways shift that
clears the output connector. The dial and light guide seat last.
After changing the model or camera, capture the final square canvas at
1920 × 1920 with transparency as `assets/models/onyx-02c.webp` for reduced
motion and WebGL fallback.

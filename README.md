# platinumlabs.dev

Run `npm run serve` from this directory and open the root URL. The home page
and individual project pages are static files. Text beside David goes in the `portrait-copy` element in
`index.html`. The two columns stack on small screens.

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

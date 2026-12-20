const { buildSync } = require('esbuild');
const { copyFileSync } = require('node:fs');

// GitHub Pages serves the checked-in bundle. Rebuild only when changing dependencies.
buildSync({
  stdin: {
    contents: `
      export {
        BackSide, BoxGeometry, DirectionalLight, Mesh, PerspectiveCamera,
        PMREMGenerator, Scene, ShaderMaterial, WebGLRenderer
      } from 'three';
      export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
      export { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'esm',
  minify: true,
  outfile: 'assets/vendor/viewer.js',
});
copyFileSync('node_modules/three/LICENSE', 'assets/vendor/three-LICENSE.txt');
for (const file of ['draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
  copyFileSync('node_modules/three/examples/jsm/libs/draco/gltf/' + file, 'assets/vendor/draco/' + file);
}

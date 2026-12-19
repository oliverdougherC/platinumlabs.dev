import {
  BackSide, BoxGeometry, DirectionalLight, DRACOLoader, GLTFLoader, Mesh,
  PerspectiveCamera, PMREMGenerator, Scene, ShaderMaterial, WebGLRenderer
} from '../assets/vendor/viewer.js';

// Bake a soft overhead light and tall strip reflections once. The metals and
// glass then sample the same environment throughout the camera move.
function studioLighting(renderer) {
  const room = new Scene();
  const box = new BoxGeometry(10, 10, 10);
  const material = new ShaderMaterial({
    side: BackSide,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 ray;
      float strip(vec3 d, vec2 axis, float width) {
        float crossSection = dot(d.xz, vec2(axis.y, -axis.x));
        return (1. - smoothstep(width * .6, width, abs(crossSection)))
             * smoothstep(.4, .94, dot(d.xz, axis));
      }
      void main() {
        vec3 d = normalize(ray);
        vec3 sky = vec3(.94, .97, 1.) * (.035 + .34 * max(d.y, 0.));
        sky += vec3(1., .99, .965) * 2.6 * smoothstep(.79, .99, dot(d, normalize(vec3(-.65, 1., .16))));
        sky += vec3(.78, .89, 1.) * 4.5 * strip(d, vec2(.6, -.8), .19);
        sky += vec3(1., .97, .92) * 3.4 * strip(d, vec2(.8, .6), .12);
        sky += vec3(.87, .93, 1.) * 2.3 * strip(d, vec2(-.8, -.6), .25);
        sky += vec3(.8, .9, 1.) * .85 * smoothstep(.77, 1., dot(d, normalize(vec3(-.68, -.34, .81))));
        gl_FragColor = vec4(sky, 1.);
      }
    `,
  });
  room.add(new Mesh(box, material));
  const generator = new PMREMGenerator(renderer);
  const environment = generator.fromScene(room).texture;
  generator.dispose();
  box.dispose();
  material.dispose();
  return environment;
}

export async function createViewer(canvas, { model, pose, assemble }) {
  if (!window.WebAssembly) throw new Error('WebAssembly unavailable');
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  const decoder = new DRACOLoader()
    .setDecoderPath('/assets/vendor/draco/')
    .setWorkerLimit(2);
  const loader = new GLTFLoader().setDRACOLoader(decoder);
  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, .005, 2);
  scene.environment = studioLighting(renderer);
  scene.environmentIntensity = .72;

  const light = new DirectionalLight(0xfff9f0, 1.65);
  light.position.set(.12, .26, .20);
  light.castShadow = true;
  Object.assign(light.shadow.camera, { left: -.11, right: .11, top: .11, bottom: -.11, near: .1, far: .6 });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.normalBias = .00021;
  light.shadow.bias = -.00028;
  light.shadow.radius = 2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const rim = new DirectionalLight(0xcce3ff, .9);
  rim.position.set(-1, .25, -1);
  scene.add(light, rim);
  let animate;
  try {
    const gltf = await loader.loadAsync(model);
    gltf.scene.traverse(node => {
      if (!node.isMesh) return;
      node.receiveShadow = true;
      node.castShadow = node.material.name !== 'Legend';
      if (node.material.map) node.material.map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    });
    scene.add(gltf.scene);
    animate = assemble?.(gltf.scene, gltf.animations);
  } finally {
    decoder.dispose();
  }

  let width, height;
  return (t, markWidth) => {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      renderer.setPixelRatio(Math.min(Math.max(1.5, devicePixelRatio), 2, Math.sqrt(4000000 / (width * height))));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
    }
    const scale = pose(camera, t, markWidth / height);
    if (animate?.(t, camera)) renderer.shadowMap.needsUpdate = true;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    return scale;
  };
}

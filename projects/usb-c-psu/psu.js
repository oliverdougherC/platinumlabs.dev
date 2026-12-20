import { reveal, mix, smooth } from '/js/project.js';

reveal({
  model: '/assets/models/onyx-02c.glb',
  assemble,
  pose(camera, time, markFraction) {
    const t = Math.min(1, time / .60);
    const zoom = smooth(0, .97, t);
    const turn = smooth(.49, .98, time);
    const side = smooth(.45, .72, time) - smooth(.72, .99, time);
    // Follow the v1.15.1 mainboard mark, then turn toward the engraved side.
    const initialHeight = .01161 / markFraction;
    const assembledHeight = Math.max(.25, .24 / camera.aspect);
    const finalHeight = mix(Math.max(.203, .212 / camera.aspect),
      assembledHeight, turn)
      + Math.max(.056, .045 / camera.aspect) * side;
    const height = initialHeight * (finalHeight / initialHeight) ** zoom;
    const distance = height / (2 * Math.tan(camera.fov * Math.PI / 360));
    const pan = smooth(.18, .89, t);
    const orbit = smooth(.36, .97, t);
    const tilt = smooth(.18, .95, t);
    camera.position.set(
      mix(-.053297, .009, pan) - .012 * side,
      mix(-.000015, .009, pan) + .006 * turn + .026 * side,
      mix(-.04585, 0, smooth(.18, .81, t))
    );
    camera.rotation.set(-Math.PI / 2 + .86 * tilt + .23 * turn + .15 * side,
      -.18 * Math.sin(pan * Math.PI) + .97 * orbit - .41 * side - .26 * turn, 0, 'YXZ');
    camera.translateZ(distance);
    // Match the square poster's vertical offset on narrow screens.
    const offset = mix(height, .25, turn);
    camera.translateY(-offset * (.096 * orbit - .09 * side));
    camera.near = distance * .15;
    camera.far = distance + .65;
    return initialHeight / height;
  }
});

// The studio environment has no geometry, so even fully enclosed parts would
// reflect it. Approximate visibility of the studio in linear light, including
// metal reflections and the emissive ink used for the PCB close-up.
function caseLighting(electronics, screen, collector) {
  const closed = { value: 0 };

  function shade(shader) {
    shader.uniforms.caseClosed = closed;
    shader.vertexShader = 'varying vec3 caseMM;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      `#ifdef CASE_WALL_Y
         caseMM = position * 1000. + vec3(0., CASE_WALL_Y, 0.);
       #else
         caseMM = (modelMatrix * vec4(transformed, 1.)).xyz * 1000.;
       #endif
       #include <project_vertex>`
    );
    shader.fragmentShader = `
      varying vec3 caseMM;
      uniform float caseClosed;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      #ifdef CASE_WALL_Y
        // The 181.2 x 116 mm hood is offset 6.9 mm from the board origin.
        vec2 corner = abs(caseMM.xz - vec2(6.9, 0.)) - vec2(83.1, 50.5);
        float depthMM = 7.5 - length(max(corner, 0.));
        float belowFace = 70.208 - dot(caseMM.xy, vec2(.5, .8660254));
        float roof = mix(37.5, 54.18, smoothstep(-27.5, 10., caseMM.x));
        float wall = smoothstep(-15.4, -13.2, caseMM.y)
                   * (1. - smoothstep(roof - 2., roof, caseMM.y))
                   * smoothstep(1., 3.2, belowFace);
        float sky = 1. / (1. + 10. * depthMM * depthMM);
        outgoingLight *= mix(1., sky, wall * caseClosed);
      #else
        // Only the recessed output jack and its contacts reach the opening.
        float inside = smoothstep(.25, 4.8, 97.5 - caseMM.x);
        outgoingLight *= 1. - inside * caseClosed;
      #endif
      #include <opaque_fragment>
    `);
  }

  electronics.traverse(node => {
    if (node.isMesh && node !== screen) node.material.onBeforeCompile = shade;
  });
  collector.material.onBeforeCompile = shade;
  return {
    wall(node) {
      // Use the rest pose so the shadow stays aligned with each moving half.
      const origin = node.getWorldPosition(node.position.clone());
      node.material.defines.CASE_WALL_Y = (origin.y * 1000).toFixed(3);
      node.material.onBeforeCompile = shade;
    },
    update(gap) {
      closed.value = 1 - smooth(0, .075, gap);
    }
  };
}

function assemble(root, clips) {
  const get = name => root.getObjectByName(name);
  const base = get('Base');
  const cover = get('Cover');
  const electronics = get('Electronics');
  const screen = get('Pixels');
  const guide = get('Guide');
  const status = get('StatusPipe');
  const lens = get('Lens');
  const clip = clips.find(c => c.name === 'Disassemble');
  const moves = clip.tracks.map(track => ({
    position: get(track.name.split('.')[0]).position,
    curve: track.createInterpolant(),
  }));

  // Use a thin window to keep the OLED crisp without a second refraction pass.
  lens.material.transmission = 0;
  lens.material.transparent = true;
  lens.material.opacity = .12;
  lens.material.color.multiplyScalar(.25);
  lens.material.depthWrite = false;
  lens.renderOrder = 2;
  lens.castShadow = false;
  guide.material.transmission = 0;
  status.material = guide.material.clone();
  guide.material.emissive.setRGB(.05, .9, .42);
  screen.material.color.setScalar(0);
  screen.material.map.anisotropy = 1;
  screen.material.emissive.setRGB(1.25, 1.36, 1.5);
  screen.material.depthWrite = false;
  screen.castShadow = screen.receiveShadow = false;
  screen.renderOrder = 1;
  get('Panel_OLED_OLED').material.envMapIntensity = .25;

  const lighting = caseLighting(electronics, screen, get('Collector'));

  // Let the black finish catch a soft highlight without washing out the vents.
  for (const group of [cover, base]) {
    group.traverse(node => {
      if (!node.isMesh) return;
      const mat = node.material;
      if (mat.name === 'Onyx' || mat.name === 'Obsidian') lighting.wall(node);
      if (mat.name === 'Sage') mat.emissive.setRGB(.055, .077, .045);
      if (mat.name === 'Onyx') mat.roughness = .45;
      if (mat.name === 'Mark') mat.emissive.setScalar(.11);
    });
  }

  let shadowTime = 0;
  return (time, camera) => {
    // Play the supplied lift and control tracks backwards relative to the PCB.
    const seconds = clip.duration * (1 - Math.max(0, Math.min(1, (time - .56) / .38)));
    for (const { position, curve } of moves) position.fromArray(curve.evaluate(seconds));
    const travel = Math.max(.27, .25 / camera.aspect);
    base.visible = time > .49;
    cover.visible = time > .62;
    base.position.y = -electronics.position.y - travel * 1.5 * (1 - smooth(.49, .60, time));
    cover.position.y += travel * .94 * (1 - smooth(.62, .76, time)) - electronics.position.y;
    electronics.position.y = 0;
    lighting.update(cover.position.y - base.position.y);
    screen.visible = time > .93;
    screen.material.emissiveIntensity = smooth(.93, .978, time);
    guide.material.emissiveIntensity = smooth(.91, .95, time);
    const sample = Math.min(.94, Math.max(.49, time));
    const changed = sample !== shadowTime;
    shadowTime = sample;
    return changed;
  };
}

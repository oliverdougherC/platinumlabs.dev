// A shared scroll timeline. The project supplies the camera path and model.
export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(start, end, time) {
  const t = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

export async function reveal(project) {
  const section = document.querySelector('.reveal');
  const stage = section.querySelector('.stage');
  const canvas = stage.querySelector('canvas');
  const signature = stage.querySelector('.signature');
  const skip = stage.querySelector('.skip');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let render;
  let frame;
  let progress;
  let lastTime;
  let start, range, buffer, markWidth;
  let locked = false;
  let playback;
  let loading = true;

  function paint(t) {
    const opening = Math.min(1, t / .60);
    const style = stage.style;
    const cue = 1 - smooth(.01, .12, opening);
    skip.disabled = cue === 0 || !!playback;
    style.setProperty('--cue', cue);
    style.setProperty('--title', smooth(.88, .985, t));
    style.setProperty('--light', smooth(.15, .78, opening));
    if (render) {
      style.setProperty('--board', smooth(.01, .16, opening));
      style.setProperty('--mark', 1 - smooth(.14, .18, opening));
      const scale = render(t, markWidth);
      style.setProperty('--scale', scale);
    } else {
      // Keep the intro usable on devices without WebGL or during a slow load.
      style.setProperty('--board', smooth(.25, .76, t));
      style.setProperty('--mark', 1 - smooth(.05, .45, t));
      style.setProperty('--scale', 1 - smooth(0, .97, t) * .8);
    }
  }

  function tick(time) {
    frame = null;
    if (locked) return;
    if (playback) {
      // The camera path already eases the zoom and orbit. Keep its clock linear.
      if (loading) return;
      playback.startTime ??= time;
      progress = Math.min(1, playback.from + (time - playback.startTime) / 4000);
      window.scrollTo({ top: start + range * progress, behavior: 'instant' });
      if (progress === 1) playback = null;
      paint(progress);
      if (playback) frame = requestAnimationFrame(tick);
      return;
    }
    const offset = scrollY - start;
    // After the short hold, remove the extra scroll distance in the same
    // frame. Turning back from the hold should also keep the assembled view.
    if (offset >= range + buffer || (progress === 1 && offset < range - 1)) {
      locked = true;
      section.setAttribute('data-locked', '');
      window.scrollTo({ top: start + Math.max(0, offset - range - buffer), behavior: 'instant' });
      progress = 1;
      paint(1);
      return;
    }
    const target = Math.max(0, Math.min(1, offset / range));
    if (target === progress) return;
    const dt = Math.max(0, Math.min(80, time - lastTime));
    progress = Math.abs(target - progress) < .0005 ? target : mix(progress, target, 1 - Math.exp(-dt / 65));
    lastTime = time;
    paint(progress);
    if (progress !== target) frame = requestAnimationFrame(tick);
  }

  function scroll() {
    if (!frame && !locked && !motion.matches) {
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function interrupt() {
    if (!playback) return;
    playback = null;
    paint(progress);
    scroll();
  }

  function resize() {
    if (motion.matches) return;
    start = section.getBoundingClientRect().top + scrollY;
    buffer = Math.round(stage.offsetHeight * .22);
    range = Math.max(1, section.offsetHeight - stage.offsetHeight - buffer);
    markWidth = parseFloat(getComputedStyle(signature).width);
    progress = locked ? 1 : Math.max(0, Math.min(1, (scrollY - start) / range));
    paint(progress);
    if (!locked && scrollY - start >= range + buffer) scroll();
  }

  function fallback() {
    render = null;
    if (!motion.matches) section.dataset.view = 'poster';
    resize();
  }

  async function setup() {
    cancelAnimationFrame(frame);
    frame = null;
    if (motion.matches) {
      playback = null;
      section.removeAttribute('data-view');
      stage.removeAttribute('style');
      return;
    }
    section.dataset.view = render ? 'model' : 'poster';
    resize();
    if (render) return;
    try {
      const { createViewer } = await import('./viewer.js');
      render = await createViewer(canvas, project);
      if (!motion.matches) {
        section.dataset.view = 'model';
        resize();
      }
    } catch (error) {
      console.warn('Showing the project still instead.', error);
      fallback();
    } finally {
      loading = false;
      if (playback) scroll();
    }
  }

  canvas.addEventListener('webglcontextlost', fallback);
  skip.addEventListener('click', () => {
    playback = { from: progress };
    skip.disabled = true;
    scroll();
  });
  for (const event of ['wheel', 'touchstart', 'pointerdown']) {
    window.addEventListener(event, interrupt, { passive: true });
  }
  window.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Escape', ' '].includes(event.key)) interrupt();
  });
  window.addEventListener('scroll', scroll, { passive: true });
  window.addEventListener('resize', resize);
  motion.addEventListener('change', setup);
  await setup();
}

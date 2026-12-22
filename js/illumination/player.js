import { score, prepare, duration, ending, signature, signatureLayout } from './score.js';
import { field, scene } from './light.js';
import { emphasis } from './rays.js';

const canvas = document.querySelector('canvas');
const stage = canvas.getContext('2d');
const wordmark = document.querySelector('#wordmark');
const toggle = document.querySelector('#toggle');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const scenes = [];
let seed = crypto.getRandomValues(new Uint32Array(1))[0];
let screen, rays, ready = false, frame, then, resizeTimer;
let generation = 0, nextChange = 0;
let time = location.hash === '#ending' ? ending : 0, paused = reduced.matches;

function current() {
  return score.findLastIndex(s => s.at <= time);
}

function controls() {
  const ended = time >= duration;
  document.body.toggleAttribute('data-paused',paused || ended);
  document.body.toggleAttribute('data-ended',ended);
  toggle.setAttribute('aria-label', ended ? 'Replay' : paused ? 'Play' : 'Pause');
}

// Finish SVG rasterization, readbacks and per-pixel schedules before starting
// the clock. Yield during setup so the browser can handle input and resize.
async function arrange() {
  const version = ++generation;
  ready = false;
  cancelAnimationFrame(frame);
  scenes.length = 0;
  const layout = field(canvas,seed);
  let deadline = performance.now()+8;
  async function checkpoint() {
    if (performance.now() < deadline) return;
    if (globalThis.scheduler?.yield) await scheduler.yield();
    else await new Promise(resolve => setTimeout(resolve,0));
    if (version !== generation) throw new DOMException('Layout changed', 'AbortError');
    deadline = performance.now()+8;
  }
  const prepared = [];
  try {
    for (let i=0; i<score.length; i++) {
      await checkpoint();
      prepared.push(await scene(i,layout,checkpoint));
    }
  } catch (error) {
    if (version !== generation) return;
    document.documentElement.classList.remove('playing');
    console.error(error);
    return;
  }
  if (version !== generation) return;
  screen = layout;
  scenes.push(...prepared);
  canvas.width = screen.width;
  canvas.height = screen.height;
  const {x,y,width,height} = signatureLayout(screen);
  Object.assign(wordmark.style, {
    left: x+'px', top: y+'px', width: width+'px', height: height+'px'
  });
  rays = emphasis(screen);
  ready = true;
  sync();
}

function render(orbitOnly = false) {
  const index = current();
  const branding = score[index] === signature;
  if (wordmark.hidden === branding) wordmark.hidden = !branding;
  if (orbitOnly) {
    // Only the arc is animated once the SVG is fully visible.
    const {x,y,height:h} = signatureLayout(screen);
    const sx = canvas.width/screen.w, sy = canvas.height/screen.h;
    stage.clearRect((x-h)*sx,(y-1.5*h)*sy,4*h*sx,4*h*sy);
    rays(stage, time-signature.at, reduced.matches);
    return;
  }
  const still = reduced.matches && paused && time < duration;
  stage.clearRect(0,0,canvas.width,canvas.height);
  stage.globalCompositeOperation = 'lighter';
  // Only adjacent exposures overlap. Keep the previous painting's embers.
  const previous = score[index-1];
  const overlap = !still && previous && time < previous.at+previous.release+previous.tail;
  if (overlap) {
    scenes[index-1].draw(stage,time-previous.at,false);
  }
  const verse = score[index], t = time-verse.at;
  if (!still && !branding && t >= verse.release+verse.tail) {
    nextChange = score[index+1].at;
    return;
  }
  const exposure = scenes[index];
  exposure.draw(stage,t,still,overlap);
  if (branding) rays(stage,t,reduced.matches);
  if (t >= exposure.hold && t < exposure.resume) nextChange = verse.at+exposure.resume;
}

function run(now) {
  const ended = time >= duration;
  // A late browser callback should stretch the moment, never skip a burst
  // of pixels or jump through a word to catch up to wall time.
  if (then != null) time += Math.min((now-then)/1000, 1/30);
  then = now;
  if (time >= nextChange) render(ended);
  if (!ended && time >= duration) controls();
  if (time < duration || !reduced.matches) frame = requestAnimationFrame(run);
}

function sync() {
  cancelAnimationFrame(frame);
  then = null;
  nextChange = 0;
  if (!ready) return;
  controls();
  render();
  if (!paused && !document.hidden) frame = requestAnimationFrame(run);
}

function playPause() {
  if (!ready) return;
  if (time >= duration) {
    seed = crypto.getRandomValues(new Uint32Array(1))[0];
    time = 0;
    paused = false;
    // Clear the end card immediately while the new seed is prepared.
    wordmark.hidden = true;
    stage.clearRect(0,0,canvas.width,canvas.height);
    controls();
    return arrange();
  }
  paused = !paused;
  sync();
}

function step(delta) {
  if (!ready) return;
  const index = Math.max(0,Math.min(score.length-1,current()+delta));
  time = score[index].at + (paused ? 4.4 : 0);
  sync();
}

canvas.addEventListener('click',playPause);
toggle.addEventListener('click',playPause);
document.querySelector('#prev').onclick = () => step(-1);
document.querySelector('#next').onclick = () => step(1);
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'ArrowRight') step(1);
  else if (e.code === 'Space' && !e.target.closest('button')) playPause();
  else return;
  e.preventDefault();
});
document.addEventListener('visibilitychange',sync);
reduced.onchange = () => {
  if (reduced.matches) paused = true;
  sync();
};
window.addEventListener('resize', () => {
  if (!generation) return;
  clearTimeout(resizeTimer);
  if (ready && canvas.clientWidth === screen.w && canvas.clientHeight === screen.h) return;
  ++generation;
  resizeTimer = setTimeout(arrange,120);
});

await Promise.all([document.fonts.load('500 32px "STIX Two Text"'), ...score.map(prepare)]);
await arrange();

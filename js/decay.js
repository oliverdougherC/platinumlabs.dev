export const between = (min, max) => min + Math.random() * (max - min);
export const chance = probability => Math.random() < probability;
export const pick = list => list[Math.floor(Math.random() * list.length)];

const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const effects = new Map();
function update() {
  for (const effect of effects.values()) {
    effect.setActive(effect.visible && motion.matches && !document.hidden);
  }
}
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) effects.get(entry.target).visible = entry.isIntersecting;
  update();
});
document.addEventListener('visibilitychange', update);
motion.addEventListener('change', update);

// Type and paintings share the same irregular timing and partial recovery.
// Keep permanent scars, but cancel every pending burst when out of sight.
export class Decay {
  constructor(element) {
    this.element = element;
    this.stress = Math.random();
    this.timers = new Set();
    effects.set(element, this);
    observer.observe(element);
  }

  schedule(delay, callback) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      callback();
    }, delay);
    this.timers.add(timer);
  }

  nextFault(level, quiet) {
    this.stress = .6 * this.stress + .4 * Math.random();
    const strength = Math.min(1, (.27 + .13 * level) * (.25 + this.stress * .65 + Math.random() ** 2 * .64));
    const duration = between(60, 130) + strength * 65;
    const pause = between(...quiet) * (1.3 - this.stress * .62);
    return { strength, duration, pause };
  }

  setActive(active) {
    if (this.active === active) return;
    this.active = active;
    if (active) {
      this.start();
    } else {
      for (const timer of this.timers) clearTimeout(timer);
      this.timers.clear();
      this.clearBand();
      for (const animation of this.element.getAnimations({ subtree: true })) {
        if (animation.id === 'decay') animation.cancel();
      }
    }
  }
}

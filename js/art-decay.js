import { Decay, between, chance, pick } from './decay.js';

// Coordinates belong to the original SVGs, before Empire is mirrored.
// The first fault follows the monument into the wing and the ruined column.
const paintings = {
  empire: {
    dot: 13, level: 1, quiet: [8000, 15000], loss: .0008, shift: 1,
    sites: [[.715, .39], [.55, .52], [.32, .39]]
  },
  icarus: {
    dot: 4, level: 3, quiet: [2800, 5600], loss: .046, shift: 8,
    // Icarus begins unworn, so its rate needs to stay below even the
    // slow tail of Desolation's remaining 30% of damage.
    growth: .05,
    sites: [[.57, .41], [.78, .28], [.28, .54], [.57, .72]]
  },
  desolation: {
    dot: 22, level: 4, quiet: [2100, 4200], loss: .069, shift: 12,
    initial: .7, growth: .25,
    sites: [[.275, .32], [.4, .5], [.67, .43], [.56, .73], [.79, .31]]
  }
};

class FailingArt extends Decay {
  constructor(frame) {
    super(frame);
    this.profile = paintings[frame.dataset.artDecay];
    this.image = frame.querySelector('img');
  }

  layer(visible) {
    const canvas = document.createElement('canvas');
    canvas.width = this.width;
    canvas.height = this.height;
    canvas.setAttribute('aria-hidden', 'true');
    if (visible) {
      // Cole's last row and column are partial dots. Clip the overhang
      // instead of stretching a rounded grid over the original SVG.
      canvas.style.width = (100 * this.width / this.cols) + '%';
      canvas.style.height = (100 * this.height / this.rows) + '%';
      this.element.append(canvas);
    }
    return canvas.getContext('2d');
  }

  start() {
    if (!this.image.complete) {
      this.image.onload = () => { if (this.active) this.start(); };
      return;
    }
    if (!this.image.naturalWidth) return;
    if (!this.source) {
      const { dot, sites, loss, initial = 0 } = this.profile;
      // WebKit can report the rendered width of an SVG as its naturalWidth.
      // The HTML dimensions are the original viewBox in source pixels.
      this.cols = Number(this.image.getAttribute('width')) / dot;
      this.rows = Number(this.image.getAttribute('height')) / dot;
      this.width = Math.ceil(this.cols);
      this.height = Math.ceil(this.rows);
      // Only displaced strips use the small raster. Keep the native SVG
      // and its existing edge mask visible everywhere else.
      this.source = this.layer(false);
      this.source.drawImage(this.image, 0, 0, this.cols, this.rows);
      this.bands = this.layer(true);
      this.scars = this.layer(true);
      this.anchors = sites.map(([x, y]) => [x * this.cols, y * this.rows]);
      this.roots = [...this.anchors];
      this.budget = Math.round(this.width * this.height * loss);
      this.remaining = this.budget;
      // The ruins have already weathered. Spend that part of the same
      // budget just once so revisiting can't accelerate the damage.
      if (initial) this.erode(Math.round(this.budget * initial));
    }
    if (this.remaining) this.scheduleGrowth();
    this.schedule(between(...this.profile.quiet) * .6, () => this.fail());
  }

  scheduleGrowth() {
    const { level, growth = 1 } = this.profile;
    this.schedule(between(900, 1750) / level, () => {
      const rate = .14 + this.remaining / this.budget;
      const count = Math.ceil(between(7, 15) * level ** 2 * rate * growth);
      this.erode(Math.min(this.remaining, count));
      if (this.remaining) this.scheduleGrowth();
    });
  }

  // Extend small branches from existing defects. The finite budget counts
  // attempted dots, so overlap and already-black areas only reduce the loss.
  erode(count) {
    const spread = this.width * .085;
    for (let i = 0; i < count; i++) {
      const [cx, cy] = pick(this.roots);
      const r = spread * Math.random() ** .7;
      const angle = between(0, 2 * Math.PI);
      const x = Math.round(cx + r * Math.cos(angle));
      const y = Math.round(cy + r * Math.sin(angle) * .65);
      this.scars.fillRect(x, y, chance(.09) ? 3 : 1, 1);
      if (chance(.013) && x > 0 && y > 0 && x < this.width && y < this.height) {
        this.roots.push([x, y]);
      }
    }
    this.remaining -= count;
  }

  clearBand() {
    this.bands?.clearRect(0, 0, this.width, this.height);
  }

  slip(x, y, strength, direction) {
    const ctx = this.bands;
    const faint = this.profile.level === 1;
    const span = Math.round(this.width * (faint ? between(.04, .12) : between(.2, .66) * (.5 + strength)));
    const left = Math.round(x - span * between(.28, .72));
    const rows = faint ? 1 : Math.ceil(between(1, 5) * strength);
    const dx = direction * Math.ceil(strength * this.profile.shift);
    ctx.drawImage(this.source.canvas, left, y, span, rows, left + dx, y, span, rows);
    // Leave discontinuous runs along one edge of the slipped band.
    for (let i = 0; i < span * strength * .32; i++) {
      const col = left + Math.floor(Math.random() * span);
      const row = y + Math.round(between(-1, 1) * Math.random() * 12);
      ctx.fillRect(col, row, chance(.12) ? 4 : 1, 1);
    }
  }

  fail() {
    const { level, quiet } = this.profile;
    const { duration, strength, pause } = this.nextFault(level, quiet);
    const [x, cy] = pick(chance(.6) ? this.anchors : this.roots);
    const y = Math.round(cy + this.height * between(-.055, .055));
    const direction = chance(.5) ? -1 : 1;
    this.slip(x, y, strength, direction);
    if (level > 2 && chance(strength)) {
      this.slip(x, y + Math.round(between(5, 18)), strength * .57, -direction);
    }
    this.schedule(duration, () => this.clearBand());
    if (level > 1 && chance(strength * .4)) {
      const retry = duration + between(65, 190);
      this.schedule(retry, () => this.slip(x, y + 1, strength * .6, -direction));
      this.schedule(retry + between(50, 125), () => this.clearBand());
    }
    this.schedule(duration + pause, () => this.fail());
  }
}

for (const frame of document.querySelectorAll('[data-art-decay]')) new FailingArt(frame);

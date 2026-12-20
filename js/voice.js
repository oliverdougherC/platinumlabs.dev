import { Decay, between, chance, pick } from './decay.js';

// Each stage defines permanent damage and how long the display can hold steady.
// The same clock runs a fault and its recovery. Nothing polls between events.
const stages = {
  1: { wear: 0,     quiet: [3100, 7100] },
  2: { wear: .015,  quiet: [2500, 5600] },
  3: { wear: .044,  quiet: [1350, 3900] },
  4: { wear: .068,  quiet: [1050, 3400] },
  5: { wear: .085,  quiet: [610, 1540] }
};

// Seed only the physical defects. Their locations must survive a recovery.
function wearMask(density) {
  const tile = document.createElement('canvas');
  tile.width = 384;
  tile.height = 96;
  const ctx = tile.getContext('2d');
  let seed = 419;
  ctx.fillRect(0, 0, tile.width, tile.height);
  for (let i = 0; i < tile.width * tile.height * density; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    ctx.clearRect((seed >>> 16) % tile.width, (seed >>> 8) % tile.height, i % 7 ? 1 : 3, 1);
  }
  return 'url(' + tile.toDataURL() + ')';
}

class FailingType extends Decay {
  constructor(line) {
    super(line);
    this.line = line;
    this.level = Number(line.dataset.decay);
    this.profile = stages[this.level];
    this.echo = line.querySelector('.echo');
    this.weak = [between(.1, .4), between(.6, .9)];
    this.untilCollapse = 1;
    if (this.profile.wear) line.style.setProperty('--dead-pixels', wearMask(this.profile.wear));

    this.layer = document.createElement('canvas');
    this.layer.className = 'pixel-fault';
    this.layer.setAttribute('aria-hidden', 'true');
    line.append(this.layer);
  }

  start() {
    this.schedule(between(280, 1150), () => this.fail());
  }

  clearBand() {
    this.line.removeAttribute('data-slice');
    this.line.removeAttribute('data-split');
    this.line.style.removeProperty('--second-band');
    this.line.style.removeProperty('--second-offset');
    this.line.style.removeProperty('--band');
    this.line.style.removeProperty('--offset');
  }

  // Target ink instead of the padding around the paragraph. Re-measure on a
  // fault so a font load, line wrap or rotation cannot leave stale coordinates.
  target(focus, strength) {
    const box = this.line.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(focus || this.line);
    if (!focus) range.setEndBefore(this.layer);
    const rows = [...range.getClientRects()].filter(r => r.width > 3 && r.height > 0);
    // Unify the fragments on either side of the inline "me" when the
    // fault belongs to the entire coda.
    const row = !focus && this.echo ? range.getBoundingClientRect() : pick(rows);
    if (!row) return;
    const font = parseFloat(getComputedStyle(this.line).fontSize);
    const center = chance(.65) ? pick(this.weak) + between(-.055, .055) : Math.random();
    const width = focus ? row.width : row.width * Math.min(1, between(.18, .58) + strength * .46);
    const x = row.left - box.left + Math.max(0, Math.min(row.width - width, row.width * center - width / 2));
    const y = row.top - box.top + row.height * between(.36, .65);
    return { x, y, width, font, box };
  }

  // A few short runs go dark together on the same row. Some pixels latch
  // longer than the displaced strip above them.
  dropout({ x, y, width, font, box }, strength, duration) {
    const dot = Math.max(1, Math.round(font / 21));
    const layer = this.layer;
    layer.width = Math.ceil(box.width / dot);
    layer.height = Math.ceil(box.height / dot);
    const ctx = layer.getContext('2d');
    const left = Math.round(x / dot);
    const mid = Math.round(y / dot);
    const span = Math.ceil(width / dot);
    const reach = Math.round(font * .25 / dot);
    // A narrow cluster of failing columns can linger under the scattered loss.
    if (this.level >= 3 && chance(.38)) {
      const column = left + Math.floor(span * between(.18, .76));
      ctx.globalAlpha = between(.35, .8);
      ctx.fillRect(column, mid - reach, Math.ceil(span * .08), reach * 2);
      ctx.fillRect(column - 2, mid - reach, 1, reach * 2);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < span * (.32 + strength); i++) {
      const offset = Math.round(between(-1, 1) * Math.random() * reach);
      ctx.fillRect(left + Math.floor(Math.random() * span), mid + offset, chance(.17) ? 3 : 1, 1);
    }
    if (chance(.5)) ctx.fillRect(left, mid, Math.round(span * between(.24, .85)), 1);
    layer.animate([
      { opacity: .6 + .4 * strength }, { opacity: .45, offset: .26 }, { opacity: 0 }
    ], { id: 'decay', duration: duration * between(2, 4), easing: 'ease-out' });
  }

  shear(area, strength, direction, second = false) {
    const { x, y, width, font } = area;
    const height = Math.max(1, Math.round(font * between(.045, .13) * (.6 + strength)));
    const shift = direction * Math.ceil(font * (.025 + .09 * strength) * (this.level === 5 ? 2.4 : 1));
    const top = Math.round(y);
    const right = Math.round(x + width);
    const band = `inset(${top}px calc(100% - ${right}px) calc(100% - ${top + height}px) ${Math.round(x)}px)`;
    const prefix = second ? '--second-' : '--';
    this.line.style.setProperty(prefix + 'band', band);
    this.line.style.setProperty(prefix + 'offset', shift + 'px');
    if (second) this.line.dataset.split = '';
    else this.line.dataset.slice = this.line.innerText;
  }

  // Let the fault partially clear, then lose lock on a nearby row.
  tear(area, strength, duration) {
    const direction = chance(.5) ? 1 : -1;
    this.shear(area, strength, direction);
    this.schedule(duration, () => this.clearBand());
    if (chance(.16 + strength * .35)) {
      const retry = duration + between(70, 240);
      const nearby = { ...area, y: area.y + between(-2, 2) };
      this.schedule(retry, () => this.shear(nearby, strength * .62, -direction));
      this.schedule(retry + between(45, 116), () => this.clearBand());
    }
  }

  // The coda splits in two directions, almost goes out, then struggles back.
  // Leave clear stretches between collapses so the words can still be read.
  collapse(area, duration) {
    const direction = chance(.5) ? 1 : -1;
    const middle = area.box.height / 2;
    const split = () => {
      this.shear({ ...area, y: middle - area.font * .23 }, between(.9, 1.5), direction);
      this.shear({ ...area, y: middle + area.font * .09 }, between(.8, 1.4), -direction, true);
    };
    split();
    this.dropout(area, 1.4, duration);
    this.schedule(duration, () => this.clearBand());
    this.schedule(duration + 95, split);
    this.schedule(duration + between(180, 285), () => this.clearBand());
    this.line.animate([
      { opacity: 1 }, { opacity: .6, offset: .12 },
      { opacity: .78, offset: .26 }, { opacity: between(.14, .31), offset: .48 },
      { opacity: .52, offset: .7 }, { opacity: 1 }
    ], { id: 'decay', duration: between(760, 990), easing: 'ease-in-out' });
  }

  fail() {
    // A run of bad luck can persist across several events. Short, isolated
    // failures are common. Larger tears sometimes catch a second time.
    const { strength, duration, pause } = this.nextFault(this.level, this.profile.quiet);
    if (this.level === 5 && this.untilCollapse-- === 0) {
      this.untilCollapse = pick([1, 2, 2, 3]);
      const line = this.target(null, 1.8);
      if (line) this.collapse(line, duration);
      this.schedule(960 + pause, () => this.fail());
      return;
    }
    const focus = this.echo && (this.level === 1 || chance(.32)) ? this.echo : null;
    const area = this.target(focus, strength);
    const tear = area && this.level >= 3 && chance(.45 + strength * .36);
    if (tear) this.tear(area, strength, duration);
    if (area && (!tear || chance(.46))) this.dropout(area, strength, duration);

    const dip = focus ? between(.33, .56) : strength * between(.12, .31);
    const recovery = duration * between(1.5, 3.6);
    const peak = between(.06, .23);
    (focus || this.line).animate([
      { opacity: 1 }, { opacity: 1 - dip, offset: peak },
      { opacity: 1 - dip * between(.2, .8), offset: between(.28, .65) }, { opacity: 1 }
    ], { id: 'decay', duration: recovery, easing: 'ease-out' });

    // The last line never quite holds a constant brightness.
    if (this.level === 5) {
      this.line.animate([
        { color: '#aaa' },
        { color: pick(['#939393', '#999', '#b8b8b8']), offset: between(.26, .72) },
        { color: '#aaa' }
      ], { id: 'decay', duration: pause + duration, easing: 'ease-in-out' });
    }

    this.schedule(duration + pause, () => this.fail());
  }
}

for (const line of document.querySelectorAll('[data-decay]')) new FailingType(line);

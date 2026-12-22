// Time is in seconds. The end of a painting can overlap the start of the next one.
export const score = [
  { at: 0, release: 7.05, tail: 2.95, art: 'hero', voice: [1.05, 1.86] },
  { at: 9.15, release: 6.15, tail: 2.95, art: 'david', voice: [1.1, 1.99] },
  { at: 17.45, release: 7.44, tail: 3.05, art: 'empire', voice: [1.12, 2.16] },
  { at: 29.1, release: 7.67, tail: 2.9, art: 'icarus', voice: [2.13] },
  { at: 40.8, release: 5.67, tail: 2.15, voice: [0, 1.68] },
  { at: 48.42, release: 6.95, tail: 3.25, art: 'desolation', voice: [1.55, 2.65] },
  { at: 58.98, release: 7.1, tail: 3.5, voice: [0] }
];

// The same line breaks and punctuation serve the player and the static page.
const verses = document.querySelectorAll('[data-verse]');
for (const [i, verse] of score.entries()) {
  const rows = Array.from(verses[i].children);
  verse.lines = rows.map(row => row.textContent.trim());
  if (verse.art === 'empire') {
    verse.shortLines = rows.flatMap(row => Array.from(row.childNodes, part => part.textContent.trim()));
  }
}

const lastWords = score.at(-1);
const blackout = 3.4;
export const signature = {
  at: lastWords.at + lastWords.release + lastWords.tail + blackout,
  art: 'platinum-labs-white', reveal: 2.85
};
score.push(signature);
export const duration = signature.at + signature.reveal + 1.8;
export const ending = lastWords.at;

// The PL occupies the first 2005 units of the full 8434 × 937 wordmark.
// Leave a little extra room on the left for the moving rays.
export function signatureLayout({w,h}) {
  const width = Math.min(.78*w, 1.18*h, Math.max(400, .445*w));
  const height = width * 937/8434;
  return { x:w/2 - width*.472, y:h/2 - height*.45, width, height };
}

const ratios = { hero: 1918/3600, david: 565/848, empire: 5277/7784, icarus: 1920/1456, desolation: 5526/8881 };
const pictures = new Map();
let wake = [];

async function load(url) {
  const img = new Image();
  img.src = '/assets/art/' + url;
  await img.decode();
  return img;
}

export async function prepare({art, reveal}) {
  if (!art) return;
  if (reveal) return document.querySelector('#wordmark').decode();
  const image = art === 'hero' ? 'platinumlabs_hero.svg?motion=off#still' : art + '.svg';
  const [base, edge] = await Promise.all([load(image), load(art + '-edge-mask.svg')]);
  pictures.set(art, {base, edge});
  if (art === 'hero') {
    // Carry only the boat's wake into the empty harbor.
    const source = await (await fetch(base.src)).text();
    const svg = new DOMParser().parseFromString(source, 'image/svg+xml');
    wake = Array.from(svg.querySelectorAll('#wake .wake-crest'), p => new Path2D(p.getAttribute('d')));
  }
}

export function surface(width, height, read = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', {willReadFrequently: read});
}

// Keep the drawings and the type sharp at display resolution. Only their light
// levels live on the coarser, shared lattice. All rectangles snap to its cells.
export function compose(index, screen, panel) {
  const { art, lines, voice } = score[index];
  const { w, h } = screen;
  const mobile = w < h * .98;
  const cx = w/2, cy = h/2;
  const min = Math.min;
  const color = ['#fff', '#f8f8f8', '#eaeaea', '#d3d3d3', '#ccc', '#bcbcbc', '#aaa'][index];

  function paint(x, y, width) {
    const {base, edge} = pictures.get(art);
    const height = width * ratios[art];
    const left = x-width/2, top = y-height/2;
    const frame = panel(left, top, width, height, 0, true);
    const ctx = frame.ctx;
    ctx.save();
    if (art === 'empire') {
      ctx.translate(2*(x - frame.x) - .02*width, 0);
      ctx.scale(-1, 1);
    }
    const dx = left - frame.x, dy = top - frame.y;
    ctx.drawImage(base, dx, dy, width, height);
    ctx.globalCompositeOperation = 'destination-in';
    const maskWidth = art === 'hero' ? min(width, w) : width;
    ctx.drawImage(edge, width > maskWidth ? -frame.x : dx, dy, maskWidth, height);
    ctx.restore();
    if (art === 'desolation') {
      const scale = width * 22 / 8881 / 5;
      const wx = left + width*.24, wy = top + height*.625;
      wake.forEach((path,i) => {
        const crest = panel(wx,wy,450*scale,120*scale,1.6+i*.23,true);
        crest.ripple = i+1;
        crest.ctx.translate(wx-crest.x,wy-crest.y);
        crest.ctx.scale(scale,scale);
        crest.ctx.translate(-1030,-1680);
        crest.ctx.fillStyle = '#ddd';
        crest.ctx.fill(path);
      });
    }
  }

  function verse(x, y, size, rows = lines, align = 'center', leading = 1.14) {
    const last = index === 6;
    const font = last ? '400 ' + size + 'px monospace' : '500 ' + size + 'px "STIX Two Text", Georgia, serif';
    const metrics = surface(1,1);
    function style(ctx) {
      ctx.font = font;
      ctx.letterSpacing = (last ? .015 : -.017) * size + 'px';
      ctx.fillStyle = color;
    }
    style(metrics);
    rows.forEach((row, n) => {
      const width = metrics.measureText(row).width;
      const center = y + (n - (rows.length-1)/2)*size*leading;
      const left = align === 'center' ? x-width/2 : x;
      const delay = rows.length === 4 ? voice[Math.floor(n/2)] + (n%2)*.32 : voice[n];
      const box = panel(left-size*.14, center-size*.68, width+size*.28, size*1.36, delay, false);
      style(box.ctx);
      box.ctx.fillText(row, left-box.x, center-box.y+size*.3);
      if (last) {
        const prefix = row.slice(0, row.lastIndexOf(' ') + 1);
        box.lastWord = (left - box.x + metrics.measureText(prefix).width)/box.width;
      }
    });
  }

  switch (art) {
    case signature.art: {
      const {x,y,width,height} = signatureLayout(screen);
      // Cover the full SVG, including subpixel edges at fractional zoom.
      panel(x-2, y-2, width+4, height+4, 0, true);
      break;
    }
    case 'hero': {
      const width = min(Math.max(w, min(1.95*w, 1.44*h)), h*1.87);
      const offset = min(width*.035, Math.max(0,(width-w)/2));
      paint(cx+offset, cy, width);
      verse(cx+offset-.035*width, cy+.011*width, width*.0222, lines, 'center', 1.1);
      break;
    }
    case 'david': {
      if (mobile) {
        const width = min(w*1.33,h*.97);
        const size = min(w*.063,h*.046);
        paint(cx+width*.15, cy-size*1.69, width);
        verse(cx, cy+width*ratios.david/2+size*.55, size);
      } else {
        const span = min(w, 1.86*h);
        paint(cx-span*.15, cy, span*.70);
        verse(cx+span*.02, cy, span*.031, lines, 'left');
      }
      break;
    }
    case 'empire':
    case 'desolation': {
      const triumph = art === 'empire';
      const above = triumph && !mobile;
      const rows = triumph && mobile ? score[index].shortLines : lines;
      const size = mobile ? min(.067*w, .049*h) : min(.033*w, .049*h);
      const textHeight = rows.length * size * 1.15;
      const gap = min(.052*h, .09*w);
      const width = min(w, (h*.906 - textHeight - gap)/.678);
      const sign = above ? 1 : -1;
      paint(cx, cy+sign*(textHeight+gap)/2, width);
      verse(cx, cy-sign*(width*ratios[art]+gap)/2, size, rows);
      break;
    }
    case 'icarus': {
      if (mobile) {
        const width = min(w*.93, h*.54);
        paint(cx, cy-h*.062, width);
        verse(cx, cy+width*ratios.icarus/2+h*.02, w*.075);
      } else {
        const span = min(w, 1.62*h);
        paint(cx+span*.206, cy, min(span*.49,h*.65));
        verse(cx-span*.225, cy, span*.037);
      }
      break;
    }
    default:
      verse(cx, cy, index === 6 ? min(Math.max(14, w*.012), w*.06, 22) :
        min(w*(mobile ? .073 : .036), h*.065), lines, 'center', 1.26);
  }
}

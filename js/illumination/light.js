import { compose, score, surface } from './score.js';

// A seeded score can be reconstructed halfway through a verse on rotation.
// Every viewing gets another seed. Each physical cell keeps its own bias
// between paintings, but has independent strike, dropout and release times.
export function stream(seed) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

export function field(canvas, seed) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const dpr = Math.min(devicePixelRatio, 3, Math.sqrt(4200000/(w*h)));
  // Keep the old frame on screen until the new size is ready.
  const width = Math.round(w*dpr), height = Math.round(h*dpr);
  const pitch = Math.max(1, Math.sqrt(w*h/490000));
  const cols = Math.round(w/pitch), rows = Math.round(h/pitch);
  const bias = new Float32Array(cols*rows);
  const random = stream(seed);
  for (let i=0; i<bias.length; i++) bias[i] = random()-.5;
  return { w, h, cols, rows, bias, seed, width, height };
}

// Each patch of the screen is a little early or late. Two scales of bilinear
// noise prevent rectangular blocks and keep the contours from tracing a wipe.
function texture(width, height, scale, random) {
  const stride = Math.ceil(width/scale)+1;
  const grid = Float32Array.from({length: stride*(Math.ceil(height/scale)+1)}, () => random()-.5);
  return (x,y) => {
    x /= scale;
    y /= scale;
    const u = x%1, v = y%1, i = Math.floor(y)*stride+Math.floor(x);
    return (grid[i]*(1-u)+grid[i+1]*u)*(1-v) + (grid[i+stride]*(1-u)+grid[i+stride+1]*u)*v;
  };
}

// Elastic intervals between successive groups of sparks. No two lines even
// within a verse use the same rhythm. Keep the ordering inside a group random.
function cadence(random, count) {
  const beats = [0];
  for (let n=1; n<=count; n++) {
    beats.push(beats[n-1]+.45+random()**3*2.4);
  }
  return t => {
    const f = Math.min(.99999, Math.max(0,t))*count;
    const i = Math.floor(f);
    return (beats[i]+(beats[i+1]-beats[i])*(f-i))/beats[count];
  };
}

async function wire(box, screen, index, ordinal, checkpoint) {
  const { art, ctx, cols, rows, delay, gx, gy } = box;
  const { release, tail, reveal } = score[index];
  const last = index === 6;
  const random = stream(screen.seed ^ Math.imul(index+1, 199999) ^ (ordinal+1)*2971);
  const cloud = texture(cols, rows, art ? 47 : 12, random);
  const grain = texture(cols, rows, art ? 9 : 4, random);
  const arrival = cadence(random, art ? 19 : 11);
  const departure = cadence(random, 17);
  const mask = surface(cols, rows, true);
  mask.imageSmoothingQuality = 'high';
  if (!reveal) mask.drawImage(ctx.canvas,0,0,cols,rows);
  const pixels = mask.getImageData(0,0,cols,rows);
  const data = pixels.data;
  // Size the timing tables for ink only. A large part of every engraving
  // is empty, and all seven scenes need to fit in memory together.
  let n = cols*rows;
  if (!reveal) {
    n = 0;
    for (let i=0; i<data.length; i+=4) if (data[i] && data[i+3]) n++;
  }
  const cells = new Uint32Array(n);
  const start = new Float32Array(n), end = new Float32Array(n);
  const rise = new Float32Array(n), decay = new Float32Array(n);
  const misfire = new Float32Array(n);
  const span = reveal ?? (art ? [2.42, 2.4, 2.58, 2.05, 0, 3.12][index] : last ? 2.35 : index === 4 ? 1.4 : 1.65);
  const carry = art && index < 2;
  const inherit = art && (index === 1 || index === 2);
  const damage = box.ripple || reveal ? 0 : (art ? [0,0,1,2,0,3] : [0,0,1,2,0,3,6])[index];
  const shorts = [];
  let count = 0, lit = 0, fade = Infinity, gone = 0;
  const wear = index === 5 ? .04 : index === 3 ? .002 : index === 2 ? .00012 : 0;
  for (let y=0; y<rows; y++) {
    if ((y & 31) === 0) await checkpoint();
    for (let x=0; x<cols; x++) {
      const cell = y*cols+x;
      if (!reveal && (!data[4*cell] || !data[4*cell+3])) continue;
      const bias = screen.bias[(gy+y)*screen.cols+gx+x];
      const slow = cloud(x,y), fast = grain(x,y);
      if (!reveal && art && random() < wear * Math.max(0, 1+slow*3+fast*2)) continue;
      cells[count] = cell*4+3;
      // A wide distribution of discrete ignitions with local flurries.
      const a = .5 + .76*(random()-.5) + .32*slow + .22*fast + .09*bias;
      // Clean reveals use the same lattice and clustering as the paintings.
      // Each cell lights once and holds, without a flicker or a release.
      if (reveal) {
        const attack = .09 + random()*.19;
        const on = delay + (span-attack)*arrival(a);
        start[count] = on;
        rise[count] = 1/attack;
        end[count] = gone = Infinity;
        lit = Math.max(lit, on+attack);
        count++;
        continue;
      }
      const b = .5 + .77*(random()-.5) - .14*slow + .37*fast - .08*bias;
      const hesitant = last && x/cols >= box.lastWord;
      // The very same addresses go dark last and ignite first. Where two
      // paintings share ink these dots stay on across the change of scene.
      const contact = bias < -.492;
      const on = inherit && contact ? random()*.21 : delay + span * arrival(a) + (hesitant ? 1.32 : 0);
      const attack = .028 + random()**2 * (art ? .18 : .135);
      const duration = .052 + random()**2 * (last ? .55 : .26);
      const drop = (art ? .05 : .01) + departure(b)*(art ? .66 : .63);
      let off = release + tail*drop + (last ? .42*random() : 0);
      // Small islands of afterglow outlive the main exposure.
      if (random() < (art ? .018 : .045)) off = release + (tail-duration)*(.64+.35*random());
      if (carry && contact) off = release + tail - duration - random()*.16;
      if (index === 3 && art) off -= .24;
      start[count] = on;
      end[count] = off;
      rise[count] = 1/attack;
      decay[count] = 1/duration;
      if (random() < (last ? .34 : .055)) misfire[count] = on - .11 - .46*random();
      // A handful of lit pixels fail, then catch again during the reading
      // interval. Leave the empty "no thunder" scene absolutely still.
      if (damage && random() < (art ? .0016 : .009)*damage**2) {
        const at = on + attack + random()*(off-on-attack-.42);
        shorts.push({ cell:cells[count], at, length:.08+random()*.34 });
      }
      lit = Math.max(lit, on+attack);
      fade = Math.min(fade, off);
      gone = Math.max(gone, off+duration);
      count++;
    }
  }
  data.fill(0);
  // The first painting can be masked on the stage itself, avoiding a
  // full-resolution copy. Only overlapping layers need an isolated buffer.
  const primary = art && !box.ripple && !reveal;
  const width = ctx.canvas.width, height = ctx.canvas.height;
  let output, cached = false;
  const faults = [];
  // Short, irregular losses of contact, mostly confined to the final voice.
  const level = damage;
  if (level) {
    let time = last ? 1 : lit + random()*.9;
    while (time < release + .5) {
      const y = (.3+random()*.4)*rows;
      const x = random()*.64*cols;
      const dx = (random()-.5)*level*(last ? 3.5 : 2.2);
      for (let i=0; i<1+Math.floor(random()*level); i++) {
        const at = time+i*.112;
        faults.push({ at, until: at+.045+random()*.09, y:y+random()*level, x,
          w:cols*(.09+random()*.32), h:1+random()*level*.45, dx:dx*(.4+random()) });
      }
      time += (last ? .24 : art ? 2 : 1.12) + random()**2*(last ? .96 : 3.6);
    }
  }

  let steady = false;
  function draw(target, time, still, overlay) {
    if (!still && (time < delay-.57 || time >= gone)) return;
    const settled = still || (time >= lit && time < fade);
    // Uncover the browser-rendered SVG with a black veil. After the last
    // dot clears there is no canvas sampling of its curves at any zoom.
    if (reveal && settled) return;
    const reuse = settled && steady;
    let dirty = !reuse;
    if (!reuse) {
      for (let j=0; j<count; j++) {
        let v = 1;
        if (!settled) {
          const age = time-start[j];
          if (age < 0) {
            const pulse = misfire[j] && (time-misfire[j])*12;
            v = pulse>0 && pulse<1 ? 1.8*pulse*(1-pulse) : 0;
          } else if (time > end[j]) {
            const left = 1-(time-end[j])*decay[j];
            v = left > 0 ? left*left : 0;
          } else if (age*rise[j]<1) {
            const t = age*rise[j];
            v = t*t*(3-2*t);
          }
        }
        data[cells[j]] = 255*(reveal ? 1-v : v);
      }
    }
    // During the hold only intermittent contacts change. Restore a contact
    // once when it recovers, without walking every lit cell on every frame.
    for (const f of shorts) {
      const t = (time-f.at)/f.length;
      const before = data[f.cell];
      if (!still && t > 0 && t < 1) {
        data[f.cell] = (reuse ? 255 : before) * Math.max(0, 3*Math.abs(t-.5)-.5);
      } else if (reuse) {
        data[f.cell] = 255;
      }
      if (data[f.cell] !== before) dirty = true;
    }
    if (dirty) mask.putImageData(pixels,0,0);
    steady = settled;
    const {px,py} = box;
    if (reveal) {
      target.save();
      target.imageSmoothingEnabled = false;
      target.drawImage(mask.canvas,px,py,width,height);
      target.restore();
      return;
    }
    const displaced = !still && faults.some(f => time >= f.at && time < f.until);
    if (primary && !overlay && !displaced) {
      target.save();
      target.globalCompositeOperation = 'source-over';
      target.drawImage(ctx.canvas,px,py);
      target.globalCompositeOperation = 'destination-in';
      target.imageSmoothingEnabled = false;
      target.drawImage(mask.canvas,px,py,width,height);
      target.restore();
      cached = false;
      return;
    }
    if (dirty || !cached) {
      output ??= surface(width,height);
      output.imageSmoothingEnabled = false;
      output.globalCompositeOperation = 'copy';
      output.drawImage(ctx.canvas,0,0);
      output.globalCompositeOperation = 'destination-in';
      output.drawImage(mask.canvas,0,0,width,height);
      cached = true;
    }
    if (box.ripple) target.globalAlpha = still ? .65 : .49+.28*Math.sin(time*.85+box.ripple*1.9);
    target.drawImage(output.canvas,px,py);
    target.globalAlpha = 1;
    if (!displaced) return;
    for (const f of faults) {
      if (time < f.at || time >= f.until) continue;
      const sx = output.canvas.width/cols, sy = output.canvas.height/rows;
      const x = Math.floor(f.x*sx), y = Math.floor(f.y*sy);
      const w = Math.floor(f.w*sx), h = Math.ceil(f.h*sy);
      target.clearRect(px+x,py+y,w,h);
      target.drawImage(output.canvas,x,y,w,h,px+x+Math.round(f.dx*sx),py+y,w,h);
    }
  }
  // When every layer is static the player can leave the last frame intact.
  return {draw, lit, fade, animated: !!(box.ripple || faults.length || shorts.length || reveal)};
}

export async function scene(index, screen, checkpoint) {
  const {cols,rows,w,h} = screen;
  const boxes = [];
  function panel(x,y,width,height,delay,art) {
    const gx = Math.max(0, Math.floor(x*cols/w)), gy = Math.max(0, Math.floor(y*rows/h));
    const right = Math.min(cols, Math.ceil((x+width)*cols/w));
    const bottom = Math.min(rows, Math.ceil((y+height)*rows/h));
    const px = Math.round(gx*screen.width/cols), py = Math.round(gy*screen.height/rows);
    const ctx = surface(Math.round(right*screen.width/cols)-px, Math.round(bottom*screen.height/rows)-py);
    ctx.scale(screen.width/w,screen.height/h);
    const box = { ctx, x:px*w/screen.width, y:py*h/screen.height, width:(right-gx)*w/cols,
      gx, gy, px, py, cols:right-gx, rows:bottom-gy, delay, art };
    boxes.push(box);
    return box;
  }
  compose(index,screen,panel);
  const layers = [];
  for (let i=0; i<boxes.length; i++) {
    layers.push(await wire(boxes[i],screen,index,i,checkpoint));
  }
  const hold = Math.max(...layers.map(layer => layer.lit));
  const resume = layers.some(layer => layer.animated) ? 0 : Math.min(...layers.map(layer => layer.fade));
  return {
    draw(target,time,still,overlay = false) {
      for (const layer of layers) layer.draw(target, time, still, overlay);
    },
    hold, resume
  };
}

import { stream } from './light.js';
import { signatureLayout } from './score.js';

const speed = 11; // degrees per second, counterclockwise
const clamp = v => Math.max(0,Math.min(1,v));
function smooth(v) {
  const t = clamp(v);
  return t*t*(3-2*t);
}

export function emphasis(screen) {
  const {x,y,height:h} = signatureLayout(screen);
  // Center the arc on the PL monogram within the 8434 × 937 wordmark.
  const cx = x + (2005/937)*h/2, cy = y + .5*h;
  const radius = 1.28*h, sweep = 160, count = 11;
  const spacing = sweep/count;
  const length = .36*h;
  const scale = screen.width/screen.w;
  const dot = screen.w/screen.cols;
  const width = Math.max(1.35,h*.043);
  const active = new Map();

  // Material travels with a ray. Keep the same grains on it from the first
  // spark to the last, including when the tab is hidden or playback pauses.
  function create(id) {
    const random = stream(screen.seed ^ Math.imul(id+101, 0x9e3779b1));
    const columns = Math.ceil(length/dot), rows = Math.ceil(width/dot);
    const grains = [];
    for (let i=0; i<columns; i++) {
      for (let j=0; j<rows; j++) {
        const u = (i+.5)/columns;
        grains.push({
          along: u*length, across: ((j+.5)/rows-.5)*width,
          wake: .68*random()+.16*u, breakAt: .68*random()+.16*(1-u),
          drift: (random()-.5)*.18*h, scatter: (random()-.5)*.32*h,
          birth: random()
        });
      }
    }
    return { grains, start: random()*.48 };
  }

  function draw(ctx, time, still) {
    const travel = (still ? 0 : time*speed)/spacing;
    const last = Math.floor(travel), first = last-count+1;
    for (const id of active.keys()) if (id<first || id>last) active.delete(id);
    ctx.save();
    ctx.scale(scale, screen.height/screen.h);
    ctx.translate(cx,cy);
    ctx.fillStyle = '#fff';
    ctx.globalCompositeOperation = 'source-over';
    for (let id=first; id<=last; id++) {
      if (!active.has(id)) active.set(id,create(id));
      const ray = active.get(id);
      const arc = (travel-id)*spacing;
      if (arc <= 0 || arc >= sweep) continue;
      const angle = -(49+arc)*Math.PI/180;
      const enter = clamp(arc/spacing), exit = clamp((arc-sweep+spacing)/spacing);
      const reveal = still ? 1 : clamp((time-.75-ray.start)/1.88);
      if (!reveal) continue;
      ctx.save();
      ctx.rotate(angle);
      ctx.translate(radius,0);
      const core = smooth((Math.min(enter,1-exit,reveal)-.76)/.24);
      if (core>0) {
        ctx.globalAlpha = core;
        ctx.fillRect(0,-width/2,length,width);
      }
      if (core<1) {
        for (const g of ray.grains) {
          const forming = smooth((enter-g.wake)/.16);
          const leaving = smooth((exit-g.breakAt)/.16);
          const lit = smooth((reveal-.78*g.birth)/.22);
          const opacity = forming*(1-leaving)*lit*(1-core);
          if (opacity<.01) continue;
          // Only the loose grains move away from the circular path.
          const drift = (1-enter)**2 + exit**2 + .26*(1-reveal)**2;
          const size = dot*(1.13-.34*drift);
          ctx.globalAlpha = opacity;
          ctx.fillRect(g.along+drift*g.drift-size/2, g.across+drift*g.scatter-size/2, size, size);
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }
  return draw;
}

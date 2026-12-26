// MoyuPals · 2026-12-26. The three actors and their travelling props share one clock.
(function (root, create) {
  const api = create();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MoyuTroupe = api;
})(globalThis, function () {
  'use strict';

  const roster = 'r:c1,k1,d1';
  const members = ['clawd', 'dragon', 'cat'];
  function opening(config = {}) {
    // The roster menu changes the live cast. Start the next session with the three leads.
    return { ...config, mascot: roster, minis: [] };
  }

  // Beats use screen order, except for the fish delivery which always finishes at the cat.
  // Each beat supplies the time in ms and the pose of the sender, middle and receiver.
  const scenes = {
    bounce: {
      title: '彩球接力', duration: 4700,
      beats: [
        [0, 'squash', 'tilt', 'lookNod'],
        [420, 'wave', 'gaze', 'gaze'],
        [1240, 'happy', 'squash', 'wow'],
        [1490, 'gaze', 'wave', 'gaze'],
        [2300, 'wow', 'happy', 'squash'],
        [2550, 'gaze', 'tilt', 'spinHop'],
        [3730, 'squash', 'wow', 'wave'],
        [3990, 'happy', 'jiggle', 'happy'],
      ],
    },
    letter: {
      title: '纸飞机传信', duration: 5350,
      beats: [
        [0, 'write', 'lookNod', 'tilt'],
        [900, 'wave', 'gaze', 'gaze'],
        [2190, 'tilt', 'wow', 'letter'],
        [3060, 'gaze', 'gaze', 'wave'],
        [4090, 'pet', 'letter', 'happy'],
        [4800, 'happy', 'pet', 'happy'],
      ],
    },
    bubbles: {
      title: '泡泡大作战', duration: 5250,
      beats: [
        [0, 'tilt', 'squash', 'tilt'],
        [550, 'gaze', 'wow', 'gaze'],
        [1430, 'wave', 'jiggle', 'wow'],
        [2140, 'wow', 'gaze', 'wave'],
        [2940, 'spinHop', 'squash', 'spinHop'],
        [3630, 'happy', 'spinHop', 'happy'],
        [4350, 'jiggle', 'happy', 'jiggle'],
      ],
    },
    fish: {
      title: '小鱼快递', duration: 5400,
      beats: [
        [0, 'carry', 'tilt', 'gaze'],
        [780, 'wave', 'gaze', 'wow'],
        [1730, 'happy', 'tilt', 'gaze'],
        [2280, 'gaze', 'wave', 'wow'],
        [3330, 'lookNod', 'happy', 'eatFish'],
        [4580, 'happy', 'jiggle', 'pet'],
      ],
    },
    band: {
      title: '迷你乐队', duration: 5800,
      beats: [
        [0, 'salute', 'lookNod', 'tilt'],
        [600, 'cheerSticks', 'gaze', 'lookNod'],
        [1350, 'jiggle', 'rickroll', 'wave'],
        [2160, 'cheerSticks', 'rickroll', 'spinHop'],
        [3100, 'spinHop', 'rickroll', 'cheerSticks'],
        [4070, 'cheerSticks', 'jiggle', 'cheerSticks'],
        [5100, 'salute', 'salute', 'salute'],
      ],
    },
    fireworks: {
      title: '烟花庆功会', duration: 5700,
      beats: [
        [0, 'slashTeam', 'tilt', 'lookNod'],
        [650, 'gaze', 'squash', 'gaze'],
        [1150, 'wow', 'wave', 'wow'],
        [1970, 'wave', 'gaze', 'jiggle'],
        [2800, 'jiggle', 'wow', 'wave'],
        [3700, 'gaze', 'wave', 'gaze'],
        [4460, 'cheerSticks', 'spinHop', 'cheerSticks'],
      ],
    },
  };
  const titles = Object.fromEntries(Object.entries(scenes).map(([key, s]) => [key, s.title]));
  const inks = ['#fb6388', '#ffaa39', '#9574f3', '#24bda9', '#549dff'];
  const art = {
    ball: ['..ddd..','.dwwcd.','dwwcccd','dwcccbd','dcccbbd','.dbbbd.','..ddd..'],
    plane: ['..........dd','.......dddwD','....dddwwwD.','.dddwwwwbD..','dwwwwbbbD...','.dddcbwD....','....dbD.....','....dD......'],
    fish: ['....bbb....','d..bcccb...','cdccccccbd.','bccwwwccDcd','cdcccccccd.','d..bccb.d..','....bb.....'],
    heart: ['.dd.dd.','dwwdccd','dwccccd','dcccccd','.dcccd.','..dcd..','...d...'],
    note: ['...ddd','...dcd','...dcc','...d..','..cd..','.ccd..','dccd..','dcc...'],
    star: ['...c...','..cwc..','cccwccc','.cwwwc.','..cwc..','..c.c..'],
    bubble: ['..cccc..','.cww..c.','cw.....c','c......c','c......c','c.....wc','.c..wwc.','..cccc..'],
  };
  const { round, min, max, PI, sin, cos } = Math;
  const pixel = (ctx, x, y, color, size = 2) => {
    ctx.fillStyle = color;
    ctx.fillRect(round(x / 2) * 2, round(y / 2) * 2, size, size);
  };
  function stamp(ctx, name, x, y, color, flip = false) {
    const palette = { c: color, w: '#fff9df', d: '#524870', b: '#78c8ef', D: '#353052' };
    const lines = art[name];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (let j = 0; j < line.length; j++) {
        const ink = palette[line[j]];
        if (ink) pixel(ctx, x + (flip ? -1 : 1) * (2*j - line.length), y + 2*i - lines.length, ink);
      }
    }
  }
  function burst(ctx, x, y, f, color, radius, rays = 10) {
    if (f < 0 || f >= 1) return;
    const r = radius * (1 - (1-f)**3);
    for (let i = 0; i < rays; i++) {
      if (f > .72 && i % 2) continue;
      const direction = 2 * PI * i / rays + .25;
      const dx = cos(direction) * r, dy = sin(direction) * r;
      pixel(ctx, x + dx, y + dy + 15*f*f, color, f < .5 ? 4 : 2);
      if (f < .6) pixel(ctx, x + dx*.69, y + dy*.69, '#ffd270');
    }
  }

  // Object positions use the actors' live centres so resize and DPI changes preserve contact.
  function paint(ctx, scene, ms, xs, floorY) {
    const [a, b, c] = xs;
    const lift = height => floorY - height;
    function pass(kind, x0, x1, begin, end, height, color) {
      const phase = (ms-begin)/(end-begin);
      if (phase < 0 || phase > 1) return;
      const at = f => [x0 + (x1-x0)*f, lift(36 + height * 4*f*(1-f))];
      for (let i = 1; i <= 4; i++) {
        if (phase > i*.035) pixel(ctx, ...at(phase-i*.035), i % 2 ? color : '#ffd281');
      }
      stamp(ctx, kind, ...at(phase), color, x1 < x0);
    }
    if (scene === 'bounce') {
      if (ms < 420) stamp(ctx, 'ball', a, lift(38), inks[0]);
      pass('ball', a, b, 420, 1240, 37, inks[0]);
      pass('ball', b, c, 1490, 2300, 54, inks[1]);
      pass('ball', c, a, 2550, 3730, 71, inks[2]);
      for (const [start,x] of [[1240,b],[2300,c],[3730,a]]) burst(ctx,x,lift(37),(ms-start)/420,'#fa8d4c',15);
    } else if (scene === 'letter') {
      pass('plane', a, c, 900, 2190, 59, '#92d7ff');
      pass('heart', c, b, 3060, 4090, 49, inks[0]);
      if (ms >= 4090) for (const x of xs) stamp(ctx,'heart',x,lift(48+(ms-4090)*.021),inks[0]);
    } else if (scene === 'fish') {
      if (ms < 780) stamp(ctx,'fish',a,lift(40),inks[1],a>b);
      pass('fish',a,b,780,1730,43,inks[1]);
      if (ms >= 1730 && ms < 2280) stamp(ctx,'fish',b,lift(42),inks[1],b>c);
      pass('fish',b,c,2280,3330,61,inks[1]);
      burst(ctx,c,lift(40),(ms-3330)/630,inks[1],20);
      if (ms >= 4580) stamp(ctx,'heart',c,lift(48+(ms-4580)*.04),inks[0]);
    } else if (scene === 'bubbles') {
      const targets = [a,c,a,c,b,b];
      targets.forEach((x,i) => {
        const time = ms - 440 - 525*i;
        const f = time / 1010, color = inks[(i+3)%inks.length];
        if (f >= 0 && f < 1) {
          stamp(ctx,'bubble',b+(x-b)*f+sin(f*PI*3)*6,lift(38+sin(f*PI)*34+5*f),color);
        } else burst(ctx,x,lift(43),(time-1010)/460,color,16,7);
      });
    } else if (scene === 'band') {
      for (let i = 0; i < 14; i++) {
        const f = (ms-540-i*320)/1160;
        if (f < 0 || f >= 1) continue;
        const x = xs[i%3] + 12*sin(i+f*PI*2);
        stamp(ctx,'note',x,lift(42+55*f),inks[i%5]);
      }
    } else if (scene === 'fireworks') {
      [b,a,c,(a+b)/2,(b+c)/2,b].forEach((x,i) => {
        const start = [650,1540,2390,3290,3650,4290][i];
        const f = (ms-start)/550, color = inks[i%5], rise = 52 + i%3 * 7;
        if (f >= 0 && f < 1) {
          const y = lift(37 + rise*(1-(1-f)**2));
          pixel(ctx,x,y+9,'#ffc55b',3);
          stamp(ctx,'star',x,y,color);
        } else burst(ctx,x,lift(37+rise),(ms-start-550)/880,color,24+4*(i%3),14);
      });
    }
  }
  function plan(key, actors) {
    if (!Object.hasOwn(scenes,key)) return null;
    const order = key === 'fish' ? members : members.slice().sort((a,b)=>actors[a]?.x-actors[b]?.x);
    if (!order.every(id => actors[id])) return null;
    return { ...scenes[key], key, order, index: -1 };
  }

  return { roster, members, opening, plan, paint, titles };
});

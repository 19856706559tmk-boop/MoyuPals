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
    rope: {
      title:'一起跳长绳', duration:6500, gap:99,
      beats:[
        [0,'walk','tilt','walk'], [750,'salute','squash','salute'],
        [1200,'wave','wow','wave'], [1890,'lookNod','squash','lookNod'],
        [2300,'wave','happy','wave'], [2990,'lookNod','squash','lookNod'],
        [3400,'wave','wow','wave'], [4090,'lookNod','squash','lookNod'],
        [4500,'wave','happy','wave'], [5230,'cheerSticks','salute','cheerSticks'],
        [5750,'walk','happy','walk'],
      ],
    },
    rain: {
      title:'挤一把小伞',duration:6900,gap:49,
      beats:[
        [0,'gaze','lookNod','tilt'], [800,'wow','salute','wow'],
        [1300,'walk','wave','walk'], [2300,'pet','happy','tilt'],
        [3380,'lookNod','jiggle','lookNod'], [4450,'gaze','wow','gaze'],
        [5300,'happy','wave','happy'],[6140,'walk','salute','walk'],
      ],
    },
    garden: {
      title:'合种向日葵',duration:7100,gap:93,
      beats:[
        [0,'walk','tilt','walk'],[800,'wave','gaze','salute'],
        [1560,'lookNod','squash','gaze'],[2360,'plant','tilt','wave'],
        [3630,'gaze','wow','gaze'],[4690,'happy','lookNod','wave'],
        [5440,'jiggle','happy','jiggle'],[6400,'walk','salute','walk'],
      ],
    },
    photo: {
      title:'倒数拍合照',duration:6700,gap:54,
      beats:[
        [0,'walk','salute','walk'], [810,'tilt','lookNod','gaze'],
        [1500,'gaze','tilt','lookNod'],[2230,'lookNod','gaze','tilt'],
        [2860,'wave','happy','salute'],[3640,'wow','wow','wow'],
        [4310,'tilt','gaze','tilt'],[5150,'happy','jiggle','happy'],
        [5980,'walk','wave','walk'],
      ],
    },
    domino: {
      title:'多米诺接力',duration:6400,gap:113,
      beats:[
        [0,'walk','gaze','walk'],[820,'tilt','lookNod','gaze'],
        [1640,'wave','wow','tilt'],[2610,'gaze','squash','gaze'],
        [3020,'lookNod','wave','wow'],[4140,'gaze','gaze','squash'],
        [4620,'happy','happy','wave'],[5110,'wave','jiggle','happy'],
        [5690,'walk','salute','walk'],
      ],
    },
    kite: {
      title:'一起放风筝',duration:6900,gap:98,
      beats:[
        [0,'walk','tilt','walk'],[780,'wave','gaze','salute'],
        [1600,'gaze','wave','lookNod'],[2620,'lookNod','gaze','wave'],
        [3630,'wow','squash','wow'],[4300,'salute','wow','salute'],
        [5160,'happy','wave','happy'],[6180,'walk','lookNod','walk'],
      ],
    },
  };
  const duets = {
    shuttle: {
      title:'羽毛球对打',duration:5450,
      beats:[[0,'tilt','salute'],[620,'wave','gaze'],[1410,'gaze','squash'],
        [1700,'lookNod','wave'],[2490,'squash','gaze'],[2780,'wave','wow'],
        [3570,'gaze','squash'],[3860,'wow','wave'],[4680,'flat','happy'],[5110,'pet','salute']],
    },
    tug: {
      title:'拔河较劲',duration:5550,
      beats:[[0,'salute','salute'],[780,'squash','squash'],[1450,'angry','wow'],
        [2280,'wow','angry'],[3020,'angry','angry'],[3930,'flat','flat'],
        [4550,'tilt','tilt'],[4940,'happy','happy']],
    },
    five: {
      title:'默契击掌',duration:4900,
      beats:[[0,'tilt','lookNod'],[690,'walk','walk'],[1510,'squash','squash'],
        [1850,'wave','wave'],[2370,'happy','happy'],[2960,'wave','wave'],
        [3550,'pet','pet'],[4120,'walk','walk']],
    },
    duel: {
      title:'石头剪刀布',duration:5800,
      beats:[[0,'salute','tilt'],[700,'squash','squash'],[1200,'wave','wave'],
        [1940,'lookNod','lookNod'],[2630,'squash','squash'],[3070,'wave','wave'],
        [3890,'happy','wow'],[4850,'pet','happy']],
    },
    snack: {
      title:'点心分一半',duration:5600,
      beats:[[0,'tilt','gaze'],[790,'wave','wow'],[1770,'lookNod','wave'],
        [2630,'eat','eat'],[3550,'happy','happy'],[4280,'nightSip','nightSip'],
        [5110,'lookNod','lookNod']],
    },
    magicHat: {
      title:'礼帽变兔子',duration:6100,
      beats:[[0,'salute','tilt'],[820,'wave','gaze'],[1730,'jiggle','wow'],
        [2420,'worry','lookNod'],[3190,'wave','wow'],[3960,'happy','wave'],
        [4920,'salute','cheerSticks'],[5580,'happy','happy']],
    },
  };
  const titles = Object.fromEntries(Object.entries(scenes).map(([key, s]) => [key, s.title]));
  const duetTitles = Object.fromEntries(Object.entries(duets).map(([key,s])=>[key,s.title]));
  // Shuffle each family separately. Manual play also counts as seeing a show.
  function rotation(keys, random=Math.random) {
    let left=keys.slice(), last;
    function seen(key) { left=left.filter(k=>k!==key); last=key; }
    function take() {
      if (!left.length) left=keys.slice();
      const pool=left.length>1 ? left.filter(k=>k!==last) : left;
      const key=pool[Math.floor(random()*pool.length)];
      seen(key);
      return key;
    }
    return {take,seen};
  }
  const inks = ['#fb6388', '#ffaa39', '#9574f3', '#24bda9', '#549dff'];
  const art = {
    ball: ['..ddd..','.dwwcd.','dwwcccd','dwcccbd','dcccbbd','.dbbbd.','..ddd..'],
    plane: ['..........dd','.......dddwD','....dddwwwD.','.dddwwwwbD..','dwwwwbbbD...','.dddcbwD....','....dbD.....','....dD......'],
    fish: ['....bbb....','d..bcccb...','cdccccccbd.','bccwwwccDcd','cdcccccccd.','d..bccb.d..','....bb.....'],
    heart: ['.dd.dd.','dwwdccd','dwccccd','dcccccd','.dcccd.','..dcd..','...d...'],
    note: ['...ddd','...dcd','...dcc','...d..','..cd..','.ccd..','dccd..','dcc...'],
    star: ['...c...','..cwc..','cccwccc','.cwwwc.','..cwc..','..c.c..'],
    bubble: ['..cccc..','.cww..c.','cw.....c','c......c','c......c','c.....wc','.c..wwc.','..cccc..'],
    cloud: ['....dddd....','...dwwwwd...','.ddwwwwwwdd.','dwwwwwwwwwwd','dbbbbbbbbbbd','.dddddddddd.'],
    sun: ['....c....','.c.....c.','...ccc...','..cwwwc..','c.cwwwc.c','..ccccc..','...ccc...','.c.....c.','....c....'],
    bloom: ['..cc.cc..','.ccccccc.','cc.ddd.cc','ccddwddcc','.cdddddc.','ccdddddcc','cc.ddd.cc','.ccccccc.','..cc.cc..'],
    leaf: ['...ccc.','..ccccc','.cccwcc','cccwcc.','ccccc..','ccc....'],
    camera: ['...ddd....dd..','..dwwwd..dccd.','dddddddddddddd','dcccddddddccwd','dccddbbbbddccd','dccdbwwbbbdccd','dccdbbbDbbdccd','dccddbbbbddccd','dcccddddddcccd','dddddddddddddd'],
    kite: ['.....d.....','....dcd....','...dcccd...','..dwwdccd..','.dwwwdwwwd.','ddddddddddd','.dbbbdwwcd.','..dbbdwcd..','..dbbdwcd..','...dbdcd...','....ddd....','.....d.....'],
    shuttle:['d.d.d.d','wdwdwdw','dwwwwwd','.wdwdw.','.dwwwd.','..ddd..','..ccc..','..ddd..'],
    racket:['..cc..','.cwwc.','cwwwwc','cwddwc','cwwwwc','.cwwc.','..cc..','..dd..','..dd..','..dd..'],
    glove:['..d.d.d..','..dcdcd.d','d.dcdcdcd','dcccccccd','dcccccccd','.dcccccd.','..ddddd..','..dwwwd..'],
    hat:['dddddddddddd','dccccccccccd','.dddddddddd.','..dDDDDDDd..','..dccccccd..','..dDDDDDDd..','...dddddd...'],
    rabbit:['.dd....dd.','dwwd..dwwd','dwcd..dcwd','dwcd..dcwd','.dwwddwwd.','dwwwwwwwwd','dwDwwwwDwd','dwwwwccwwd','.dwwwwwwd.','..dddddd..'],
    toast:['..dddddd..','.dwwwwwwd.','dwwccccwwd','dwccccccwd','.dccccccd.','.dwwccwwd.','.dwwwwwwd.','.dddddddd.'],
    rock:['..dddd..','.dccccd.','dwwccccd','dwcccccd','dccccccd','.dddddd.'],
    paper:['.dddddd.','.dwwwwd.','.dwccwd.','.dwwwwd.','.dwccwd.','.dwwwwd.','.dddddd.'],
    scissors:['d.....d.','wd...dw.','.wd.dw..','..dwd...','...d....','.cc.cc..','c.d.d.c.','.cc.cc..'],
    3:['cccc','...c','.ccc','...c','cccc'],
    2:['cccc','...c','cccc','c...','cccc'],
    1:['..c.','.cc.','..c.','..c.','.ccc'],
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

  const unit = n => max(0,min(1,n));
  function ease(n) {const t=unit(n);return t*t*(3-2*t);}
  function hop(ms,start,duration,height) {
    const t=unit((ms-start)/duration);
    return 4*t*(1-t)*height;
  }
  function line(ctx,x,y,endX,endY,color,size=2) {
    const steps=max(1,Math.ceil(max(Math.abs(endX-x),Math.abs(endY-y))/2));
    for (let k=0;k<=steps;k++) pixel(ctx,x+(endX-x)*k/steps,y+(endY-y)*k/steps,color,size);
  }
  const palette={clawd:'#dd7958',cat:'#a688eb',dragon:'#dce6fb',whale:'#68a5ea'};
  // Movement stays relative to the actors' ground positions. No layout edits
  // are needed and interruption always leaves the original coordinates intact.
  function motion(plan,ms,xs,width) {
    const key=plan.key, n=xs.length, mid=(xs[0]+xs[n-1])/2;
    const gap=min(plan.gap||0,(width-96)/2);
    const center=min(width-48-gap,max(48+gap,mid));
    const together=ease((ms-(key==='rain'?1180:0))/(key==='rain'?1050:790))*
      ease((plan.duration-ms)/760);
    const reach=ease((ms-650)/920)*ease((plan.duration-ms)/840);
    return xs.map((x,i)=>{
      let dx=gap?(center+(i-1)*gap-x)*together:0, y=0, tilt=0;
      const dir=i===0?1:-1;
      if (key==='rope') {
        for (let j=0;j<4;j++) {
          const start=1150+j*1100;
          if (i===1) y-=hop(ms,start,760,37+j*4);
          else tilt+=dir*6*hop(ms,start,740,1);
        }
      } else if(key==='domino') {
        y-=hop(ms,[1520,2650,4170][i],700,21+5*i);
      } else if(key==='photo'){
        tilt=(1-i)*8*together;
        y-=hop(ms,3070,500,10);
      } else if(key==='rain'){
        if(i!==1)tilt=dir*5*together;
        y-=hop(ms,4800+200*i,660,15);
      } else if(key==='kite'){
        tilt=sin(ms/360+i*.5)*6*together;
        y-=hop(ms,3850+i*220,680,16);
      } else if(key==='garden'){
        y-=hop(ms,4640+i*230,680,17);
      } else if(key==='five'){
        if(!plan.split) dx=dir*max(0,(xs[1]-xs[0]-53)/2)*reach;
        y-=hop(ms,1730,740,24)+hop(ms,2870,740,30);
        tilt=dir*reach*7;
      } else if(key==='tug'){
        const pull=sin((ms-880)/280)*ease((ms-800)/400)*ease((4000-ms)/270);
        dx=11*pull-dir*hop(ms,3810,1300,13);
        tilt=-dir*reach*8+pull*6;
      } else if(key==='shuttle'){
        for(let j=i;j<4;j+=2)y-=hop(ms,410+j*1080,550,14+j*3);
      } else if(key==='duel') {
        y-=hop(ms,1000,410,11)+hop(ms,2890,440,15);
      } else if(key==='magicHat'&&i===1)y-=hop(ms,3330,700,26);
      else if(key==='snack')tilt=dir*reach*5;
      return {x:min(width-32,max(32,x+dx)),y,tilt};
    });
  }

  // Object positions use the actors' live centres so resize and DPI changes preserve contact.
  function paint(ctx, scene, ms, xs, floorY, plan={}) {
    const [a, b, c] = xs;
    const center=(a+b)/2;
    const lift = height => floorY - height;
    const ys=plan.offsets?.map(o=>o.y) || [0,0,0];
    const actors=plan.order||members;
    const raised=plan.split ? 50 : 0;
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
    } else if (scene==='rope') {
      if (ms<730) return;
      if (ms<5320) {
        const wave=cos((ms-1530)*2*PI/1100);
        const left=a+18,right=c-18;
        for(let x=left;x<=right;x+=2) {
          const t=(x-left)/max(1,right-left);
          const h=17+(1-wave)*5+(29-43*wave)*4*t*(1-t);
          pixel(ctx,x,lift(h),Math.floor(x/10)%2?'#f07567':'#ffd45e',3);
        }
        for(const x of [left,right])pixel(ctx,x-2,lift(20+(1-wave)*5),'#7951a3',7);
      } else {
        for (const [i,x] of xs.entries())burst(ctx,x,lift(57),(ms-5320-i*150)/710,inks[i],21);
      }
    } else if (scene==='rain') {
      const cx=(a+c)/2;
      if(ms<4670){
        for(let k=0;k<4;k++)stamp(ctx,'cloud',cx-54+k*36+5*sin(ms/490+k),lift(112+4*(k%2)),'#9889de');
        for(let j=0;j<21;j++){
          const t=((ms+83*j)%650)/650;
          const x=cx-86+(j*41)%176-6*t;
          const h=104-100*t;
          if(ms>360 && (ms<1280 || Math.abs(x-cx)>76 || h>77-(x-cx)**2/280))
            line(ctx,x,lift(h),x-2,lift(h-5),'#67bdf8');
        }
      }
      if(ms>1130&&ms<5040){
        const span=round(81*min(ease((ms-1130)/370),ease((5040-ms)/350)));
        line(ctx,cx,lift(75),cx,lift(36),'#df985e',3);
        for(let x=-span;x<=span;x+=2) {
          const y=lift(78-x*x/288);
          const edge=lift(53+3*cos(x*PI/20));
          const ink=Math.floor((x+82)/26)%2?'#ff9474':'#ffcf6a';
          ctx.fillStyle=ink;
          ctx.fillRect(round(cx+x),round(y),2,max(2,round(edge-y)));
          pixel(ctx,cx+x,y,'#713f63');
        }
        stamp(ctx,'star',cx,lift(81),'#fff09b');
      }
      if(ms>=4520){
        const reveal=ease((ms-4520)/1050);
        for(let j=0;j<5;j++)for(let t=0;t<=PI*reveal;t+=.022)
          pixel(ctx,cx-(80-5*j)*cos(t),lift(42+(63-4*j)*sin(t)),['#ed627d','#ffbb49','#6ddda7','#63bcf3','#ab87ef'][j],4);
      }
    } else if (scene==='garden') {
      const bed=(a+b)/2;
      if(ms>=690 && ms<6540){
        ctx.fillStyle='#ab6448';ctx.fillRect(round(bed)-10,lift(13),20,12);
        ctx.fillStyle='#e99563';ctx.fillRect(round(bed)-13,lift(16),26,6);
        const grow=ease((ms-2440)/2280), top=lift(17+55*grow);
        line(ctx,bed,lift(16),bed,top,'#319651',4);
        if(grow>.3)stamp(ctx,'leaf',bed-6,top+11,'#4ec275',true);
        if(grow>.55)stamp(ctx,'leaf',bed+9,top+19,'#57c879');
        if(grow>.83)stamp(ctx,'bloom',bed+1,top-4,'#ffbc28');
        if(ms<3100) {
          for(let i=0;i<5;i++) {
            const p=(ms-800-315*i)/720;
            if(p>=0&&p<1)pixel(ctx,a+17+(bed-a-17)*p,lift(29-13*p+95*p*(1-p)),'#57b5ff',4);
          }
        }
        stamp(ctx,'sun',c-12-80*ease((ms-1600)/2200),lift(78+14*sin(ms/2100)),'#ffbd38');
        if(ms>4690)for(const [j,x] of xs.entries())stamp(ctx,'heart',x,lift(48+22*ease((ms-4690-j*250)/950)),inks[0]);
      }
    } else if (scene==='photo') {
      const cx=(a+c)/2;
      if(ms<3550) {
        stamp(ctx,'camera',cx,lift(74),'#f3a35b');
        if(ms>580)stamp(ctx,3-min(2,Math.floor((ms-580)/940)),cx,lift(101),'#ffb33e');
      } else if(ms<4150) {
        burst(ctx,cx,lift(76),(ms-3550)/600,'#f8c849',51,18);
        stamp(ctx,'star',cx,lift(76),'#fff5ae');
      } else if(ms<6360){
        const y=round(lift(60+35*ease((ms-4150)/840)));
        ctx.fillStyle='#514560';ctx.fillRect(round(cx)-40,y-21,80,46);
        ctx.fillStyle='#fff9ea';ctx.fillRect(round(cx)-38,y-19,76,42);
        ctx.fillStyle='#6282af';ctx.fillRect(round(cx)-34,y-15,68,30);
        for(const [i,id] of actors.entries()){
          const x=round(cx)+(i-1)*21;
          ctx.fillStyle=palette[id];ctx.fillRect(x-8,y-4,16,12);
          for(const dx of [-6,4]){
            ctx.fillRect(x+dx,y+7,3,4);
            if(id!=='clawd')ctx.fillRect(x+dx,y-8,3,6);
            else ctx.fillRect(x+(dx<0?-10:8),y+1,3,4);
          }
          ctx.fillStyle='#382c49';ctx.fillRect(x-5,y,2,3);ctx.fillRect(x+3,y,2,3);
        }
        stamp(ctx,'heart',cx+37,y-18+sin(ms/250)*3,inks[0]);
      }
    } else if(scene==='domino'){
      const row=(x0,x1,t0,span,color)=>{
        const n=max(3,Math.floor((x1-x0)/12));
        for(let i=0;i<n;i++){
          const f=unit((ms-t0-span*i/n)/390),angle=f*PI*.44;
          const x=x0+(x1-x0-11)*i/(n-1),y=lift(5);
          line(ctx,x,y,x+16*sin(angle),y-16*cos(angle),color,5);
          pixel(ctx,x+1+13*sin(angle),y+1-13*cos(angle),'#fff9d7',2);
        }
      };
      if(ms>=800&&ms<=5560) {
        row(a+24,b-24,1540,1130,inks[4]);row(b+24,c-24,3030,1150,inks[0]);
        for(let i=0;i<3;i++)burst(ctx,xs[i],lift(57),(ms-[1540,2690,4220][i])/620,inks[i],17);
      }
    } else if(scene==='kite'){
      const p=ease((ms-690)/1560), t=unit((ms-690)/5250);
      const x=a+(c-a)*(.5-.44*cos(2*PI*t)),y=lift(46+64*p+10*sin(5*PI*t));
      const holder=ms<2600?a:ms<4000?c:b;
      if(ms>=610&&ms<=6270){
        const h=lift(31)-hop(ms,3850+xs.indexOf(holder)*220,680,16);
        line(ctx,holder,h,x,y+9,'#b29993');
        let lastX=x,lastY=y+10;
        for(let i=1;i<=5;i++){
          const nx=x+11*sin(ms/240-i*.75),ny=y+10+6*i;
          line(ctx,lastX,lastY,nx,ny,inks[i%5],3);lastX=nx;lastY=ny;
        }
        stamp(ctx,'kite',x,y,'#f76377');
      }
    } else if(scene==='shuttle'){
      for(const [i,x] of xs.entries())stamp(ctx,'racket',x+(i?-18:18),lift(33)+ys[i],'#fd9360');
      for(let i=0;i<4;i++){
        const f=(ms-620-1080*i)/1020;
        if(f<0||f>1)continue;
        const from=i%2?b-20:a+20, to=i%2?a+20:b-20;
        const h=43+4*f*(1-f)*(41+raised*.54+6*i);
        stamp(ctx,'shuttle',from+(to-from)*f,lift(h),'#fac341',!!(i%2));
      }
      burst(ctx,a,lift(44),(ms-4710)/650,inks[1],21);
    } else if(scene==='tug'){
      if(ms>480&&ms<3960){
        const h=lift(15+raised*1.8);
        for(const [i,x] of xs.entries())if(raised)line(ctx,x+18*(i?-1:1),lift(18),x,h,'#b1783c',3);
        line(ctx,a+(raised?0:17),h,b-(raised?0:17),h,'#ca8644',4);
        const x=center+12*sin((ms-880)/280);
        for(let i=0;i<6;i++)line(ctx,x+2*i,h,x+2*i,h-14+i*2,'#f85468');
      }
      burst(ctx,center,lift(36+raised),(ms-3940)/660,'#f9bf44',21);
      if(ms>4580)for(const x of xs)stamp(ctx,'heart',x,lift(48+10*ease((ms-4580)/580)),inks[0]);
    } else if(scene==='five'){
      for(const start of [1710,2850]){
        const f=(ms-start)/1010;
        if(f<0||f>=1)continue;
        const u=sin(PI*f),y=lift(36+24*u+raised*.9);
        stamp(ctx,'glove',a+(center-a-6)*u,y,palette[actors[0]]);
        stamp(ctx,'glove',b-(b-center-6)*u,y,palette[actors[1]],true);
        burst(ctx,center,y-12,(f-.46)*2.1,'#ffac3e',20,8);
      }
      if(ms>3500&&ms<4300)stamp(ctx,'heart',center,lift(59+raised),inks[0]);
    } else if(scene==='duel'){
      if(ms>660&&ms<2960) {
        const n=3-min(2,Math.floor((ms-660)/760));
        for(const x of xs)stamp(ctx,n,x,lift(59),'#f6ad37');
      }
      if(ms>=3000&&ms<4980) {
        const hands=['rock','scissors','paper'],winner=plan.winner||0;
        for(let i=0;i<2;i++)stamp(ctx,hands[((plan.hand||0)+(i===winner?0:1))%3],xs[i],lift(62),'#ffb442');
        burst(ctx,xs[winner],lift(81),(ms-3830)/780,inks[1],19);
      }
    } else if(scene==='snack'){
      const top=lift(67+raised*.8);
      if(ms>310&&ms<1600)stamp(ctx,'toast',center,top,'#f49a64');
      if(ms>=1600 && ms<3300){
        const t=ease((ms-1600)/1540);
        for(const [i,x] of xs.entries()){
          const px=center+(x-center)*t;
          const py=top+(lift(28)-top)*t-25*sin(t*PI);
          const slice=art.toast;
          for(let j=0;j<slice.length;j++) for(let k=0;k<5;k++){
            const ch=slice[j][k+5*i];
            if(ch!=='.')pixel(ctx,px+2*k-10+10*i,py+2*j-8,ch==='d'?'#524870':ch==='w'?'#fff9df':'#f49a64');
          }
        }
      }
      if(ms>3450) for(const x of xs)stamp(ctx,'heart',x,lift(42+24*ease((ms-3450)/980)),inks[0]);
    } else if(scene==='magicHat'){
      const h=lift(54+raised*.9);
      if(ms>570&&ms<5440){
        if(ms>=3170)stamp(ctx,'rabbit',center,h-8-19*ease((ms-3170)/450)-hop(ms,3680,760,13),'#ee9eb4');
        stamp(ctx,'hat',center,h,'#ad70d4');
        if(ms<3130)stamp(ctx,'star',center+27*cos(ms/260),h-20+9*sin(ms/260),'#ffc857');
        for(let i=0;i<2;i++)burst(ctx,center+(i?18:-18),h-16,(ms-3210-i*120)/900,inks[i],19,8);
      }
    }
  }
  function plan(key, actors, participants, random=Math.random) {
    const duo=Object.hasOwn(duets,key);
    if (!duo && !Object.hasOwn(scenes,key)) return null;
    const cast=duo ? (participants || Object.keys(actors)).slice(0,2) : members;
    if (cast.length!==(duo?2:3) || new Set(cast).size!==cast.length) return null;
    const order = key === 'fish' ? members : cast.slice().sort((a,b)=>actors[a]?.x-actors[b]?.x);
    if (!order.every(id => actors[id])) return null;
    const show={ ...(duo?duets:scenes)[key], key, order, index: -1,duo };
    if(duo){
      show.split=Object.values(actors).some(p=>p.x>actors[order[0]].x&&p.x<actors[order[1]].x);
      if (key==='duel') {
        show.winner=random()<.5?0:1;
        show.hand=Math.floor(random()*3);
        if (show.winner)show.beats=show.beats.map(([t,x,y])=>[t,y,x]);
      }
    }
    return show;
  }

  return { roster, members, opening, plan, motion, paint, titles, duetTitles, rotation };
});

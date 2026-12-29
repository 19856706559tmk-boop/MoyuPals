// MoyuPals · 2026-12-26. The three actors and their travelling props share one clock.
(function (root, create) {
  const api = create(typeof module==='object' && module.exports?require('./bodies.js'):root.MoyuBodies);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MoyuTroupe = api;
})(globalThis, function (bodies) {
  'use strict';

  const roster = 'r:c1,k1,d1';
  const members = ['clawd', 'dragon', 'cat'];
  // Height to the bottom of a detached task label, in logical pixels.
  // The scene renderer and the geometry regression sweep share this table.
  const propTops={fireworks:155,kite:141,letter:111,bounce:122,fish:112,
    rain:133,photo:141,rope:116,garden:116,band:114,domino:93,bubbles:94,
    rail:126,glow:139,feast:119,snooze:113,tide:101,yarn:92,
    relay:108,volley:150,snow:129,hurdles:105,butterfly:128};
  const labelLift=(key,playing)=>playing?propTops[key]||94:64;
  const extraRoom=count=>count===2?272:432;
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
      title:'拔河较劲',duration:5210,
      beats:[[0,'lookNod','lookNod'],[340,'squash','squash'],[810,'angry','wow'],
        [1510,'wow','angry'],[2340,'angry','squash'],[2770,'squash','angry'],
        [3080,'angry','angry'],[3490,'wow','wow'],[3740,'flat','flat'],
        [4210,'tilt','tilt'],[4630,'happy','happy']],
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
  // A character command, not another entry in the six-show shuffle.
  duets.catRub={title:'贴贴',duration:2550,beats:[
    [0,'tilt','lookNod'],[480,'catRub','catRub'],[1590,'happy','pet'],[2110,'lookNod','happy']
  ]};
  const groupTitles={
    yarn:'追着毛线球跑',glow:'围捕萤火虫',snooze:'哈欠会传染',
    rail:'搭一列小火车',tide:'一起踩浪花',feast:'分一块长蛋糕',
  };
  const small=id=>['cowboy','shades','wizard'].includes(id);
  // Resolve roles once. The poses, props and contact points share a timeline.
  function ensemble(key,actors,participants,random){
    const order=(participants||Object.keys(actors)).slice();
    const n=order.length;
    if(n<2||n>7||new Set(order).size!==n||!order.every(id=>actors[id]))return null;
    order.sort((a,b)=>actors[a].x-actors[b].x);
    const reverse=random()<.5, lead=Math.floor(random()*n);
    const interval=key==='snooze'?390:key==='yarn'?455:330;
    const span=interval*(n-1), duration=key==='yarn'?4600+span*2:key==='snooze'?5900+span:7600;
    const rank=order.map((id,i)=>reverse?n-1-i:i);
    const seed=order.map(()=>random()),beats=[];
    const beat=(at,part)=>beats.push([at,...order.map((id,i)=>typeof part==='string'?part:part(i,rank[i]))]);
    beat(0,'walk');
    if(key==='yarn'){
      beat(850,'tilt');
      for(let j=0;j<n;j++)beat(1140+interval*j,(i,r)=>r===j?'squash':r===j-1?'wow':'gaze');
      for(let j=0;j<n;j++)beat(2150+span+interval*j,(i,r)=>n-1-r===j?'wave':r===n-j?'happy':'gaze');
      beat(duration-1720,i=>i===lead?'pet':'happy');
    }else if(key==='snooze'){
      for(let j=0;j<n;j++)beat(940+interval*j,(i,r)=>r<j?'sleep':r===j?'yawn':'tilt');
      beat(1760+span,'sleep');
      beat(3700+span,i=>i===lead?'wow':'sleep');
      beat(4170+span,i=>i===lead?'happy':seed[i]<.5?'stretch':'wow');
      beat(4700+span,'lookNod');
    }else if(key==='glow'){
      beat(910,'gaze');
      for(let j=0;j<n;j++)beat(1310+j*interval,(i,r)=>r===j?'wave':r===j-1?'wow':'tilt');
      beat(3770,i=>i===lead?'carry':'gaze');
      beat(4680,i=>i===lead?'wow':'happy');
      beat(5620,'wave');
    }else if(key==='rail'){
      beat(990,(i,r)=>r===0?'salute':'tilt');
      for(let j=0;j<4;j++)beat(1660+j*1110,(i,r)=>r===0?'wave':(r+j)%3===0?'jiggle':'walk');
      beat(6030,'salute');
    }else if(key==='feast'){
      beat(920,'carry');beat(1860,i=>i===lead?'wow':'gaze');
      beat(2990,'squash');beat(3470,'wave');
      beat(4270,'eat');beat(5640,i=>i===lead?'pet':'happy');
    }else {
      beat(980,'balance');beat(1830,'wow');
      for(let j=0;j<4;j++)beat(2300+j*930,(i,r)=>(j+r)%2?'balance':'wave');
      beat(6140,'happy');
    }
    beat(duration-890,'walk');
    return {group:true,key,title:groupTitles[key],order,rank,lead,seed,span,interval,duration,beats,index:-1,reverse};
  }
  function groupMotion(p,t,xs,width){
    const {key,order,reverse,span,interval,rank,seed,duration}=p;
    const n=xs.length, sign=reverse?1:-1;
    const radius=order.map(id=>small(id)?16:26);
    const used=radius.reduce((a,b)=>a+2*b,0);
    const gap=min(key==='snooze'?3:key==='rail'?5:24,(width-used-80)/(n-1));
    const space=used+gap*(n-1);
    const together=ease(t/930)*ease((duration-t)/910);
    const phase=ease((t-920)/620)*ease((duration-t-880)/730);
    const railOffset=sign*(2*ease((t-1420)/4680)-1)*min(76,max(0,(width-space)/2-22));
    let start=(width-space)/2+(key==='rail'?railOffset:0);
    return xs.map((x,i)=>{
      const r=rank[i], s=seed[i], tiny=small(order[i]);
      const slot=start+radius[i];
      start+=2*radius[i]+gap;
      let y=0,tilt=0,dx=0;
      if(key==='yarn'){
        const a=hop(t,1130+r*interval,550,1), b=hop(t,2100+span+(n-1-r)*interval,640,1);
        y=-a*(25+s*14)-b*(31+s*9);tilt=sign*(a-b)*12;dx=sign*(b-a)*8;
      }else if(key==='glow'){
        const leap=hop(t,1200+r*interval,620,1);
        y=-leap*(19+19*s)-hop(t,4510+120*s,620,22);
        dx=7*sin(t/540+r*.54)*phase;
        tilt=(leap*11+sin(t/410+r)*4)*sign*phase;
      }else if(key==='snooze'){
        const sleeping=ease((t-920-r*interval)/700)*ease((4070+span-t)/320);
        tilt=(i%2?1:-1)*sleeping*(7+s*4);
        y=-sleeping*(1+sin(t/460+5*s))*1.5-hop(t,(i===p.lead?3580:4010)+span+100*s,570,20);
      }else if(key==='rail'){
        y=-phase*(12+Math.abs(sin(t/187-r*.49))*5);
        tilt=sign*phase*(4+sin(t/230-r*.74)*4);
      }else if(key==='tide'){
        const wave=t/395-r*.84;
        y=-phase*(28+17*sin(wave))-hop(t,3030+r*185,630,30);
        tilt=phase*13*cos(wave)*sign;dx=phase*9*sin(wave*.75);
      }else{
        y=-hop(t,1190+145*r,510,10)-hop(t,3310+35*r,660,tiny?15:23);
        tilt=sin(t/370+r)*4*phase;
      }
      return {x:x+(slot-x)*together+dx,y,tilt};
    });
  }
  function groupPaint(ctx,p,t,xs,floor){
    const {key,order,seed,rank,span,lead,reverse,duration}=p;
    if(t<930 || t>duration-910)return;
    const n=xs.length,sign=reverse?1:-1,front=reverse?n-1:0;
    const feet=i=>floor+p.offsets[i].y+(small(order[i])?5:0);
    const head=i=>feet(i)-(small(order[i])?28:46);
    const ink='#3d3865',gold='#ffbd4a',pink='#fb6388',foam='#ccf6ff';
    function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(round(x),round(y),round(w),round(h));}
    function path(phase){
      const progress=unit(phase)*(n-1),i=min(n-2,Math.floor(progress)),a=reverse?n-i-1:i;
      return xs[a]+(xs[a-sign]-xs[a])*(progress-i);
    }
    if(key==='yarn'){
      const back=t>span+1780;
      const travel=back?1-(t-2420-span)/span:(t-1400)/span;
      const x=path(travel),y=floor-10-3*Math.abs(sin(t/143));
      for(let j=0;j<34;j++){
        const xx=path(travel+(back?1:-1)*j*.014);
        pixel(ctx,xx,floor-5-4*sin(j*.7+t/140),j%2?pink:'#ff9f90');
      }
      if(t<duration-1610){
        stamp(ctx,'yarn',x,y,pink);
        for(let j=0;j<3;j++)pixel(ctx,x+6*sin(t/114+j*.43),y-6*cos(t/114+j*.43),'#fff1d2');
      }else burst(ctx,x,y-35,(t-duration+1610)/670,pink,25);
    }else if(key==='glow'){
      const catchX=path((t-1510)/span);
      const progress=ease((t-3490)/820);
      const x=catchX+(xs[lead]-catchX)*progress,y=floor-79-16*cos(t/195);
      if(t<4490){
        stamp(ctx,'bug',x,y,'#a5de44');
        for(let j=0;j<6;j++)pixel(ctx,x+12*sin(t/300+j),y+10*cos(t/300+j),gold);
      }
      for(let i=0;i<n;i++){
        const f=unit((t-4480)/1700),k=seed[i]*6+t/240;
        if(f<=0)continue;
        const px=x+(xs[i]-x)*ease(f*1.8)+sin(k)*15;
        const py=floor-67-47*f+13*cos(k);
        if(sin(k)>.06)stamp(ctx,'star',px,py,gold);
        else pixel(ctx,px,py,'#79cb52',5);
        burst(ctx,x,floor-72,(t-4490)/740,inks[i%5],25,5);
      }
    }else if(key==='snooze'){
      for(let i=0;i<n;i++){
        if(t<1330+rank[i]*p.interval||t>span+3990)continue;
        const f=(t/1360+seed[i])%1;
        rect(xs[i]-16,floor-7,32,6,'#8b83d7');
        rect(xs[i]-12,floor-9,24,3,'#c5cafa');
        stamp(ctx,'z',xs[i]+sin(f*5)*7,head(i)-24*f,ink);
      }
      if(t>3450+span)burst(ctx,xs[lead],head(lead)-14,(t-3600-span)/660,gold,23);
    }else if(key==='rail'){
      for(let i=0;i<n;i++){
        const x=xs[i],y=floor-13,h=small(order[i])?13:21;
        const color=inks[rank[i]%5];
        if(i)line(ctx,xs[i-1],y+1,x,y+1,ink,3);
        rect(x-h,y-6,h*2,12,ink);rect(x-h+2,y-4,h*2-4,8,color);
        rect(x-h+4,y-4,h*2-8,2,'#fff3b4');
        for(const k of [-1,1]){
          const wheel=x+k*(h-6);
          rect(wheel-4,y+4,9,9,ink);rect(wheel-2,y+6,5,5,foam);
          pixel(ctx,wheel+sin(t/110)*2,y+8+cos(t/110)*2,ink);
        }
      }
      const chimney=xs[front]+sign*(small(order[front])?21:29);
      rect(chimney-7,floor-26,15,17,ink);
      rect(chimney-5,floor-24,11,11,pink);
      rect(chimney-3,floor-21,6,5,gold);
      rect(chimney-4,floor-37,9,12,ink);rect(chimney-6,floor-40,13,6,pink);
      for(let j=0;j<4;j++){
        const f=(t/1550+j*.25)%1;
        stamp(ctx,'cloud',chimney-sign*f*42,floor-55-f*54,'#afdce3');
      }
    }else if(key==='tide'){
      for(let i=0;i<n;i++){
        const x=xs[i],y=min(floor-7,feet(i)-1),dy=sin(t/370+rank[i])*4;
        const half=small(order[i])?14:24;
        line(ctx,x-half,y+dy,x+half,y-dy,ink,5);
        line(ctx,x-half,y-2+dy,x+half,y-2-dy,inks[i%5],4);
        for(let j=0;j<9;j++){
          const f=(t/810+j*.125+seed[i])%1;
          pixel(ctx,x-half+f*half*2,y+5-9*sin(PI*f),j%2?foam:'#78c8ef',3);
        }
      }
      for(let x=xs[0]-22;x<xs[n-1]+24;x+=3){
        const y=floor-5-4*sin(x*.071+t/224);
        rect(x,y,3,floor-y+2,'#5e9cef');rect(x,y-2,3,3,foam);
      }
    }else if(key==='feast'){
      const lift=ease((t-1110)/860), split=ease((t-3770)/830);
      for(let i=0;i<n;i++){
        const x=xs[i], y=floor-63-15*lift+(small(order[i])?54:44)*split;
        const h=1-ease((t-4690-rank[i]*84)/644);
        if(h<=0){stamp(ctx,'heart',x,head(i)-5-17*sin((t-4700)/740),pink);continue;}
        const start=i?(xs[i-1]+x)/2:x-18,end=i<n-1?(xs[i+1]+x)/2:x+18;
        const left=start+(x-12-start)*split, w=end-start+(24-(end-start))*split;
        rect(left,y,w,15*h,ink);rect(left+1,y+1,w-2,11*h,'#ffad76');
        rect(left+1,y+5,w-2,3*h,'#fff6e1');rect(left,y-3,w,5*h,'#ff92b4');
        if(i===lead && t<3750){
          rect(x-2,y-19,5,16,'#7f85ff');
          if(t<3330)stamp(ctx,'star',x+sin(t/118)*2,y-24,gold);
          else burst(ctx,x,y-21,(t-3330)/490,gold,22);
        }else if(h>.45)stamp(ctx,'berry',x,y-9,'#f75c69');
      }
    }
  }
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
    yarn:['...dddd...','.ddccwwdd.','dccbdwcccd','ddccwccdbd','dcdccdcbcd','dccddcbccd','dbdccdcccd','dcccccdccd','.ddccbcdd.','...dddd...'],
    bug:['..d.d..','wwdddww','wccdccw','.dwwwd.','..dcd..','...d...'],
    z:['ddddd','...d.','..d..','.d...','ddddd'],
    berry:['...gg..','..g....','.ddddd.','dwwcccd','dwccccd','.dcccd.','..ddd..'],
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
    const palette = { c: color, w: '#fff9df', d:name==='z'?'#a79ac9':'#524870', b: '#78c8ef', D: '#353052',g:'#6cb780' };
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

  // Compute empty intervals once per performance. A prop owns its entire
  // path, including the area between the actors. Spectators stay put.
  function space(order,actors,{width=408,left=0,obstacle}){
    const crowd=Object.entries(actors).filter(([id,p])=>!order.includes(id)&&!p.outside&&!p.stackedOn)
      .map(([id,p])=>({x:p.x,r:p.busy?40:bodies.radius(id),height:p.height||bodies.height(id),busy:p.busy}));
    const blocked=crowd.map(p=>[p.x-p.r-4,p.x+p.r+4]);
    if(obstacle)blocked.push([obstacle.x-4,obstacle.x+obstacle.width+4]);
    blocked.sort((a,b)=>a[0]-b[0]);
    const lanes=[];
    let lo=max(0,left);
    for(const [stop,next] of [...blocked,[width,width]]){
      if(min(stop,width)>lo)lanes.push([lo,min(stop,width)]);
      lo=max(lo,next);
    }
    return {crowd,lanes};
  }
  function approach(from,to,crowd,headroom=120) {
    let takeoff=0;
    const jumps=from.map((x,i)=>{
      let height=0;
      for(const p of crowd)if((x-p.x)*(to[i]-p.x)<0){
        const clearance=p.busy?64:p.height;
        height=max(height,min(headroom,clearance+36));
        // Invert the parabolic lift to clear the label before moving
        // sideways, even when standing near the top of the screen.
        takeoff=max(takeoff,(1-Math.sqrt(max(0,1-clearance/max(1,height))))/2);
      }
      return height;
    });
    if(takeoff>=.5)return null;
    const travel=max(...to.map((x,i)=>Math.abs(x-from[i])));
    const enter=round(takeoff?max(950,min(1580,travel*6.2)):max(420,travel*6.8));
    return {from,to,jumps,takeoff,enter};
  }
  function stageTug(show,actors,random,stage={}) {
    const from=show.order.map(id=>actors[id].x);
    const {crowd,lanes}=space(show.order,actors,stage);
    let score=Infinity,to;
    for(const [start,end] of lanes){
      const lo=start+40,hi=end-40,gap=min(136,hi-lo);
      if(gap<68)continue;
      const a=min(hi-gap,max(lo,(from[0]+from[1]-gap)/2)),b=a+gap;
      const distance=Math.abs(a-from[0])+Math.abs(b-from[1])+(136-gap)*1.4;
      if(distance<score){score=distance;to=[a,b];}
    }
    const route=to && approach(from,to,crowd,stage.headroom);
    if(!route)return null;
    const {enter}=route;
    const first=random()<.5?-1:1;
    const leave=enter+show.duration;
    show.tug={...route,leave,first};
    show.beats=[[0,'walk','walk'],...show.beats.map(([t,a,b])=>[enter+t,...(first<0?[a,b]:[b,a])]),
      [leave,'walk','walk']];
    show.duration=leave+enter;
    return show;
  }

  // Reserve room for the body and any carried prop on both sides. The
  // original beat clock starts only once everyone has reached the marks.
  function stageShow(show,actors,stage){
    const {order,key,group}=show;
    const {crowd,lanes}=space(order,actors,stage);
    const from=order.map(id=>actors[id].x);
    const sorted=from.slice().sort((a,b)=>a-b);
    const mid=(sorted[0]+sorted.at(-1))/2;
    const margin=key==='fireworks'?48:key==='rain'?46:key==='duel'?36:32;
    const radius=order.map(id=>small(id)?16:26);
    const footprint=radius.reduce((sum,v)=>sum+2*v,0);
    const desired={five:58,catRub:50,snack:77,magicHat:102,duel:118,shuttle:164,
      rain:54,photo:60,domino:113,rope:99,garden:96,kite:100}[key]||98;
    if(group&&!crowd.length && !stage.obstacle && !stage.left)return show;
    let score=Infinity,best;
    for(const [lo,hi] of lanes){
      const span=hi-lo;
      let w,marks;
      if(group){
        if(span<footprint+82)continue;
        w=min(span,408);
        const gap=(w-footprint-80)/(order.length-1);
        let x=40;
        marks=radius.map(r=>{x+=r;const v=x;x+=r+gap;return v;});
      }else{
        const gap=min(desired,(span-2*margin)/(order.length-1));
        if(gap<min(desired,key==='shuttle'?98:key==='domino'?94:key==='garden'?86:70))continue;
        w=gap*(order.length-1)+2*margin;
        const rank=order.map((_,i)=>i).sort((a,b)=>from[a]-from[b]);
        marks=order.map((_,i)=>margin+gap*rank.indexOf(i));
      }
      const x=min(hi-w,max(lo,mid-w/2));
      const to=marks.map(c=>c+x);
      const cost=to.reduce((sum,c,i)=>sum+Math.abs(c-from[i]),0);
      if(cost<score){score=cost;best={to,x,w};}
    }
    if(!best)return null;
    const route=approach(from,best.to,crowd,stage.headroom);
    if(!route)return null;
    const {enter}=route,leave=enter+show.duration;
    const walk=order.map(()=> 'walk');
    const entry={...route,left:best.x,width:best.w,leave,play:show};
    return {...show,entry,duration:leave+enter,beats:[[0,...walk],
      ...show.beats.map(([t,...poses])=>[t+enter,...poses]),[leave,...walk]]};
  }
  function approachFrame(route,ms,duration){
    const {from,to,jumps,takeoff,enter,leave}=route;
    const returning=ms>leave,travel=unit((returning?duration-ms:ms)/enter);
    const step=ease((travel-takeoff)/(1-2*takeoff));
    return from.map((start,i)=>{
      const lift=jumps[i]*4*travel*(1-travel);
      const face=Math.sign(to[i]-start)*(returning?-1:1);
      return {x:start+(to[i]-start)*step,y:-lift,tilt:lift?face*7*sin(2*PI*travel):0,face};
    });
  }

  function tugMotion(p,ms){
    const {to,enter,leave,first}=p.tug;
    if(ms<enter||ms>leave)return approachFrame(p.tug,ms,p.duration);
    const t=ms-enter;
    const pull=first*(hop(t,680,860,7)-hop(t,1420,970,8)+hop(t,2320,500,5)-hop(t,2780,540,6));
    const brace=ease((t-360)/400)*ease((3500-t)/150);
    const slip=hop(t,3470,760,8);
    return to.map((x,i)=>{
      const dir=i?-1:1;
      const strain=brace*(8+1.4*sin(t/64))+slip*1.8;
      return {x:x+pull-dir*slip,y:-hop(t,3490,260,7),
        tilt:-dir*strain+pull*.56,face:dir};
    });
  }

  // Movement stays relative to the actors' ground positions. No layout edits
  // are needed and interruption always leaves the original coordinates intact.
  function motion(plan,ms,xs,width) {
    if(plan.entry){
      const e=plan.entry;
      if(ms<e.enter||ms>e.leave)return approachFrame(e,ms,plan.duration);
      ms-=e.enter;xs=e.to;plan=e.play;
      if(plan.group)return groupMotion(plan,ms,xs.map(x=>x-e.left),e.width)
        .map(o=>({...o,x:o.x+e.left}));
    }
    if(plan.group)return groupMotion(plan,ms,xs,width);
    if(plan.tug)return tugMotion(plan,ms);
    const key=plan.key, n=xs.length, mid=(xs[0]+xs[n-1])/2;
    const gap=plan.arranged?0:min(plan.gap||0,(width-96)/2);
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
        dx=dir*max(0,(xs[1]-xs[0]-53)/2)*reach;
        y-=hop(ms,1730,740,24)+hop(ms,2870,740,30);
        tilt=dir*reach*7;
      } else if(key==='catRub'){
        tilt=dir*(5+3*sin(ms/160))*reach;
        y-=hop(ms,1470+i*130,410,7);
      } else if(key==='shuttle'){
        for(let j=i;j<4;j+=2)y-=hop(ms,410+j*1080,550,14+j*3);
      } else if(key==='duel') {
        y-=hop(ms,1000,410,11)+hop(ms,2890,440,15);
      } else if(key==='magicHat'&&i===1)y-=hop(ms,3330,700,26);
      else if(key==='snack')tilt=dir*reach*5;
      return {x:min(width-32,max(32,x+dx)),y,tilt};
    });
  }

  function paintTug(ctx,p,ms,xs,floor) {
    const t=ms-p.tug.enter;
    const [a,b]=xs;
    const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(round(x),round(y),w,h);};
    // Braided strand and a tied ribbon, all measured from the live grips.
    if(t>=170 && t<3490){
      const grip=i=>bodies.radius(p.order[i])-5;
      const left=a+grip(0),right=b-grip(1),mid=(left+right)/2;
      const slack=1-ease((t-290)/490);
      const y=floor-14+round(4*slack+sin(t/152));
      for(let x=left;x<=right;x+=2){
        const u=(x-left)/(right-left);
        const h=y+round(4*u*(1-u)*(1+6*slack));
        rect(x,h-2,3,5,'#744334');
        rect(x,h-1,3,3,'#ca8644');
        rect(x,h-1+Math.floor((x-left)/2)%3,2,1,'#ffdc85');
      }
      for(const x of [left,right]){
        rect(x-3,y-4,7,9,'#73443a');
        rect(x-2,y-3,5,7,'#fac16b');
        rect(x-2,y-2,4,2,'#ffebac');
      }
      const knot=y+round(1+6*slack);
      const sway=round(2*sin(t/170));
      line(ctx,mid-1,knot,mid-4+sway,min(floor-2,knot+8),'#bc384e',3);
      line(ctx,mid+1,knot,mid+4+sway,min(floor-3,knot+6),'#f85468',3);
      rect(mid-3,knot-4,7,7,'#b7334b');
      rect(mid-2,knot-3,5,5,'#ff6472');
      rect(mid-1,knot-3,3,2,'#ffb591');
    }
    for(const [i,x] of [a,b].entries()){
      const side=i?1:-1;
      const scuff=side===p.tug.first?1660:920;
      for(const start of [scuff,scuff+1150,3730]){
        const u=(t-start)/360;
        if(u<0 || u>1)continue;
        for(let j=0;j<3;j++)pixel(ctx,x+side*(13+u*(9+j*4)),floor-(j+2)*6*u*(1-u),
          j===1?'#eca759':'#e5c194',u<.6?3:2);
      }
      if(t>=4580 && ms<p.tug.leave)stamp(ctx,'heart',x,floor-45-10*ease((t-4580)/580),inks[0]);
    }
    burst(ctx,(a+b)/2,floor-28,(t-3480)/460,'#f9bf44',13,8);
  }

  // Object positions use the actors' live centres so resize and DPI changes preserve contact.
  function paint(ctx, scene, ms, xs, floorY, plan={}) {
    if(plan.entry){
      const {enter,leave,play}=plan.entry;
      if(ms<enter || ms>leave)return;
      ms-=enter;
      play.offsets=plan.offsets;
      plan=play;
    }
    if(plan.group)return groupPaint(ctx,plan,ms,xs,floorY);
    const [a, b, c] = xs;
    const center=(a+b)/2;
    const lift = height => floorY - height;
    const ys=plan.offsets?.map(o=>o.y) || [0,0,0];
    const actors=plan.order||members;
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
        const span=round(86*min(ease((ms-1130)/370),ease((5040-ms)/350)));
        const grip=b+16;
        line(ctx,cx,lift(75),grip,lift(16)+ys[1],'#df985e',3);
        line(ctx,grip,lift(16)+ys[1],grip-5,lift(14)+ys[1],'#93542b',4);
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
      if(ms>=610&&ms<=6270){
        // The spool passes from paw to paw, following the moving grips.
        const right=ms<3270;
        const u=ease(right?(ms-2130)/940:(ms-3640)/720);
        const i=right?0:2,j=right?2:1;
        const grip=[a+17,b+16,c-17];
        const holder=grip[i]+u*(grip[j]-grip[i]);
        const h=lift(14+4*u*(1-u)*(right?47:34))+ys[i]+u*(ys[j]-ys[i]);
        line(ctx,holder,h,x,y+9,'#b29993');
        line(ctx,holder-3,h,holder+3,h,'#8a503d',4);
        for(const d of [-4,4])line(ctx,holder+d,h-2,holder+d,h+3,'#f2ba65',3);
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
        const h=43+4*f*(1-f)*(41+6*i);
        stamp(ctx,'shuttle',from+(to-from)*f,lift(h),'#fac341',!!(i%2));
      }
      burst(ctx,a,lift(44),(ms-4710)/650,inks[1],21);
    } else if(scene==='tug'){
      paintTug(ctx,plan,ms,xs,floorY);
    } else if(scene==='catRub'){
      for(let i=0;i<3;i++){
        const t=(ms-390-400*i)/1000;
        if(t>0&&t<1)stamp(ctx,'heart',center+sin(PI*t)*(i-1)*15,lift(33+26*t),inks[0]);
      }
    } else if(scene==='five'){
      for(const start of [1710,2850]){
        const f=(ms-start)/1010;
        if(f<0||f>=1)continue;
        const u=sin(PI*f),y=lift(15+5*u);
        const grip=min((b-a)/2-7,14+6*u);
        stamp(ctx,'glove',a+grip,y+ys[0],palette[actors[0]]);
        stamp(ctx,'glove',b-grip,y+ys[1],palette[actors[1]],true);
        burst(ctx,center,y+min(...ys)-12,(f-.42)*2.1,'#ffac3e',17,8);
      }
      if(ms>3500&&ms<4300)stamp(ctx,'heart',center,lift(48),inks[0]);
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
      const top=lift(15);
      if(ms>260&&ms<3450){
        line(ctx,center-16,lift(6),center+14,lift(6),'#785036',4);
        line(ctx,center-14,lift(7),center+14,lift(7),'#fbc67a',2);
      }
      if(ms>310&&ms<1600)stamp(ctx,'toast',center,top,'#f49a64');
      if(ms>=1600 && ms<3300){
        const t=ease((ms-1600)/1540);
        for(const [i,x] of xs.entries()){
          const px=center+(x-center+(i?-9:9))*t;
          const py=top-3*t-10*sin(t*PI);
          const slice=art.toast;
          for(let j=0;j<slice.length;j++) for(let k=0;k<5;k++){
            const ch=slice[j][k+5*i];
            if(ch!=='.')pixel(ctx,px+2*k-10+10*i,py+2*j-8,ch==='d'?'#524870':ch==='w'?'#fff9df':'#f49a64');
          }
        }
      }
      if(ms>3450) for(const x of xs)stamp(ctx,'heart',x,lift(42+24*ease((ms-3450)/980)),inks[0]);
    } else if(scene==='magicHat'){
      const h=lift(10);
      if(ms>570&&ms<5440){
        if(ms>=3170)stamp(ctx,'rabbit',center,h-7-12*ease((ms-3170)/450)-hop(ms,3680,760,13),'#ee9eb4');
        stamp(ctx,'hat',center,h,'#ad70d4');
        if(ms<3130)stamp(ctx,'star',center+27*cos(ms/260),h-20+9*sin(ms/260),'#ffc857');
        for(let i=0;i<2;i++)burst(ctx,center+(i?14:-14),h-22,(ms-3210-i*120)/900,inks[i],14,8);
      }
    }
  }
  function plan(key, actors, participants, random=Math.random, stage) {
    if(Object.hasOwn(groupTitles,key)){
      const show=ensemble(key,actors,participants,random);
      return show&&stage?stageShow(show,actors,stage):show;
    }
    const duo=Object.hasOwn(duets,key);
    if (!duo && !Object.hasOwn(scenes,key)) return null;
    const cast=duo ? (participants || Object.keys(actors)).slice(0,2) : members;
    if (cast.length!==(duo?2:3) || new Set(cast).size!==cast.length) return null;
    const order = key === 'fish' ? members : cast.slice().sort((a,b)=>actors[a]?.x-actors[b]?.x);
    if (!order.every(id => actors[id])) return null;
    const show={ ...(duo?duets:scenes)[key], key, order, index: -1,duo };
    if(duo){
      show.split=Object.values(actors).some(p=>!p.outside&&p.x>actors[order[0]].x&&p.x<actors[order[1]].x);
      if(key==='tug')return stageTug(show,actors,random,stage);
      if (key==='duel') {
        show.winner=random()<.5?0:1;
        show.hand=Math.floor(random()*3);
        if (show.winner)show.beats=show.beats.map(([t,x,y])=>[t,y,x]);
      }
    }
    if(stage)return stageShow({...show,arranged:true},actors,stage);
    return show;
  }

  return { roster, members, opening, plan, motion, paint, titles, duetTitles, groupTitles, rotation, labelLift, extraRoom };
});

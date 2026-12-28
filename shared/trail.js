// Whole-monitor excursions. All distances below use CSS pixels in the
// current work area. The walker retains the original client and foot line.
(function(root,build){
  const api=build(typeof module==='object' && module.exports?require('./bodies.js'):root.MoyuBodies);
  if(typeof module==='object' && module.exports)module.exports=api;
  else root.MoyuTrail=api;
})(globalThis,function(bodies){
  'use strict';
  const titles={relay:'接力冲线', hurdles:'蘑菇障碍赛', butterfly:'追着彩蝶跑', snow:'合力滚雪球',volley:'沙滩球大回传'};
  const {abs,sin,cos,PI,min,max,round,floor}=Math;
  const unit=t=>max(0,min(1,t));
  const mix=(a,b,t)=>a+(b-a)*unit(t);
  const smooth=t=>unit(t)**2*(3-2*unit(t));
  const hop=t=>4*unit(t)*(1-unit(t));
  // Short acceleration and braking, a steady walking stride in between.
  function stride(t){
    const a=.065;
    return t<a ? unit(t)**2/(2*a*(1-a)) : t>1-a ? 1-unit(1-t)**2/(2*a*(1-a)) : (t-a/2)/(1-a);
  }
  function plan({key,width,offset,actors,reverse=false},random=Math.random){
    if(!Object.hasOwn(titles,key)||!(width>=640)||!Number.isFinite(offset)||
        actors.length<2||actors.length>7||new Set(actors.map(a=>a.id)).size!==actors.length)return null;
    const forward=x=>reverse?width-x:x;
    const ordered=actors.map(a=>({...a,x:forward(offset+a.x)})).sort((a,b)=>a.x-b.x);
    const n=ordered.length,edge=32;
    const order=ordered.map(a=>a.id);
    const start=ordered.map(a=>a.x);
    const gap=min(81,(width-220)/(n-1));
    const speed=width/(13+random()*3);
    const stretch=width-2*edge;
    const spread=key==='relay'||key==='volley';
    const stations=start.map((_,i)=>edge+i*stretch/(key==='relay'?n:n-1));
    const line=start.map((_,i)=>edge+gap*i);
    const begin=spread?stations:line;
    const end=begin.map((x,i)=>{
      if(key==='relay')return i===n-1?width-edge:begin[i+1]-54;
      if(key==='volley')return x;
      return width-edge-(n-1-i)*gap-(key==='snow'?72:0);
    });
    const course=[];
    const count=width<920?2:3+floor(random()*2);
    for(let i=0;i<count;i++){
      const a=min(width*.34,line[n-1]+90);
      const x=mix(a,width-a,(i+random()*.26)/(count-.74));
      course.push({x,h:14+floor(random()*12),color:i%3});
    }
    const walkTime=(from,to)=>max(980,1000*max(...from.map((x,i)=>abs(x-to[i])))/speed);
    const approach=walkTime(start,begin), run=13000+random()*3700, launch=approach+800;
    const finish=launch+run, home=finish+1750, duration=home+walkTime(end,start);
    const seed=order.map(()=>random());
    // The rig adds start (a timestamp) and speed (a playback multiplier).
    // Keep spatial coordinates and pixels per second under distinct names.
    return {key,width,offset,order,origins:start,begin,end,launch,approach,finish,home,duration,run,
      seed,gap,stations,course,edge,reverse,walkSpeed:speed,wide:true};
  }
  function recall(p,t){
    if(p.recall || t>=p.home)return;
    const from=frame(p,t).actors;
    p.recall={t,from};
    p.home=t;
    p.duration=t+max(600,...from.map((a,i)=>abs(p.origins[i]-a.q)*1000/p.walkSpeed));
  }
  function frame(p,t){
    const {key,order,begin,end,origins:start,launch,finish,home,run,duration,width,reverse,seed}=p;
    const n=order.length;
    const phase=t>=home?'return':t>=finish?'cheer':t>=launch?'play':t>=p.approach?'ready':'approach';
    const dir=reverse?-1:1, u=unit((t-launch)/run),clock=t-launch;
    const play=phase==='play', cheer=phase==='cheer';
    const f=stride(u);
    const runner=min(n-1,floor(u*n)),leg=u*n-runner;
    const tip=f+.024*sin(4*PI*f);
    const passes=2*(n-1)+1;
    const pass=min(passes-1,floor(u*passes)), beat=u*passes-pass;
    const from=pass<n-1?pass:pass<2*(n-1)?2*(n-1)-pass:0;
    const to=pass===passes-1?n-1:pass<n-1?from+1:from-1;
    const flight=unit((beat-.12)/.8);
    const actors=order.map((id,i)=>{
      const r=n-1-i;
      const tiny=bodies.radius(id)<18;
      let q=begin[i],y=0,tilt=0,pose='gaze',face=dir;
      if(phase==='approach'||phase==='return'){
        const returning=phase==='return';
        const origin=returning?p.recall?.from[i]?.q??end[i]:start[i];
        const target=returning?start[i]:begin[i];
        const s=returning?(t-home)/(duration-home):t/p.approach;
        q=mix(origin,target,stride(s));
        pose=abs(target-origin)<10||s>.996?'idle':'walk';
        face=dir*Math.sign(target-origin||1);
        if(returning && p.recall)y=p.recall.from[i].y*(1-unit((t-home)/380)**2);
      }else if(cheer){
        q=end[i];
        const local=t-finish-90*r;
        y=-hop(local/630)*(16+seed[i]*15);
        pose=local<100?'wow':local<720?'wave':seed[i]<.5?'happy':'salute';
      }else if(!play){
        pose=seed[i]<.5?'squash':'tilt';
      }else if(key==='relay'){
        const r=u*n-i;
        q=mix(begin[i],end[i],stride(unit(r/.89)));
        pose=r<-.19?'gaze':r<0?'carry':r<.87?'walk':r<1.15?'wave':'happy';
        if(r<0)face=-dir;
        tilt=dir*7*hop((r-.8)/.25);
        if(r>=1)y=-hop((r-1)*3.5)*14;
      }else if(key==='volley'){
        const me=from===i, receiving=to===i;
        const impact=me?beat:beat-1;
        pose=me&&beat<.3?'wave':receiving&&beat>.78?'squash':seed[i]<.5?'gaze':'tilt';
        if(me||receiving)y=-hop((impact+.09)/.35)*(16+9*seed[i]);
        face=dir*(me?Math.sign(to-from):receiving?Math.sign(from-to):Math.sign(mix(from,to,flight)-i)||1);
        tilt=face*6*hop((impact+.11)/.37);
      }else{
        const sway=sin(PI*f);
        pose='walk';
        if(key==='butterfly'){
          q=mix(begin[i],end[i],tip)+sway*min(12,(p.gap-53)*.44)*sin(u*7*PI+r*.93);
          const bounce=hop(((clock+137*i+seed[i]*310)%2650-1290)/825);
          y=-(18+seed[i]*28)*bounce*sway;
          tilt=dir*bounce*10*sway;
          if(bounce>.5)pose=seed[i]<.4?'wave':'wow';
        }else if(key==='snow'){
          q=mix(begin[i],end[i],f)+sway*(n-1-i)*min(15,p.gap-53)*(.5-.5*cos(6*PI*f));
          tilt=dir*sway*(3+5*sin(f*6*PI+.12*r));
          if(sway>.4&&r===0)pose='carry';
          if(sway>.4&&sin(f*6*PI+.12*r)<-.89)pose='squash';
        }else{
          q=mix(begin[i],end[i],f);
          for(const gate of p.course){
            const step=(q-gate.x)/min(94,max(63,width/20));
            if(abs(step)>=1)continue;
            const lift=1-step*step;
            y=-lift*(gate.h+25+7*seed[i]);
            tilt=step*dir*11*lift;
            pose=step<-.72?'squash':step>.74?'happy':'wow';
          }
        }
      }
      return {id,q,x:reverse?width-q:q,y,tilt,face,pose,tiny};
    });
    // Use the same contacts as a local walk for every approach, pass and landing.
    const projected=actors.map(a=>({id:a.id,x:a.q,y:a.y,lo:26,hi:width-26}));
    bodies.resolve(projected);
    projected.forEach((b,i)=>{actors[i].q=b.x;actors[i].x=reverse?width-b.x:b.x;});
    return {phase,actors,u,clock,runner,leg,from,to,flight,beat,t};
  }
  // Original pixel props. Only the shallow strip above the pets' feet is painted.
  const ink='#343258',pink='#fb577a',gold='#ffb32e',foam='#f4ffff',blue='#45a3eb',mint='#36c5a9';
  const colors=[pink,mint,gold,'#9865ed',blue];
  function paint(ctx,p,state,floorY){
    const {t,phase,actors,clock,u,runner,leg,from,to,flight,beat}=state;
    if(phase==='approach'||phase==='return')return;
    const n=actors.length,first=actors[0].q,last=actors[n-1].q,play=phase==='play';
    const box=(x,h,w,hh,color)=>{
      const xx=round(p.reverse?p.width-x-w:x),yy=round(floorY-h-hh);
      ctx.fillStyle=color;
      ctx.fillRect(xx,yy,w,hh);
    };
    const dot=(x,h,color,s=3)=>box(x-s/2,h-s/2,s,s,color);
    function disc(x,h,r,color){
      for(let k=-r+1;k<r;k+=2){
        const w=round(Math.sqrt(r*r-k*k));
        box(x-w,h+k-1,2*w,2,color);
      }
    }
    function spark(x,h,c){box(x-1,h-5,2,10,c);box(x-5,h-1,10,2,c);dot(x,h,foam);}
    function pennant(x,h,color){
      box(x-2,0,4,h,ink);
      for(let k=0;k<6;k++)box(x+2*k,h-14+k,3,14-k*2,color);
      box(x-6,0,12,3,ink);
    }
    function confetti(x,h,time){
      for(let i=0;i<21;i++){
        const a=i*2.4;
        const f=unit(time/(930+90*(i%4)));
        if(!f||f>=1)continue;
        const spread=min(56,x-4,p.width-x-4);
        dot(x+cos(a)*f*spread,h+f*(110+36*sin(a))-95*f*f,colors[i%5],2+i%3);
      }
    }
    const height=i=>(actors[i].tiny?25:41)-actors[i].y;
    if(phase==='cheer'){
      for(const [i,a] of actors.entries()){
        confetti(a.q,46,t-p.finish-(n-1-i)*90);
        if(t-p.finish>630)spark(a.q,53+5*sin(t/167+i),gold);
      }
      return;
    }
    if(p.key==='hurdles'){
      for(const {x,h,color} of p.course){
        const passed=first>x+25;
        const color1=passed?mint:colors[color];
        box(x-7,0,14,h,ink);box(x-5,2,10,h-2,'#ffe6af');
        box(x-15,h-3,30,8,ink);box(x-11,h+4,22,6,ink);box(x-7,h+10,14,3,ink);
        box(x-13,h-1,26,4,color1);box(x-9,h+3,18,5,color1);box(x-5,h+8,10,3,color1);
        dot(x-5,h+5,foam,4);dot(x+5,h+3,foam,4);
        dot(x-2,h/2,ink,2);dot(x+3,h/2,ink,2);
        if(passed || actors.some(a=>abs(a.q-x)<17))spark(x,h+23+4*cos(t/210),gold);
      }
      pennant(p.width-17,61,pink);
    }else if(p.key==='butterfly'){
      const d=clock/367;
      const x=min(p.width-17,last+38+10*sin(d)),h=76+26*sin(d*.89)+9*sin(d*1.84);
      for(let i=1;i<12;i++)dot(x-i*4,h+9*sin(i*.37+d),i%2?gold:pink,i%3+1);
      const flap=round(4+8*abs(sin(t/127)));
      for(const s of [-1,1]){
        const a=s<0?x-flap-3:x+3;
        box(a-1,h-2,flap+2,12,ink);box(a,h-1,flap,10,'#f784aa');
        box(a+1,h+5,flap-2,4,gold);box(a+1,h-8,flap-1,6,'#9965f2');
        dot(a+flap/2,h+2,foam);
        dot(x+s*4,h+11,ink,2);
      }
      box(x-2,h-6,4,14,ink);
    }else if(p.key==='snow'){
      const r=round(11+24*u),x=last+23+r;
      disc(x,r+1,r+1,ink);disc(x,r+1,r,'#b6ddff');disc(x+2,r+3,r-3,foam);
      for(let i=0;i<6;i++){
        const a=x/23+i*PI/3;
        dot(x+sin(a)*r*.62,r+1+cos(a)*r*.62,'#a2c9ed',4);
      }
      for(let j=0;j<28;j++){
        const h=2+((j*49+max(0,clock)*.06)%115);
        const q=x-j*11+sin(j+t/390)*6;
        if(q>3)dot(q,118-h,j%2?blue:foam,2+j%3);
      }
      for(const a of actors)for(let j=0;j<3;j++){
        const f=((t/470+.35*j)%1);
        dot(a.q-15-min(20,a.q-19)*f,3+hop(f)*11,blue,3);
      }
    }else if(p.key==='relay'){
      pennant(p.width-17,66,mint);
      const i=runner,j=min(i+1,n-1),hand=unit((leg-.84)/.16);
      const x=mix(actors[i].q,actors[j].q,hand),h=mix(height(i),height(j),hand)+25*hop(hand);
      box(x-3,h,7,19,ink);box(x-1,h+1,3,17,gold);
      box(x-5,h+12,11,5,pink);
      spark(x,h+25+sin(t/146)*3,gold);
      for(let k=1;k<n;k++)if(k>i)box(p.stations[k]-18,1,35,3,colors[k%5]);
      for(let k=0;k<5;k++)dot(x-k*5,h+5+sin(k+t/185)*4,pink,2);
    }else{
      const ball=f=>{
        const q=mix(actors[from].q,actors[to].q,f);
        const h=mix(height(from),height(to),f)+10+hop(f)*(from===0&&to===n-1?79:58);
        return {q,h};
      };
      for(let k=1;k<=7&&play;k++){
        const old=ball(max(0,flight-.009*k));
        dot(old.q,old.h+(k%2?3:-3),colors[k%5],k>5?2:4);
      }
      const {q,h}=ball(flight);
      disc(q,h,12,ink);disc(q,h,10,'#ffe198');
      const roll=sin(t/171);
      for(let k=-8;k<10;k+=2){
        const side=round(Math.sqrt(98-k*k));
        box(q-side,h+k-1,max(1,round(side*(1+.6*roll))),2,k<0?pink:blue);
      }
      dot(q-3,h+4,foam,4);
      if(beat<.19||beat>.92)spark(q+14,h+15,gold);
    }
  }
  return {titles,plan,frame,recall,paint};
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import bodies from '../shared/bodies.js';
import trail from '../shared/trail.js';
import troupe from '../shared/troupe.js';
import {outings} from '../desktop/outings.cjs';

const ids=['clawd','cat','dragon','whale','cowboy','shades','wizard'];
const row=(id,x,more={})=>({id,x,y:0,lo:50,hi:366,...more});
test('Tug uses the visible group, clears a working observer and keeps the rope at paw height',()=>{
  const pair=['dragon','clawd'];
  for (const away of [true,false]) {
    const actors={dragon:{x:95},cat:{x:204,busy:true,outside:away},clawd:{x:312}};
    const p=troupe.plan('tug',actors,pair,()=>.3);
    assert.equal(p.split,!away);
    const xs=pair.map(id=>actors[id].x);
    let last=xs,playing=0,crossed=false;
    for(let ms=0;ms<=p.duration;ms+=12){
      const frame=troupe.motion(p,ms,xs,408);
      p.offsets=frame;
      const [a,b]=frame;
      assert.ok(b.x-a.x>=47);
      for(const [i,v] of frame.entries()){
        assert.ok(v.x>=30 && v.x<=378 && Math.abs(v.x-last[i])<6);
        if(!away && Math.abs(v.x-204)<40+bodies.radius(pair[i])){
          assert.ok(v.y<=-64,'passing pet must clear the work label');
          crossed=true;
        }
      }
      last=frame.map(v=>v.x);
      const marks=[];
      troupe.paint({fillRect(x,y,w,h){marks.push({x,y,w,h,ink:this.fillStyle});}},'tug',ms,last,156,p);
      const rope=marks.filter(m=>m.ink==='#ca8644');
      if(!rope.length)continue;
      playing++;
      assert.ok(rope.every(m=>m.y>130 && m.y+m.h<=157),'rope cannot rise overhead');
      assert.ok(!away? a.x>204+62 || b.x<204-62 : a.x<204 && b.x>204);
      assert.ok(a.y===0 && b.y===0);
      assert.ok(Math.min(...rope.map(m=>m.x))<a.x+26 && Math.max(...rope.map(m=>m.x))>b.x-26);
    }
    assert.ok(playing>180);
    assert.equal(crossed,!away);
    assert.deepEqual(troupe.motion(p,p.duration,xs,408).map(m=>m.x),xs);
  }
});
test('A full cast can play at either screen edge without moving workers, crossing spectators or snagging the rope',()=>{
  for(const shift of [0,232])for(const direction of [.2,.8]){
    const lineup=['clawd','cowboy','dragon','whale','wizard','cat','shades'];
    const xs=[56,99,157,226,269,311,356].map(x=>shift+x);
    const actors=Object.fromEntries(lineup.map((id,i)=>[id,{x:xs[i],busy:id==='dragon'}]));
    for(const pair of [['clawd','cat'],['clawd','whale'],['whale','cat']]){
      const stage={width:640,obstacle:{x:shift,width:408}};
      const p=troupe.plan('tug',actors,pair,()=>direction,stage);
      assert.ok(p);
      assert.equal(p.tug.first,direction<.5?-1:1);
      assert.equal(troupe.plan('tug',actors,pair,()=>direction,{...stage,width:408,obstacle:{x:0,width:408}}),null);
      const origin=pair.map(id=>actors[id].x);
      for(let ms=0;ms<p.duration;ms+=15){
        const pose=troupe.motion(p,ms,origin,stage.width);
        const [a,b]=pose;
        assert.ok(a.x>=30&&b.x<=610&&b.x-a.x>=46);
        for(const [i,v] of pose.entries()){
          for(const id of lineup){
            if(pair.includes(id))continue;
            const other=actors[id];
            const clearance=bodies.radius(pair[i])+(other.busy?40:bodies.radius(id));
            if(Math.abs(other.x-v.x)<clearance-.01)assert.ok(-v.y>=(other.busy?64:bodies.height(id)-2),
              JSON.stringify({pair,id,ms,x:v.x,y:v.y,block:other.x}));
          }
        }
        if(ms>=p.tug.enter && ms<=p.tug.leave)
          assert.ok(shift?b.x+26<shift:a.x-26>408);
      }
      assert.deepEqual(troupe.motion(p,p.duration,origin,640).map(v=>v.x),origin);
    }
  }
});
test('Physical bodies stop head-on passes even when a long frame skips contact',()=>{
  const left=row('clawd',260,{prev:138}),right=row('dragon',180,{prev:212});
  const hits=bodies.resolve([left,right]);
  assert.equal(hits.length,1);
  assert.ok(left.x+46<=right.x);
  assert.ok(bodies.resolve([left,right]).length===0);
  const leap=row('cat',180,{y:-58,prev:100});
  assert.equal(bodies.resolve([leap,row('dragon',180)]).length,0);
});
test('Packed chains, screen edges, an occupied work desk and per-monitor scale',()=>{
  for(const count of [2,3,4,7])for(const x of [50,144,363]){
    const cast=ids.slice(0,count).map(id=>row(id,x));
    bodies.resolve(cast);
    for(const [i,a] of cast.entries()){
      assert.ok(a.x>=a.lo-.01&&a.x<=a.hi+.01);
      if(i>0)assert.ok(a.x-cast[i-1].x>=bodies.radius(a.id)+bodies.radius(cast[i-1].id)-.1);
    }
  }
  const worker=row('dragon',206,{fixed:true,busy:true});
  const nudged=row('cat',211);
  bodies.resolve([worker,nudged]);
  assert.equal(worker.x,206);
  assert.ok(nudged.x>263);
  const two=[row('cat',150,{scale:1.5}),row('dragon',162,{scale:1.5})];
  bodies.resolve(two);
  assert.ok(two[1].x-two[0].x>65);
});
test('Detached pets separate at the same drop point and a held pet can still be carried away',async()=>{
  let here={x:827,y:360},sprites=[];
  const area={x:0,y:0,width:1440,height:900,scale:1};
  const field=outings({owner:1n,displays:()=>[area],stage:()=>({x:280,y:400,width:408,height:270,inset:0}),
    prefs:()=>({eco:false,interact:false,gravity:false,still:()=>false}),send(){},release(){},cursor:()=>here,down:()=>true,
    create:(_,receive)=>{
      const log={receive};sprites.push(log);
      return {paint(f,s,x,y){Object.assign(log,{x,y});},move(x,y){Object.assign(log,{x,y});},close(){}};
    }});
  try{
    for(const id of ids.slice(0,3)){
      field.lift(id,{dx:0,dy:15});
      field.update(id,{width:96,height:84,cx:130,data:new Uint8ClampedArray(96*84*4)});
      field.drop();
    }
    await new Promise(r=>setTimeout(r,165));
    const xs=sprites.map(s=>s.x).sort((a,b)=>a-b);
    assert.ok(xs[1]-xs[0]>=43 && xs[2]-xs[1]>=43,'separate all three');
    here={x:sprites[1].x+48,y:365};
    sprites[1].receive('down',1);
    here={x:1220,y:440};
    await new Promise(r=>setTimeout(r,60));
    assert.ok(Math.abs(sprites[1].x+48-here.x)<=1);
    sprites[1].receive('up',0);
  }finally{field.close();}
});
test('Five monitor-wide games cross in both directions and walk back to the exact home',()=>{
  const widths=[640,960,1707,1920,3440];
  assert.equal(Object.keys(trail.titles).length,5);
  for(const width of widths)for(const key of Object.keys(trail.titles))for(const reverse of [true,false])for(const n of [2,3,7]){
    const offset=(width-408)*.61;
    const actors=ids.slice(0,n).map((id,i)=>({id,x:55+51*i}));
    const p=trail.plan({key,width,offset,actors,reverse},()=>.46);
    assert.ok(p.run>=12000&&p.run<=18000);
    let minX=Infinity,maxX=-Infinity,jumps=0,dots=0,previous;
    const ctx={fillRect(x,y,w,h){
      assert.ok([x,y,w,h].every(Number.isFinite));
      assert.ok(x>=-1&&x+w<=width+1 && y>=-1 && y+h<=161,`${key} ${width} ${[x,y,w,h]}`);
      dots++;
    }};
    for(let t=0;t<p.duration;t+=67){
      const frame=trail.frame(p,t);
      for(const [i,a] of frame.actors.entries()){
        if(i){
          const b=frame.actors[i-1];
          assert.ok(a.q-b.q>=bodies.radius(a.id)+bodies.radius(b.id)-.02,`${key} at ${t}`);
        }
        assert.ok(a.y<=0 && a.y>=-70);
        if(a.y<-29)jumps++;
        if(previous)assert.ok(Math.abs(a.x-previous[i].x)<width*.018+4,`jump in ${key} at ${t}, ${n}, ${width}`);
        minX=Math.min(minX,a.x);maxX=Math.max(maxX,a.x);
      }
      previous=frame.actors;
      trail.paint(ctx,p,frame,156);
    }
    assert.ok(dots>0);
    assert.ok(minX<=34 && maxX>=width-34 || key==='snow' && (reverse?minX<=105:maxX>=width-105));
    if(key==='hurdles')assert.ok(jumps>n);
    for(const a of trail.frame(p,p.duration).actors)
      assert.ok(Math.abs(actors.find(v=>v.id===a.id).x+offset-a.x)<.01);
  }
});
test('A new task mid-jump turns the group around at its current positions without a teleport',()=>{
  const actors=ids.slice(0,3).map((id,i)=>({id,x:65+i*81}));
  for(const key of Object.keys(trail.titles)){
    const p={...trail.plan({key,width:1920,offset:888,actors},()=>.3),start:2550,speed:1};
    const now=p.launch+p.run*.37;
    const before=trail.frame(p,now);
    trail.recall(p,now);
    const after=trail.frame(p,now);
    assert.equal(after.phase,'return');
    assert.deepEqual(after.actors.map(a=>[a.x,a.y]),before.actors.map(a=>[a.x,a.y]));
    assert.ok(Number.isFinite(p.duration)&&p.duration-now<18000);
    assert.deepEqual(trail.frame(p,p.duration).actors.map(a=>a.x),p.origins);
  }
});

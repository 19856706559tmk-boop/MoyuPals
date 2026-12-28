import {test} from 'node:test';
import assert from 'node:assert/strict';
import bodies from '../shared/bodies.js';
import trail from '../shared/trail.js';
import {outings} from '../desktop/outings.cjs';

const ids=['clawd','cat','dragon','whale','cowboy','shades','wizard'];
const row=(id,x,more={})=>({id,x,y:0,lo:50,hi:366,...more});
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

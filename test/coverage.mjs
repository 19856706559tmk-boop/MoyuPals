// Replay the 1.8.2 audit on both display directions, crowded casts, and
// viewers returning to their work. No desktop, profile or clock is needed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import troupe from '../shared/troupe.js';
import trail from '../shared/trail.js';
import bodies from '../shared/bodies.js';

const leads=['cat','dragon','clawd'];
const roster=[...leads,'whale','cowboy','shades','wizard'];
const crowd=['cat','cowboy','dragon','whale','shades','clawd','wizard'];
const layout=(ids,xs,worker)=>ids.map((id,i)=>({id,x:xs[i],busy:id===worker}));

function check(key,cast,players,seed,width=408){
  const wide=Object.hasOwn(trail.titles,key);
  const local=()=>troupe.plan(key,Object.fromEntries(cast.map(a=>[a.id,a])),players,()=>seed,{width});
  const names=cast.map(a=>a.id);
  let plan=wide?trail.plan({key,width,offset:(width-408)/2,actors:cast,reverse:seed<.5},()=>seed):local();
  if(!plan){
    const margin=troupe.extraRoom(players?.length);
    cast=cast.map(a=>({...a,x:a.x+margin}));
    width+=margin*2;
    plan=local();
  }
  assert.ok(plan,'no room for '+key);
  const worker=cast.find(a=>a.busy);
  const role=worker?plan.order.indexOf(worker.id):-1;
  const base=plan.order.map(id=>cast[names.indexOf(id)].x);
  let labelX,labelY,ms=0,frames=0,draws=0;
  const ctx={fillRect(x,y,w,h){
    draws++;
    if(!Number.isFinite(x+y+w+h)||x<0||y<0||x+w>width||y+h>160)
      assert.fail(key+' at '+ms+' ms, clipped '+[x,y,w,h]);
    if(worker && x<labelX+34 && x+w>labelX && y<labelY+12 && y+h>labelY)
      assert.fail(key+' at '+ms+' ms, prop in work text '+[x,y,w,h]);
  }};
  for(;ms<plan.duration;ms+=wide?41:25){
    frames++;
    const state=wide?trail.frame(plan,ms):null;
    const frame=wide?state.actors:troupe.motion(plan,ms,base,width);
    if(!wide){
      const list=cast.map(a=>{
        const i=plan.order.indexOf(a.id);
        return {id:a.id,i,prev:plan.entry||plan.tug?undefined:a.x,
          x:frame[i]?.x??a.x,y:frame[i]?.y??0,lo:30,hi:width-30,fixed:i<0,busy:i<0&&a.busy};
      });
      bodies.resolve(list);
      for(const b of list)if(b.i>=0)frame[b.i].x=b.x;
    }
    if(worker){
      labelX=Math.round((frame[role]?.x??worker.x)-16);
      labelY=160-troupe.labelLift(key,role>=0)-16;
    }
    plan.offsets=frame;
    if(wide)trail.paint(ctx,plan,state,156);
    else troupe.paint(ctx,key,ms,frame.map(a=>a.x),156,plan);
  }
  assert.ok(draws>0,key+' missing art');
  return frames;
}
test('All 29 shows keep props inside the canvas and away from working text',t=>{
  let frames=0,runs=0;
  function play(...args){frames+=check(...args);runs++;}
  for(const seed of [.18,.82]){
    for(const key of Object.keys(troupe.duetTitles)){
      for(const xs of [[78,204,331],[56,124,189],[57,268,352]])for(const worker of leads)
        play(key,layout(leads,xs,worker),leads.filter(id=>id!==worker),seed);
      play(key,layout(['cat','clawd'],[78,331]),['cat','clawd'],seed);
    }
    for(const key of [...Object.keys(troupe.titles),...Object.keys(troupe.groupTitles)]){
      for(const [ids,xs] of [[leads,[78,204,331]],[leads,[56,112,168]],[leads,[255,311,367]],
        [crowd,[61,100,164,221,266,313,356]]]){
        for(const worker of [null,...leads]){
          const cast=layout(ids,xs,worker);
          if(worker){
            for(const a of cast)Object.assign(a,{lo:30,hi:378,fixed:a.busy});
            bodies.resolve(cast);
          }
          play(key,cast,undefined,seed);
          if(worker==='dragon'&&Object.hasOwn(troupe.groupTitles,key))
            play(key,cast,ids.filter(id=>id!==worker),seed);
        }
      }
    }
    for(const key of Object.keys(trail.titles))for(const width of [640,1000,1707,1920])
      for(const n of [2,3,7])play(key,layout(roster.slice(0,n),roster.map((_,i)=>57+i*51),'dragon'),undefined,seed,width);
  }
  assert.equal(runs,864);
  t.diagnostic(runs+' performances, '+frames+' samples');
});

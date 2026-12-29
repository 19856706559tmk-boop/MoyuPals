import {test} from 'node:test';
import assert from 'node:assert/strict';
import troupe from '../shared/troupe.js';
import activity from '../shared/activity.js';
import bodies from '../shared/bodies.js';
import rig from '../shared/dual-mascot-rig.js';

const table={cat:{x:78},dragon:{x:204,busy:true},clawd:{x:331}};
test('Shared props stay with the pair, off the desk and below their faces',()=>{
  for(const key of ['five','magicHat','snack','catRub']){
    const p=troupe.plan(key,table,['cat','clawd'],()=>.3,{width:408});
    assert.ok(p?.entry,key);
    for(let ms=0;ms<p.duration;ms+=15){
      const [a,b]=p.offsets=troupe.motion(p,ms,[78,331],408);
      const draw=[];
      troupe.paint({fillRect(x,y,w,h){draw.push([x,y,w,h,this.fillStyle]);}},key,ms,[a.x,b.x],156,p);
      if(ms<p.entry.enter||ms>p.entry.leave)assert.equal(draw.length,0);
      if(!draw.length)continue;
      assert.ok(a.x>264 || b.x<144,key);
      assert.ok(b.x-a.x>=44);
      if(key==='five')assert.ok(b.x-a.x<=68);
      if(key==='snack')assert.ok(draw.every(([x,y])=>y>=80));
      if(key==='magicHat')assert.ok(draw.filter(r=>r[4]==='#ad70d4').every(r=>r[1]>115));
    }
  }
});

test('Spectators never occupy the performance strip and all actors walk back',()=>{
  const ids=['cat','cowboy','dragon','whale','shades','clawd','wizard'];
  for(const shift of [0,432])for(const key of [...Object.keys(troupe.titles),...Object.keys(troupe.groupTitles)]){
    const actors=Object.fromEntries(ids.map((id,i)=>[id,{x:shift+[61,100,164,221,266,313,356][i],busy:id==='whale'}]));
    const members=Object.hasOwn(troupe.groupTitles,key)?ids.filter(id=>id!=='whale'):troupe.members;
    const p=troupe.plan(key,actors,members,()=>.32,{width:840});
    assert.ok(p?.entry,key);
    const origin=p.order.map(id=>actors[id].x);
    assert.deepEqual(troupe.motion(p,0,origin,840).map(o=>o.x),origin);
    assert.deepEqual(troupe.motion(p,p.duration,origin,840).map(o=>o.x),origin);
    for(let ms=0;ms<p.duration;ms+=31){
      const frame=p.offsets=troupe.motion(p,ms,origin,840);
      const observers=ids.filter(id=>!members.includes(id));
      for(const [i,a] of frame.entries())for(const other of observers){
        const b=actors[other];
        if(Math.abs(a.x-b.x)<bodies.radius(p.order[i])+bodies.radius(other)-.05)
          assert.ok(-a.y>=bodies.height(other)-2,key+' crossed '+other);
      }
      troupe.paint({fillRect(x,y,w,h){
        assert.ok(x>=0&&x+w<=840&&y>=0&&y+h<=160,key+' outside canvas '+[x,y,w,h]);
        for(const id of observers){
          const r=bodies.radius(id),b=actors[id];
          assert.ok(x+w<=b.x-r||x>=b.x+r,'prop covers '+id+' in '+key);
        }
      }},key,ms,frame.map(o=>o.x),156,p);
    }
  }
});

test('Kite transfers have no single-frame handoff jump',()=>{
  const p=troupe.plan('kite',table);
  let last;
  for(let ms=700;ms<6200;ms+=10){
    const a=p.offsets=troupe.motion(p,ms,[78,204,331],408);
    const line=[];
    troupe.paint({fillRect(x,y){if(this.fillStyle==='#b29993')line.push([x,y]);}},'kite',ms,a.map(v=>v.x),156,p);
    if(last)assert.ok(Math.hypot(last[0]-line[0][0],last[1]-line[0][1])<10,'snap at '+ms);
    last=line[0];
  }
});

test('Mini food and symbols fit a 40 by 32 canvas even when bouncing',()=>{
  for(const id of ['cowboy','wizard','shades'])for(const item of ['donut0','donut1','hotCup0','hotCup1','heart','note','spark','dozeZ0','dozeZ1','dozeZ2','sleepBubble1']){
    const sprite=rig.miniProp(item);
    let count=0;
    // The lowest ten rows of the canvas extend below the stage's foot line.
    rig.drawLayerSet({fillRect(x,y,w,h){assert.ok(x>=0&&y>=2&&x+w<=40&&y+h<=22,item);count++;}},
      2,5,2,{...rig.PALETTES.clawd,...rig.PALETTES[id]},[sprite]);
    assert.ok(count>1,item);
  }
});

test('Work panels can draw tools separately from labels',()=>{
  for(const key of Object.keys(activity.labels)){
    const labels=[];
    activity.draw({fillRect(){},fillText(t){labels.push(t);}},key,'dragon',5,true);
    assert.ok(!labels.includes(activity.labels[key]),key);
  }
});

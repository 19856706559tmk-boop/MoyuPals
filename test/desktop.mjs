// Install on Windows before running node --test test/desktop.mjs.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {sceneAt,landing,within,walkingStop} from '../desktop/habitat.cjs';
import {outings} from '../desktop/outings.cjs';
import troupe from '../shared/troupe.js';

const monitor={x:-1920,y:90,width:1920,height:1030,scale:1,id:60,bottomBar:true};
const scaled={x:0,y:0,width:2560,height:1540,scale:1.5,id:61,bottomBar:true};
const front={left:640,top:315,right:1620,bottom:1100,handle:10};
const back={left:270,top:520,right:1950,bottom:1450,handle:20};
const icons=[{x:980,y:740,width:120,height:124},{x:48,y:257,width:110,height:100}];
test('A visible icon, a partly covered window and the taskbar have separate contact points',()=>{
  const places=sceneAt(scaled,[front,back],icons);
  assert.equal(places.filter(p=>p.type==='icon').length,1);
  assert.deepEqual(places.filter(p=>p.handle===20).map(p=>[p.left,p.right]),[[270,640],[1620,1950]]);
  const land=(x,y)=>landing({x,y},scaled,places).place;
  assert.equal(land(105,221).type,'icon');
  assert.equal(land(870,524),undefined);
  assert.equal(land(1740,524).handle,20);
  assert.equal(land(1090,298).handle,10);
  assert.equal(land(1540,1545).type,'bar');
  assert.equal(land(1020,736),undefined);
  assert.equal(land(1090,962),undefined);
  assert.equal(sceneAt({...monitor,bottomBar:false},[],[]).length,0);
  assert.ok(walkingStop([scaled],{x:1000,y:1140},[],()=>.45,()=>places).landmark);
});
test('Physical coordinates preserve the full work area, including negative displays and edges',()=>{
  for(const area of [monitor,scaled]){
    for(const x of [area.x,area.x+area.width-1])for(const y of [area.y,area.y+area.height-1]){
      const p=within({x,y},area);
      assert.ok(Math.abs(p.x-x)<=29*area.scale && Math.abs(p.y-y)<=43*area.scale);
    }
    const p={x:area.x+area.width/2,y:area.y+area.height/2};
    assert.deepEqual(within(p,area),p);
  }
});
test('A perched companion rides a moved window, reacts when it vanishes and walks to the group',async()=>{
  let mouse={x:1010,y:287},windows=[front],held=true,drawn,closed=false,events=[];
  const api=outings({owner:1n,displays:()=>[scaled,monitor],
    stage:()=>({x:920,y:80,width:612,height:405,inset:0}),
    prefs:()=>({eco:true,gravity:false,interact:true,still:()=>false}),
    send:(key,value)=>events.push(value),release(){},cursor:()=>mouse,down:()=>held,
    frames:()=>windows,icons:()=>icons,random:()=>.37,create:()=>({
      paint(frame,scale,x,y){drawn={x,y};},move(x,y){drawn={x,y};},close(){closed=true;}
    })});
  try{
    api.lift('cat',{dx:0,dy:15});
    api.update('cat',{width:96,height:84,cx:130,data:new Uint8ClampedArray(96*84*4)});
    held=false;
    api.drop();
    mouse={x:600,y:500};
    assert.equal(drawn.y,Math.round(315-81*1.5));
    const start=drawn;
    windows=[{...front,left:front.left+64,top:front.top+90}];
    await delay(700);
    assert.deepEqual(drawn,{x:start.x+64,y:start.y+90});
    windows=[];
    await delay(690);
    assert.ok(events.some(m=>m.action==='wow'));
    let recalled=false;
    api.gather(()=>{recalled=true;});
    assert.equal(closed,false);
    for(let i=0;i<35&&!recalled;i++)await delay(80);
    assert.equal(recalled,true);
    assert.ok(closed&&events.some(m=>m.action==='walk')&&events.at(-1).action==='dock');
    assert.equal(api.size,0);
  }finally{api.close();}
});
test('All six shows accept every 2 to 7 companion lineup, in either direction, without phantom roles',()=>{
  const ids=['cat','dragon','clawd','whale','cowboy','shades','wizard'];
  const keys=Object.keys(troupe.groupTitles);
  assert.equal(keys.length,6);
  for(const key of keys){
    assert.equal(troupe.plan(key,{cat:{x:74}}),null);
    assert.equal(troupe.plan(key,{cat:{x:74}},['cat','cat']),null);
    for(let mask=1;mask<128;mask++){
      const who=ids.filter((id,i)=>mask & (1<<i));
      if(who.length<2)continue;
      const xs=who.map((id,i)=>64+44*i);
      const actors=Object.fromEntries(who.map((id,i)=>[id,{x:xs[i]}]));
      for(const value of [.15,.87]){
        const p=troupe.plan(key,actors,who,()=>value);
        assert.deepEqual(p.order,who);
        assert.equal(p.beats[0][0],0);
        for(const [i,beat] of p.beats.entries()){
          assert.equal(beat.length,who.length+1);
          assert.ok(beat[0]<p.duration && (!i || p.beats[i-1][0]<beat[0]));
        }
        let dots=0;
        const fake={fillRect(x,y,w,h){
          if(![x,y,w,h].every(Number.isFinite)||x<0||x+w>408||y<0||y+h>160)
            throw Error(key+' '+[x,y,w,h]+' '+who);
          dots++;
        }};
        for(let ms=0;ms<p.duration;ms+=157){
          p.offsets=troupe.motion(p,ms,xs,408);
          assert.ok(p.offsets.every(o=>o.x>=16&&o.x<=392&&o.y>=-90&&o.y<=0));
          troupe.paint(fake,key,ms,p.offsets.map(o=>o.x),156,p);
        }
        assert.ok(dots>100);
        assert.deepEqual(troupe.motion(p,p.duration,xs,408).map(o=>o.x),xs);
      }
    }
  }
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import gravity from '../desktop/gravity.cjs';
import {outings} from '../desktop/outings.cjs';
import {createWalker} from '../desktop/walk.cjs';
import windows from '../desktop/windows.cjs';

test('The desktop clock cancels stale refreshes, survives a stalled compositor and stops when idle',async()=>{
  const callbacks=[];
  let ticks=0;
  const clock=windows.frameClock(()=>ticks++,cb=>callbacks.push(cb));
  try{
    clock.frame();
    clock.frame();
    assert.equal(callbacks.length,1);
    clock.cancel();
    callbacks.shift()(null,0);
    assert.equal(ticks,0);
    clock.frame();
    await delay(4);
    callbacks.shift()(null,0);
    assert.equal(ticks,1);
    clock.frame();
    await waitUntil(()=>ticks===2,300);
    clock.frame();
    assert.equal(callbacks.length,1,'do not queue a second blocked wait');
    clock.after(500);
    callbacks.shift()(null,0);
    assert.equal(ticks,2,'a late frame must not interrupt idle timing');
    clock.frame();
    callbacks.shift()(Error('no composition'));
    assert.equal(ticks,2);
    await waitUntil(()=>ticks===3,300);
    clock.cancel();
    await delay(50);
    assert.equal(ticks,3);
  }finally{clock.cancel();}
});

test('A nearby crown attracts, holds through a little jitter and releases on pull-away or a side approach',()=>{
  for(const s of [1,1.25,1.5,2]){
    const cat={id:'cat',x:85*s,y:152*s},dragon={id:'dragon',x:140*s,y:152*s};
    const pick=(x,y,old)=>gravity.magnet({x:x*s,y:y*s},[cat,dragon],s,old)?.id;
    assert.equal(pick(108,134),'cat');
    assert.equal(pick(114,139,'cat'),'cat');
    assert.equal(pick(132,139,'cat'),'dragon');
    assert.equal(pick(126,179),undefined);
    assert.equal(pick(27,131,'cat'),undefined);
    assert.equal(pick(151,123),'dragon');
  }
});
test('Fall accelerates, catches the first surface, rebounds with less energy, never tunnels at low frame rates',()=>{
  for(const step of [1/165,1/60,1/30,.08])for(const scale of [1,1.5,2]){
    const area={x:-1920*scale,y:0,width:1920*scale,height:1080*scale,scale};
    const body={x:-520*scale,y:85*scale,flight:{vx:0,vy:0,bounces:0}};
    const floor=gravity.floors(area,[{type:'window',left:-820*scale,right:-150*scale,y:620*scale}],[],null,false);
    let contact,t=0,rebound=false,reset=false,last=0;
    while(t<3&&!contact){
      contact=gravity.advance(body,step,area,floor);
      t+=step;
      assert.ok(body.y<=620*scale);
      assert.ok(body.y>=43*scale);
      if(body.flight.vy<0){rebound=true;assert.ok(body.flight.vy>=-275);}
      if(body.flight.vy>0&&rebound)reset=true;
      if(!rebound){assert.ok(body.flight.vy>=last);last=body.flight.vy;}
    }
    assert.ok(rebound&&reset&&body.flight.bounces<=2);
    assert.equal(body.y,620*scale);
    assert.equal(contact.type,'window');
  }
});
test('A thin icon, a head and a composer are tested by the swept foot path in depth order',()=>{
  const area={x:0,y:0,width:1707,height:960,scale:1};
  const icon={type:'icon',left:75,right:100,y:317};
  const input={type:'composer',left:20,right:902,y:850};
  const floors=gravity.floors(area,[icon],[{id:'cat',x:210,y:334}],input,false);
  const hit=x=>gravity.impact({x,y:270},{x,y:980},floors).surface.type;
  assert.equal(hit(88),'icon');
  assert.equal(hit(198),'head');
  assert.equal(hit(790),'composer');
  assert.equal(hit(1060),'floor');
  assert.equal(gravity.impact({x:88,y:440},{x:88,y:209},floors),null);
});

test('Group outings stop on solid surfaces and drop to the next one after loss of support',()=>{
  const area={x:0,y:0,width:1707,height:960,scale:1,bottomBar:true,id:1};
  const host={handle:19,anchor:{x:450,y:640,width:690,height:135}};
  const walker=createWalker(()=>.39);
  let platforms=[{type:'window',left:100,right:1420,y:389},{type:'icon',left:331,right:360,y:625}];
  const inputs={host,available:[host],displays:[area],roam:true,hold:false,reduce:false,
    supported:p=>gravity.restingSpot(p,area,platforms)};
  assert.equal(inputs.supported({x:340,y:240}).y,389);
  walker.sync(inputs,0);
  walker.request('visit',{x:340,y:389,landmark:'window'});
  walker.sync(inputs,5);
  let now=10;
  while(now<12000&&walker.state().phase!=='rest')walker.step(now+=25);
  assert.equal(walker.state().at.y,389);
  platforms.shift();
  now+=700; // the time waiting on the ledge is not part of the fall
  walker.sync(inputs,now);
  assert.equal(walker.state().phase,'down');
  assert.equal(walker.step(now).at.y,389);
  const a=walker.step(now+=50).at.y;
  const b=walker.step(now+=50).at.y;
  assert.ok(b-a>a-389);
  walker.sync({...inputs,hold:true},now);
  walker.step(now+=400);
  walker.sync(inputs,now+=380);
  assert.equal(walker.step(now).at.y,b,'a pause during the fall cannot add velocity or displacement');
  while(now<15000&&walker.state().phase!=='rest')walker.step(now+=25);
  assert.equal(walker.state().at.y,625);
  platforms=[];
  walker.sync(inputs,now);
  while(now<17000&&walker.state().phase!=='rest')walker.step(now+=25);
  assert.equal(walker.state().at.y,960);
});

function fixture(){
  const screen={x:0,y:0,width:1480,height:940,scale:1,bottomBar:true,id:1};
  const cursor={x:960,y:200};
  const log={},events=[];
  const prefs={gravity:true,eco:false,interact:true,still:()=>false};
  let current='',windows=[],held=false;
  const field=outings({owner:1n,displays:()=>[screen],stage:()=>({x:50,y:410,width:408,height:270,inset:0}),
    prefs:()=>prefs,send:(_,v)=>events.push(v),release(){},cursor:()=>({...cursor}),down:()=>held,
    frames:()=>windows,icons:()=>[],random:()=>.45,create:(_,send)=>{
      const item=log[current]={send,ys:[]};
      const move=(x,y)=>{item.x=x+48;item.y=y+81;item.ys.push(item.y);};
      return {paint(frame,s,x,y){move(x,y);},move,close(){item.closed=true;}};
    }});
  function lift(id,x,y){
    held=true;
    Object.assign(cursor,{x,y:y-12});
    current=id;
    field.lift(id,{dx:0,dy:12});
    field.update(id,{width:96,height:84,cx:150,data:new Uint8ClampedArray(96*84*4)});
  }
  function drop(){held=false;field.drop();cursor.x=1300;cursor.y=424;}
  return {field,log,prefs,events,lift,drop,setWindows:items=>windows=items,
    move(id,x,y){
      held=true;
      cursor.x=log[id].x;cursor.y=log[id].y-12;
      log[id].send('down',1);
      cursor.x=x;cursor.y=y-12;
    }};
}
test('The first fall starts at release without inheriting time spent stationary',async()=>{
  const f=fixture();
  try{
    f.prefs.eco=true;
    f.lift('cat',1090,180);
    f.drop();
    assert.ok(f.field.busy);
    await waitUntil(()=>f.log.cat.ys.length>=2,550);
    assert.ok(f.log.cat.ys[1]<185,'first movement should start gently '+f.log.cat.ys[1]);
  }finally{f.field.close();}
});
test('Catching one falling pet leaves the others in motion and does not charge time spent held',async()=>{
  const f=fixture();
  try{
    f.prefs.eco=true;
    for(const [n,id] of ['cat','dragon','clawd'].entries()){
      f.lift(id,740+n*185,125);
      f.drop();
    }
    const {cat,dragon,clawd}=f.log;
    await waitUntil(()=>cat.y>=245);
    const y=cat.y;
    f.move('cat',cat.x,y);
    await delay(190);
    assert.equal(cat.y,y);
    assert.ok(dragon.y>y+90 && clawd.y>y+90);
    const first=cat.ys.length;
    f.drop();
    await waitUntil(()=>cat.ys.length>first);
    assert.ok(cat.ys[first]-y<52,'no catch-up jump after a hold');
    await waitUntil(()=>!f.field.busy);
    for(const pet of [cat,dragon,clawd])assert.equal(pet.y,940);
  }finally{f.field.close();}
});
async function waitUntil(ok,ms=2500){
  const start=Date.now();
  while(!ok()&&Date.now()-start<ms)await delay(25);
  assert.ok(ok(),'timed out while waiting for physical contact');
}
test('Released pet catches a real ledge shape, tumbles to the taskbar if it vanishes, and can be picked up again',async()=>{
  const f=fixture();
  try{
    f.setWindows([{left:700,right:1180,top:478,bottom:850,handle:7}]);
    f.lift('cat',920,180);
    f.drop();
    const cat=f.log.cat;
    await waitUntil(()=>cat.y===478&&!f.field.busy);
    f.setWindows([]);
    await waitUntil(()=>cat.y===940&&!f.field.busy);
    assert.ok(cat.ys.filter(y=>y>480&&y<940).length>3);
    f.move('cat',910,140);
    await delay(110);
    f.drop();
    await delay(170);
    assert.ok(cat.y<500 && f.field.busy);
    f.move('cat',770,172);
    await delay(120);
    assert.equal(cat.y,172);
    f.prefs.gravity=false;
    f.drop();
    await delay(190);
    assert.equal(cat.y,172);
    assert.ok(!f.field.busy);
  }finally{f.field.close();}
});
test('Three detached pets align on the taskbar, the middle can be carried off, the upper pet lands on the base',async()=>{
  const f=fixture();
  try{
    f.lift('cat',970,938);f.drop();
    f.lift('dragon',993,897);
    await delay(170);
    assert.ok(f.events.some(m=>m.id==='dragon'&&m.snap));
    f.drop();
    await waitUntil(()=>!f.field.busy);
    assert.equal(f.log.dragon.y,908);
    assert.equal(f.log.dragon.x,f.log.cat.x);
    f.lift('clawd',950,870);
    await delay(140);
    f.drop();
    await waitUntil(()=>!f.field.busy);
    assert.equal(f.log.clawd.y,876);
    f.move('dragon',1200,750);
    await delay(430);
    assert.equal(f.log.clawd.y,908);
    f.drop();
    await waitUntil(()=>f.log.dragon.y===940&&!f.field.busy);
    assert.equal(f.log.cat.x,f.log.clawd.x);
  }finally{f.field.close();}
});
test('Menu toss and moonwalk move the actual detached sprite, including stay-here and gravity-off',async()=>{
  for(const interact of [true,false]){
    const f=fixture();
    try{
      f.prefs.interact=interact;
      f.prefs.gravity=interact;
      const y=interact?940:430;
      f.lift('cat',1410,y);f.drop();
      const cat=f.log.cat;
      assert.equal(f.field.perform('cat','toss'),true);
      await waitUntil(()=>cat.y<y-45,750);
      await waitUntil(()=>cat.y===y&&!f.field.busy);
      assert.ok(cat.ys.every(v=>v<=y));
      const x=cat.x;
      assert.equal(f.field.perform('cat','moonwalk'),true);
      await waitUntil(()=>cat.x<x-18,1600);
      assert.equal(cat.y,y);
      f.move('cat',1375,211);
      await delay(100);
      assert.equal(cat.y,211);
      f.prefs.gravity=false;
      f.drop();
      await delay(80);
      assert.equal(cat.x,1375);
      assert.equal(f.field.perform('cat','coffee'),false);
      f.prefs.reduce=true;
      assert.ok(f.field.perform('cat','toss'));
      await delay(80);
      assert.equal(cat.y,211);
    }finally{f.field.close();}
  }
});

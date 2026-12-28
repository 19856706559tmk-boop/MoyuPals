// Offline regression tests. No desktop clients, user sessions or paid APIs required.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { stripTypeScriptTypes } from 'node:module';
import usage from '../desktop/usage.cjs';
import travel from '../desktop/travel.cjs';
import {createWalker} from '../desktop/walk.cjs';
import {stageAt,onScreen,homePoint,nearest} from '../desktop/layout.cjs';
import { features } from '../desktop/pals.cjs';
import activity from '../shared/activity.js';
import rig from '../shared/dual-mascot-rig.js';
import troupe from '../shared/troupe.js';
import behavior from '../desktop/behavior.cjs';
import { Translator } from '../shared/translator.mjs';

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
const now = Date.now();
const ctx = { Star: {} };
vm.runInNewContext(read('../antigravity/runtime/usage.js'), ctx);
const agy = ctx.Star.usage;

test('All three pets can appear alone or together', () => {
  for (const spec of ['r:c1', 'r:k1', 'r:d1', 'r:c1,k1,d1', 'quad-minis']) {
    assert.equal(rig.encodeMascotSpec(rig.parseMascotSpec(spec)), spec);
  }
});

test('All saved casts start with exactly three leads and preserve props and personal settings', () => {
  for (const mascot of ['r:c1', 'r:k1', 'r:d1', 'quad-minis', 'off']) {
    for (const habitat of ['auto', 'lamp', 'hourglass', 'cactus', 'hidden']) {
      const old = {mascot, minis:['shades'], habitat, behavior:{restMinutes:3}, positions:{cat:.75}};
      const next = troupe.opening(old);
      assert.deepEqual(rig.parseMascotSpec(next.mascot), {c:1,k:1,d:1,w:0,minis:false});
      assert.deepEqual(next.minis, []);
      assert.equal(next.habitat, habitat);
      assert.equal(next.behavior.restMinutes, 3);
      assert.equal(next.positions.cat, .75);
      assert.equal(old.mascot, mascot);
    }
  }
  assert.equal(troupe.opening().mascot, troupe.roster);
});

test('The default is calmer, and custom pacing survives upgrades and restarts',()=>{
  const old={actionIntervalSec:1.3,walkIntervalSec:5,restMinutes:7};
  const next=behavior.migrateBehavior(old);
  assert.equal(next.actionIntervalSec,1.7);
  assert.equal(next.walkIntervalSec,6);
  assert.equal(next.showSpeed,85);
  assert.equal(next.restMinutes,7);
  const custom={actionIntervalSec:2.5,walkIntervalSec:7.5};
  assert.equal(behavior.migrateBehavior(custom).actionIntervalSec,2.5);
  const explicit={...old,showSpeed:95};
  assert.equal(behavior.migrateBehavior(explicit).actionIntervalSec,1.3);
  assert.deepEqual(behavior.migrateBehavior(next),next);
});

test('Every scene in a family plays once before any repeat, even across the boundary',()=>{
  for(const family of [troupe.titles,troupe.duetTitles]){
    const keys=Object.keys(family);
    const queue=troupe.rotation(keys,()=>.5);
    let previous=null;
    for(let round=0;round<6;round++){
      const seen=keys.map(()=>queue.take());
      assert.notEqual(previous,seen[0]);
      assert.equal(new Set(seen).size,keys.length);
      previous=seen.at(-1);
    }
  }
});

test('Twelve trio scenes have coordinated parts and keep the props within the stage', () => {
  const actors = { cat:{x:320}, clawd:{x:530}, dragon:{x:60} };
  assert.equal(Object.keys(troupe.titles).length,12);
  assert.equal(troupe.plan('band', {cat:actors.cat}),null);
  for (const key of Object.keys(troupe.titles)) {
    const plan = troupe.plan(key,actors);
    assert.equal(plan.order.length,3);
    assert.equal(plan.beats[0][0],0);
    if (key === 'fish') assert.equal(plan.order[2],'cat');
    const xs = plan.order.map(id=>actors[id].x);
    const points = new Set();
    const fake = {fillRect(x,y,w,h) {
      assert.ok(x >= 0 && x+w <= 600 && y >= 0 && y+h <= 160);
      points.add(x+','+y);
    }};
    let prev = -1;
    for (const [at,...poses] of plan.beats) {
      assert.ok(at > prev && at < plan.duration);
      prev = at;
      assert.equal(poses.length,3);
      for (const [i,pose] of poses.entries()) {
        const frame = rig.buildClipLayers(plan.order[i],pose,1);
        assert.ok(frame);
      }
    }
    for (let ms=0;ms<plan.duration;ms+=50) {
      plan.offsets=troupe.motion(plan,ms,xs,600);
      troupe.paint(fake,key,ms,plan.offsets.map(o=>o.x),155,plan);
    }
    assert.ok(points.size>100,key);
  }
});

test('Two-pet choreography works either side of a busy partner and in a two-pet cast',()=>{
  const actors={clawd:{x:56},cat:{x:202},dragon:{x:362}};
  assert.equal(Object.keys(troupe.duetTitles).length,6);
  assert.equal(troupe.plan('five',{clawd:actors.clawd}),null);
  for(const key of Object.keys(troupe.duetTitles))for(const pair of [['clawd','cat'],['clawd','dragon'],['dragon','cat']]){
    const plan=troupe.plan(key,actors,pair);
    assert.equal(plan.split,pair.includes('dragon')&&pair.includes('clawd'));
    assert.equal(plan.order.length,2);
    assert.equal(plan.beats[0][0],0);
    for(const [i,row] of plan.beats.entries()) {
      assert.equal(row.length,3);
      assert.ok(row[0]<plan.duration && (!i||row[0]>plan.beats[i-1][0]));
    }
    const xs=plan.order.map(id=>actors[id].x);
    let drawings=0;
    const fake={fillRect(x,y,w,h){
      assert.ok(x>=0&&x+w<=408&&y>=0&&y+h<=160,key+' '+[x,y,w,h]);
      drawings++;
    }};
    for(let ms=0;ms<plan.duration;ms+=40){
      plan.offsets=troupe.motion(plan,ms,xs,408);
      troupe.paint(fake,key,ms,plan.offsets.map(p=>p.x),156,plan);
    }
    assert.ok(drawings>100,key);
  }
});

test('The rope clears the jumping pet and the photo finishes at the original positions',()=>{
  const actors={clawd:{x:119},cat:{x:213},dragon:{x:342}};
  const xs=[119,213,342];
  const rope=troupe.plan('rope',actors);
  for(let i=0;i<4;i++)assert.ok(troupe.motion(rope,1530+i*1100,xs,408)[1].y<=-35);
  const photo=troupe.plan('photo',actors);
  assert.deepEqual(troupe.motion(photo,photo.duration,xs,408).map(o=>o.x),xs);
});

test('Missing context is unknown. Never invent a maximum for a real token count', () => {
  assert.equal(agy.liveContext(null), null);
  assert.equal(agy.liveContext({ estimatedTokensUsed: 0, maxContextTokens: 100 }).ratio, 0);
  assert.equal(agy.liveContext({ estimatedTokensUsed: 20 }).max, null);
  assert.equal(agy.liveContext({ estimatedTokensUsed: 90n, maxContextTokens: 100n }).ratio, .9);
});

test('Codex counts only the last request and does not borrow quota for plain ChatGPT', () => {
  const data = { type: 'token_count', info: {
    model_context_window: 1000, last_token_usage: { total_tokens: 500, cached_input_tokens: 200 },
    total_token_usage: { total_tokens: 999999 },
  }, rate_limits: { limit_id:'codex', primary:{ window_minutes:300, used_percent:100, resets_at:now/1000+300 },
    secondary: { window_minutes:10080, used_percent:50, resets_at:now/1000-1 } } };
  const result = usage.codexSnapshot({ timestamp: new Date(now).toISOString(), payload:data }, now);
  assert.equal(result.context.percent, 50);
  assert.equal(result.five.left, 0);
  assert.equal(result.week, null);
  assert.deepEqual(usage.makeMonitor(false)('chatgpt'), {});
});

test('Paged Codex reader spans pages, preserves command categories and erases reused memory',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moyu-reader-'));
  const file=path.join(dir,'sample.jsonl');
  const scratch=Buffer.alloc(512*1024);
  const line=payload=>JSON.stringify({timestamp:new Date(now).toISOString(),type:'event_msg',payload});
  const tokens=line({type:'token_count',info:{model_context_window:12000,last_token_usage:{total_tokens:3000}}});
  const task=line({type:'item_completed',item:{type:'CommandExecution',output:'大'.repeat(96000),
    parsed_cmd:[{type:'read',path:'private'}]}});
  function check(rows) {
    const data=rows.join('\n');
    fs.writeFileSync(file,data);
    const events=usage.readLatest({file,size:Buffer.byteLength(data)},scratch);
    assert.equal(scratch.some(x=>x!==0),false);
    assert.equal(JSON.stringify(events).includes('private'),false);
    return events;
  }
  try {
    for (const suffix of [0,1,16342,16383,16384,16400,32751]) {
      const ev=check([tokens,task,'x'.repeat(suffix)]);
      assert.equal(usage.codexSnapshot(ev.usage,now).context.percent,25);
      assert.deepEqual(ev.action,{at:now,job:'read'});
    }
    assert.deepEqual(check([tokens,task,line({type:'task_complete'}),'']).action,{at:now,job:''});
    assert.equal(check([tokens,'x'.repeat(512*1024)]).usage,undefined);
    assert.equal(check([tokens,'{"type":"event_msg","payload":{"type":"token_count"']).usage.payload.type,'token_count');
  } finally {fs.unlinkSync(file);fs.rmdirSync(dir);}
});

test('Claude Free, missing, paid and stale data have distinct results', () => {
  const data = { at: now, context:{ used:100, max:500 }, rateLimits: [
    { kind:'five_hour', percentUsed:25 }, {kind:'seven_day', percentUsed:40},
  ] };
  assert.equal(usage.parseClaude(data, 'free', now).five.left, 75);
  assert.equal(usage.parseClaude(data, 'free', now).week, undefined);
  assert.equal(usage.parseClaude({ ...data, plan:'free' }, 'auto', now).week, undefined);
  assert.equal(usage.parseClaude(data, 'auto', now).week.left, 60);
  assert.equal(usage.parseClaude(data, 'auto', now).context.percent, 20);
  assert.equal(usage.parseClaude(null, 'free', now).five, undefined);
  assert.equal(usage.parseClaude(data, 'auto', now + 20000000).five, undefined);
});

test('Offline Claude hook can clear stale limits and reports no invented weekly bucket', async () => {
  const source = read('../claude/mod/hooks/register.ts');
  const bridge = await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
  const hooks = {};
  const out = {};
  bridge.register((name, fn) => { hooks[name] = fn; return { catch() {} }; });
  let limits = [{kind:'five_hour', percentUsed:37}, {kind:'seven_day',percentUsed:80}];
  const $ = {
    plugin:{root:'X:/example/claude/mod'}, clock:{now:async()=>now},
    fs: { read:async()=>JSON.stringify({ rateLimits:limits }), write:async(k,v)=>{out[k]=JSON.parse(v);} },
    session:{usage:async()=>({planType:'free',rateLimits:limits,context:{usedTokens:10,maxTokens:40}})},
  };
  await hooks['session.start']($, {}, async()=>({}));
  const name='X:/example/claude/quota.json';
  assert.equal(out[name].rateLimits.length, 1);
  assert.equal(out[name].context.used, 10);
  limits = [];
  await hooks['session.start']($, {}, async()=>({}));
  assert.equal(out[name].rateLimits.length, 0);
});

test('Only sustained client focus changes home, no timer or background task can switch it', () => {
  const a={kind:'openai',mode:'codex',handle:1,foreground:true};
  const b={kind:'antigravity',handle:2};
  const { choose } = travel.createFollower();
  assert.equal(choose([b,a],0),a);
  assert.equal(choose([a,b],86400000),a);
  a.foreground=false;
  assert.equal(choose([b,a],86400010),a);
  b.foreground=true;
  assert.equal(choose([a,b],86400020),a);
  assert.equal(choose([a,b],86400800),a);
  b.foreground=false;
  assert.equal(choose([b,a],86401100),a);
  assert.equal(choose([b],86408000),null);
  b.foreground=true;
  assert.equal(choose([b,a],86410000),a);
  assert.equal(choose([b,a],86411500,true),a);
  assert.equal(choose([b,a],86411600),b);
  b.foreground=false;
  assert.equal(choose([a,b],172800000),b);
});

test('Occlusion preserves the last composer and follows window displacement while covered',()=>{
  const frame={x:0,y:0,width:1200,height:850};
  const anchor={x:300,y:680,width:680,height:100};
  const last={frame,anchor,at:1000};
  assert.deepEqual(travel.rememberedComposer(last,frame,false,900000).anchor,anchor);
  assert.deepEqual(travel.rememberedComposer(last,{...frame,x:40,y:55},false,900000).anchor,{...anchor,x:340,y:735});
  assert.equal(travel.rememberedComposer(last,frame,true,900000),null);
});

test('Window duplicates, mixed display positions and fractional Antigravity reports', () => {
  const first={kind:'openai',visible:true}, second={...first,foreground:true};
  const other={kind:'antigravity',visible:true};
  assert.deepEqual(travel.firstWindowPerClient([first,second,other,first]),[second,other]);
  const both = [{...first,mode:'codex'}, {...second,mode:'chatgpt'}];
  assert.deepEqual(travel.firstWindowPerClient(both).map(travel.stopLabel), ['Codex','ChatGPT']);
  const a={x:-1200,y:10,width:1000,height:1000};
  assert.deepEqual(travel.antigravityAnchor(a,{relative:[.1,.8,.7,.1]}),{x:-1100,y:810,width:700,height:100});
  assert.equal(travel.antigravityAnchor(a,{relative:[.7,.8,.7,.1]}),null);
});

const areas=[{id:1,x:0,y:0,width:2560,height:1528,scale:1.5},
  {id:2,x:2560,y:213,width:1920,height:1032,scale:1}];
const first={kind:'openai',handle:11,anchor:{x:200,y:900,width:800,height:120}};
const second={kind:'antigravity',handle:22,anchor:{x:1400,y:900,width:800,height:120}};
const base={host:first,displays:areas,available:[first,second],hold:false,roam:true,reduce:false};
test('Level walking is linear at 12–18 seconds per screen, including interruption and retarget',()=>{
  for(const value of [0,.5,.999]){
    const walker=createWalker(()=>value);
    walker.sync(base,0);
    walker.step(0);
    walker.sync({...base,host:second},0);
    const x0=walker.state().at.x;
    const next=walker.step(50);
    assert.equal(next.at.y,900);
    const secs=areas[0].width*.05/(next.at.x-x0);
    assert.ok(secs>=12&&secs<=18);
    for(let now=100;now<3000;now+=50){
      const s=walker.step(now);
      assert.equal(s.at.y,900);
      assert.ok(s.at.x<1800);
    }
    const prev=walker.state().at;
    walker.sync({...base,host:second,hold:true},3000);
    assert.deepEqual(walker.step(50000).at,prev);
    walker.sync(base,50000);
    const back=walker.step(50050);
    assert.ok(back.at.x<prev.x && prev.x-back.at.x<11);
    assert.equal(back.direction,-1);
  }
});

test('A full desktop stroll automatically returns to the same home and honors the switch',()=>{
  const w=createWalker(()=>.65);
  w.sync(base,0);
  w.step(0);
  w.sync(base,88000);
  assert.equal(w.state().phase,'home');
  w.sync(base,151000);
  assert.equal(w.state().phase,'out');
  const home=homePoint(areas,first);
  for(let t=151000;t<=185000;t+=50) w.step(t);
  assert.equal(w.state().phase,'rest');
  assert.deepEqual(w.state().home,home);
  assert.equal(nearest(areas,w.state().at).id,2);
  w.sync(base,220000);
  for(let t=220000;t<=255000;t+=50) w.step(t);
  assert.deepEqual(w.state().at,home);
  w.sync({...base,roam:false},999000);
  assert.equal(w.state().phase,'home');
  w.request('to',{x:3000,y:400});
  w.sync({...base,roam:false},999050);
  assert.deepEqual(w.state().destination,{x:3000,y:400});
  w.sync({...base,host:second},999100);
  assert.equal(w.state().phase,'follow');
  assert.deepEqual(w.state().destination,homePoint(areas,second));
});

test('Crossing a mixed DPI seam keeps the pets on screen, without a large step',()=>{
  const w=createWalker(()=>0);
  const start={...first,anchor:{...first.anchor,y:1500}};
  w.sync({...base,host:start},0);
  w.step(0);
  w.request('to',{x:2850,y:1200});
  w.sync({...base,host:start},1);
  let previous=w.state().at;
  for(let t=50;t<=30000;t+=50){
    const p=w.step(t).at;
    const d=nearest(areas,p);
    assert.ok(p.y<=d.y+d.height);
    assert.ok(Math.hypot(p.x-previous.x,p.y-previous.y)<11);
    previous=p;
  }
  assert.deepEqual(previous,{x:2850,y:1200});
  const p=onScreen({x:0,y:0},areas[0]);
  const box=stageAt(p,areas[0]);
  assert.equal(box.y,0);
  assert.ok(box.inset>0);
  assert.ok(Math.abs(box.y+box.height-box.inset*1.5-p.y)<2);
});

test('A job stays with its pet across foreground changes, transit and concurrent work', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moyupals-'));
  const ipcMain=new EventEmitter(), app=new EventEmitter(), events=[];
  ipcMain.handle=ipcMain.on;
  let host={kind:'antigravity',foreground:true};
  const p=features({data:dir,app,ipcMain,host:()=>host,send:(_,e)=>events.push(e),fromSettings:()=>true});
  const states=new Map([['openai',{busy:true,mode:'chatgpt'}],['antigravity',{job:'search'}],['claude',{job:'plan'}]]);
  try {
    p.report(states);
    assert.deepEqual(events.at(-1).jobs,{dragon:'busy',cat:'search',clawd:'plan'});
    assert.equal(p.usage().client,'Antigravity');
    host={kind:'openai',foreground:false};
    p.report(states,true);
    assert.equal(events.at(-1).travelling,true);
    assert.equal(events.at(-1).active,false);
    assert.deepEqual(events.at(-1).jobs,events[0].jobs);
    p.report(states,true);
    assert.equal(events.length,2);
    states.delete('claude');
    states.set('antigravity',{job:''});
    p.report(states);
    assert.deepEqual(events.at(-1).jobs,{dragon:'busy'});
    assert.equal(p.usage().client,'ChatGPT');
    assert.equal(p.usage().context,undefined);
    p.report(new Map());
    assert.deepEqual(events.at(-1).jobs,{});
  } finally {app.emit('before-quit');fs.rmdirSync(dir);}
});

test('Work props match tool types. Only the category and timestamp leave the parser',()=>{
  for(const [name,job] of Object.entries({Read:'read',Bash:'terminal',Write:'code',Glob:'search',WebFetch:'web',TodoWrite:'plan',Skill:'magic',AskUserQuestion:'ask',Task:'summon'})){
    assert.equal(activity.category(name),job);
  }
  for(const key of Object.keys(activity.labels)) {
    for(const id of troupe.members) assert.ok(rig.buildClipLayers(id,activity.pose(key,1),1));
  }
  const item={type:'CommandExecution',parsed_cmd:[{type:'read',path:'private-path'}]};
  const row=JSON.stringify({timestamp:new Date(now).toISOString(),type:'event_msg',payload:{type:'item_completed',item}});
  assert.deepEqual(usage.activityFromLine(row),{at:now,job:'read'});
});

test('Context follows the active conversation and requires no external meter or quota service', () => {
  const info={cascadeId:'first', card:{closest:()=>null}, getStore:()=>({getState:()=>({
    trajectorySummaries:{summaries:{first:{contextWindowUsage:{estimatedTokensUsed:7,maxContextTokens:100}}}},
  })})};
  ctx.document = {querySelector:()=>null};
  const monitor=agy.monitor();
  assert.equal(monitor.read(info).ratio,.07);
  assert.equal(monitor.read({...info,cascadeId:'second'}),null);
  assert.equal(monitor.read({...info,cascadeId:''}),null);
  monitor.dispose();
});

test('Composer yields to a visible existing meter and mounts exactly once when it disappears', () => {
  const element = () => ({style:{setProperty(){}},classList:{toggle(){}},dataset:{},setAttribute(){},
    attachShadow(){return element();},append(child){child.parentElement=this;child.isConnected=true;},
    remove(){this.isConnected=false;this.parentElement=null;},getBoundingClientRect(){return {left:0, top:80}}});
  const existing={offsetWidth:42,offsetHeight:18};
  const box=element();
  let mounts=0;
  box.querySelector=()=>existing;
  const append=box.append;
  box.append=child=>{mounts++;append.call(box,child);};
  const card=element();
  card.isConnected=true;
  card.closest=key=>key.includes('agent-input-box')?box:card;
  const env={Star:{},document:{createElement:element,documentElement:{classList:{contains:()=>false},dataset:{}},querySelector:()=>null},
    ResizeObserver:class {observe(){} unobserve(){} disconnect(){}},getComputedStyle:()=>({visibility:'visible'})};
  vm.runInNewContext(read('../antigravity/runtime/dashboard.js'),env);
  const ui=env.Star.dashboard({panelCss:''});
  const info={card,stage:element(),cascadeId:'chat'};
  ui.setCard(info);
  assert.equal(ui.visible(),false);
  existing.offsetWidth=0;
  ui.setCard(info);
  ui.render({ratio:.07,used:7,max:100,source:'test'});
  assert.equal(ui.visible(),true);
  assert.equal(mounts,1);
  existing.offsetWidth=42;
  ui.setCard(info);
  assert.equal(ui.visible(),false);
  existing.offsetWidth=0;
  ui.setCard({...info,cascadeId:''});
  assert.equal(ui.visible(),false);
  ui.destroy();
});

if (fs.existsSync(new URL('../shared/runtime.json',import.meta.url))) {
  test('Local translation runs from a Unicode path and releases the idle worker', async () => {
    const python = JSON.parse(read('../shared/runtime.json')).python;
    const worker = new Translator(python,150);
    try {
      const zh = await worker.translate('The model is reading the files.');
      assert.match(zh,/[\u4e00-\u9fff]/);
      await assert.rejects(worker.translate('x'.repeat(4001)));
      await delay(350);
      assert.equal(worker.child,null);
    } finally {worker.stop();}
  });
}

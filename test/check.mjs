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
import { features } from '../desktop/pals.cjs';
import activity from '../shared/activity.js';
import rig from '../shared/dual-mascot-rig.js';
import troupe from '../shared/troupe.js';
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

test('Six trio scenes have three coordinated parts and draw their props within the stage', () => {
  const actors = { cat:{x:320}, clawd:{x:530}, dragon:{x:60} };
  assert.equal(Object.keys(troupe.titles).length,6);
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
    for (let ms=0;ms<plan.duration;ms+=50) troupe.paint(fake,key,ms,xs,155);
    assert.ok(points.size>100,key);
  }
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

test('A fair shared tour waits for a scene, switches on demand and skips unavailable clients', () => {
  const hosts = [{kind:'openai'},{kind:'claude',foreground:true},{kind:'antigravity'}];
  const { choose,visit } = travel.createTour(()=>0);
  assert.equal(choose(hosts,0).kind,'claude');
  assert.equal(choose(hosts,17500).kind,'claude');
  assert.equal(choose(hosts,20000,true).kind,'claude');
  assert.equal(choose(hosts,21000).kind,'openai');
  assert.equal(choose(hosts,50000).kind,'antigravity');
  assert.equal(choose(hosts,90000,false,false).kind,'antigravity');
  visit('openai');
  assert.equal(choose(hosts,90010,true).kind,'antigravity');
  assert.equal(choose(hosts,90020,false,false).kind,'openai');
  assert.equal(choose(hosts.slice(1),90030,true).kind,'claude');
  assert.equal(choose([],90040),null);
  for(let i=0;i<10;i++) assert.equal(choose(hosts.slice(0,2),100000+35000*i).kind,i%2?'openai':'claude');
});

test('Window duplicates, mixed display positions and fractional Antigravity reports', () => {
  const first={kind:'openai',visible:true}, second={...first,foreground:true};
  const other={kind:'antigravity',visible:true};
  assert.deepEqual(travel.firstWindowPerClient([first,second,other,first]),[second,other]);
  const both = [{...first,mode:'codex'}, {...second,mode:'chatgpt'}];
  assert.deepEqual(travel.firstWindowPerClient(both).map(travel.stopLabel), ['Codex','ChatGPT']);
  const tour = travel.createTour();
  assert.equal(tour.choose(both,1).mode, 'chatgpt');
  tour.visit('codex');
  assert.equal(tour.choose(both,2).mode, 'codex');
  const a={x:-1200,y:10,width:1000,height:1000}, b={x:80,y:500,width:700,height:270};
  assert.deepEqual(travel.antigravityAnchor(a,{relative:[.1,.8,.7,.1]}),{x:-1100,y:810,width:700,height:100});
  assert.equal(travel.antigravityAnchor(a,{relative:[.7,.8,.7,.1]}),null);
  assert.deepEqual(travel.tripFrame(a,b,0),a);
  assert.deepEqual(travel.tripFrame(a,b,1),b);
  assert.ok(travel.tripFrame(a,b,.5).x>a.x && travel.tripFrame(a,b,.5).x<b.x);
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

// Offline regression tests. No desktop clients, user sessions or paid APIs required.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { once, EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { stripTypeScriptTypes } from 'node:module';
import usage from '../desktop/usage.cjs';
import relay from '../shared/relay.cjs';
import rig from '../shared/dual-mascot-rig.js';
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

test('Antigravity separates 5h and weekly, retains true 0 and drops expired or disabled readings', () => {
  const pools = agy.groupsOf([{ displayName: 'Gemini', buckets: [
    { window: '5h', remaining: { case: 'remainingFraction', value: 0 } },
    { window: 'weekly', remainingFraction: 0.8 },
    { window: '7d', remainingFraction: 0.3, disabled: true },
    { window: '7d', remainingFraction: 0.5, resetTime: { seconds: BigInt(Math.floor(now / 1000) - 1) } },
    { window: '7d', remainingFraction: null },
  ] }], now);
  assert.equal(pools.length, 1);
  assert.equal(pools[0].five.fraction, 0);
  assert.equal(pools[0].week.fraction, 0.8);
  assert.equal(agy.groupsOf([{displayName:'GPT', buckets:[{remainingFraction:1}]}]).length, 0);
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

test('Relay only sends typed gestures, drops duplicate events and never reflects a signal back', async () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moyupals-'));
  const bus = new EventEmitter();
  const events = [];
  const src = relay.createRelay('openai', ev => events.push(ev), dir);
  const dst = relay.createRelay('antigravity', ev => { events.push(ev); bus.emit('received',ev); }, dir);
  try {
    const timeout = setTimeout(() => bus.emit('error', Error('Relay timeout')), 5500);
    const next = once(bus,'received');
    assert.equal(src.publish('arbitrary text'),false);
    assert.equal(src.publish('wave'),true);
    const [evt] = await next.finally(() => clearTimeout(timeout));
    assert.equal(evt.source,'openai');
    assert.equal(evt.action,'wave');
    assert.equal(src.publish('wave'),false);
    await delay(220);
    assert.equal(events.length,1);
    assert.deepEqual(Object.keys(evt).sort(),['action','at','source']);
  } finally {
    src.close();
    dst.close();
    const slot = path.join(dir,'openai.json');
    if (fs.existsSync(slot)) fs.unlinkSync(slot);
    fs.rmdirSync(dir);
  }
});

test('Unchanged English fragments do not cause repeated translation or DOM churn', async () => {
  const observers = [];
  let calls = 0, insertions = 0, flow, note;
  const body = {
    isConnected: true, offsetHeight: 12, getClientRects: () => [1], matches: () => false,
    cloneNode: () => ({ textContent: 'README.md', querySelectorAll: () => [] }),
    after(n) { insertions++; n.isConnected = true; note = n; },
  };
  const button = { isConnected: true, getAttribute: () => 'true', nextElementSibling: body };
  const scope = { contains: () => true, querySelectorAll: () => [button] };
  const sandbox = {
    Star: {}, document: { hidden: false, addEventListener() {}, removeEventListener() {},
      createElement: () => ({ setAttribute(){}, remove(){this.isConnected = false;} }) },
    IntersectionObserver: class { constructor(f) { this.seen = f; }
      observe(target){ this.seen([{target, isIntersecting:true}]); } unobserve(){} disconnect(){} },
    MutationObserver: class { constructor(f) { observers.push(f); } observe(){} disconnect(){} },
    setTimeout, clearTimeout,
  };
  vm.runInNewContext(read('../antigravity/runtime/thought.js'), sandbox);
  flow = sandbox.Star.thoughts(msg => {
    calls++;
    queueMicrotask(() => flow.receive({id:msg.id, translation:msg.text}));
    return true;
  });
  try {
    flow.sync(scope,true);
    await delay(500);
    assert.equal(calls,1);
    assert.equal(note.isConnected,false);
    observers[0]([{target:{matches:()=>true}}]);
    await delay(800);
    assert.equal(insertions,1);
    assert.equal(note.isConnected,false);
    assert.equal(calls,1);
  } finally {flow.destroy();}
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

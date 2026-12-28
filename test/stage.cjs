// Run with desktop/node_modules/electron/dist/electron.exe test/stage.cjs.
// Use the production canvas in a nearly transparent, non-focusable test window.
const {app,BrowserWindow} = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path');
const {setTimeout:delay} = require('node:timers/promises');

app.setName('MoyuPals Stage Test');
if (process.env.MOYUPALS_RENDERER !== 'gpu') app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({width:480,height:220,frame:false,show:false,transparent:true,
    focusable:false,skipTaskbar:true,alwaysOnTop:true,
    webPreferences:{backgroundThrottling:false,sandbox:true,contextIsolation:true}});
  const run = (fn,...args) => win.webContents.executeJavaScript('('+fn.toString()+')(...'+JSON.stringify(args)+')');
  await win.loadFile(path.join(__dirname,'stage.html'));
  // Hidden windows can throttle the physics clock to one update per second.
  win.setOpacity(.01);
  win.setIgnoreMouseEvents(true);
  win.showInactive();
  const snap = () => run(() => {
    const v=rig.getLayoutSnapshot();
    return {actors:v.actors.map(a=>[a.id,a.pose,a.tick,a.footY]),towers:v.towers,step:v.stackStep,
      jobs:v.jobs,actions:[...document.querySelectorAll('[data-action]')].map(e=>e.dataset.action).sort(),
      hidden:document.hidden,feature:window.feature,scene:v.scene,last:v.lastInteraction};
  });
  async function waitFor(predicate,ms) {
    const until=Date.now()+ms;
    let state;
    while (Date.now()<until) {
      state=await snap();
      if (predicate(state)) return state;
      await delay(120);
    }
    throw new Error('Stage timeout '+JSON.stringify(state));
  }
  await run(()=>{
    window.feature=false;
    window.rig=window.__agDualMascotRig.mountDualMascotStage(document.getElementById('stage'),{
      mascot:MoyuTroupe.roster,troupe:MoyuTroupe,activity:MoyuActivity,freeRoam:true,
      camp:'gpt',positions:{cat:.2,dragon:.5,clawd:.8},stacks:{},presentation:{},rainbow:'off',
      keepTowerSilhouettes:true,prismTower:true,retainFrameWhenHidden:true,onFeature:v=>window.feature=v,
      behavior:{weights:{theater:0,jump:50,toss:0}},
    });
    rig.setHabitatPreview('hidden');
    rig.setState({jobs:{cat:'search',dragon:'terminal',clawd:'plan'}});
    window.dispatchEvent(new Event('blur'));
  });
  const start = await snap();
  assert.equal(start.actors.length,3);
  assert.deepEqual(start.actions,['plan','search','terminal']);
  const running = await waitFor(v=>v.actors[0][2]>start.actors[0][2]+2,3000);
  assert.equal(running.hidden,false);
  await run(()=>rig.setState({jobs:{dragon:'terminal'}}));
  await run(()=>{
    const cat=document.querySelector('[data-mascot-id=cat]');
    for (const type of ['pointerdown','pointerup']) cat.dispatchEvent(new PointerEvent(type,
      {button:0,pointerId:50,clientX:94,clientY:200,shiftKey:true,bubbles:true}));
  });
  const pair=await waitFor(s=>s.scene?.order.length===2 && s.scene.beat>=1,3500);
  assert.deepEqual([...pair.scene.order].sort(),['cat','clawd']);
  assert.equal(pair.scene.speed,.85);
  assert.ok(pair.actions.includes('terminal'));
  await run(()=>rig.setState({jobs:{dragon:'read'}}));
  assert.equal((await snap()).scene.key,pair.scene.key);
  await run(()=>rig.setState({jobs:{dragon:'read',cat:'search'}}));
  assert.equal((await snap()).scene,null);
  await run(()=>rig.setState({jobs:{}}));
  await run(()=>rig.teamCue('rope'));
  const jump=await waitFor(s=>s.scene?.key==='rope' && s.scene.offsets?.[1]?.y<-28,4700);
  assert.equal(jump.scene.order.length,3);
  console.log('PASS two idle actors play while a third works, task interruption, long rope jump');
  await run(()=>rig.setState({travelling:true,camp:'gemini',jobs:{cat:'read',dragon:'terminal'}}));
  const moving=await snap();
  assert.ok(moving.actors.every(a=>a[1]==='walk' && a[3]===0));
  assert.deepEqual(moving.actions,['read','terminal']);
  assert.deepEqual(moving.jobs,{cat:'read',dragon:'terminal'});
  await run(()=>rig.setState({travelling:false,jobs:{}}));
  assert.ok(await run(()=>rig.stackTrio()));
  await waitFor(s=>s.towers.some(t=>t.length===2),5000);
  await run(()=>rig.setState({jobs:{dragon:'code'}}));
  const interrupted=await snap();
  assert.equal(interrupted.step,null);
  assert.equal(interrupted.feature,false);
  assert.deepEqual(interrupted.towers,[]);
  assert.ok(interrupted.actions.includes('code'));
  console.log('PASS concurrent jobs, continued animation on blur, travel, new task interruption');
  await run(()=>rig.setState({jobs:{}}));
  assert.ok(await run(()=>rig.stackTrio()));
  const full=await waitFor(s=>s.step===3,7500);
  assert.equal(full.feature,true);
  assert.deepEqual([...full.towers[0]].sort(),['cat','clawd','dragon']);
  assert.equal(new Set(full.actors.map(a=>a[3])).size,3);
  const ground=await waitFor(s=>!s.step,9500);
  assert.deepEqual(ground.towers,[]);
  assert.equal(ground.feature,false);
  console.log('PASS three distinct heights, clean descent and walking resumed');
  await run(()=>{
    rig.dispose();
    // No manual actions on this second stage. Let the random timers run.
    window.rig=window.__agDualMascotRig.mountDualMascotStage(document.getElementById('stage'),{
      mascot:MoyuTroupe.roster,troupe:MoyuTroupe,activity:MoyuActivity,freeRoam:true,
      camp:'gemini',positions:{cat:.2,dragon:.5,clawd:.8},presentation:{},stacks:{},
      keepTowerSilhouettes:true,prismTower:true,retainFrameWhenHidden:true,
      onFeature:v=>window.feature=v,
    });
    rig.setHabitatPreview('hidden');
  });
  const randomTower=await waitFor(s=>s.step===3,48000);
  assert.equal(randomTower.towers[0].length,3);
  console.log('PASS automatic trio stack with default timing');
  await run(()=>{
    rig.dispose();
    window.rig=window.__agDualMascotRig.mountDualMascotStage(document.getElementById('stage'),{
      mascot:MoyuTroupe.roster,troupe:MoyuTroupe,activity:MoyuActivity,freeRoam:true,camp:'gpt',
      positions:{cat:.2,dragon:.5,clawd:.8},stacks:{},presentation:{},rainbow:'off',
      keepTowerSilhouettes:true,prismTower:true,retainFrameWhenHidden:true,
    });
    rig.setHabitatPreview('hidden');
    rig.setState({jobs:{dragon:'terminal'}});
  });
  const autoDuo=await waitFor(s=>s.scene?.order.length===2,26000);
  assert.deepEqual([...autoDuo.scene.order].sort(),['cat','clawd']);
  assert.ok(autoDuo.actions.includes('terminal'));
  console.log('PASS spontaneous pairing alongside an active client');
  await run(()=>rig.dispose());
  app.exit(0);
}).catch(e=>{console.error(e);app.exit(1);});

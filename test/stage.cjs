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
  await run(()=>rig.teamCue('photo'));
  const badges=await run(async()=>{
    await new Promise(done=>setTimeout(done,170));
    return [...document.querySelectorAll('.moyu-show-job')].map(tag=>{
      const rect=tag.getBoundingClientRect();
      return {id:tag.dataset.owner,text:tag.textContent,z:+getComputedStyle(tag).zIndex,
        left:rect.left,right:rect.right,top:rect.top};
    }).sort((a,b)=>a.left-b.left);
  });
  assert.equal(badges.length,3);
  assert.deepEqual(badges.map(v=>v.text),['搜索中','运行命令','列计划']);
  assert.ok(badges.every((v,i)=>v.z>42 && v.top>=0 && v.left>=0 && v.right<=480 &&
    (!i||v.left>badges[i-1].right)));
  // Inspect the gap between performances. A spectator can legitimately
  // show the short "done" badge once the next scene has begun.
  await run(()=>{rig.teamCue('wave');rig.setState({jobs:{}});});
  assert.equal(await run(()=>document.querySelectorAll('.moyu-show-job').length),0);
  await run(()=>rig.performCharacter('cat','catRub'));
  const hug=await waitFor(v=>v.scene?.key==='catRub'&&v.actors.filter(a=>a[1]==='catRub').length===2,4000);
  assert.ok(hug.scene.order.includes('cat'));
  assert.ok(hug.scene.offsets[1].x-hug.scene.offsets[0].x<=53);
  await run(()=>{rig.teamCue('wave');});
  console.log('PASS three separate work labels and a menu cuddle with the nearest partner');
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
  // Detaching the middle pet must not leave an invisible obstacle. Docking
  // during a pull, or starting a job, must clear both props and transforms.
  await run(()=>{
    rig.outside({id:'dragon',action:'idle',restore:true});
    rig.teamCue('tug');
  });
  const ropePaint=await waitFor(v=>v.scene?.key==='tug' && v.scene.beat>=2,3600);
  const [left,right]=ropePaint.scene.offsets;
  assert.ok(left.x<240 && right.x>240 && left.y===0 && right.y===0);
  const marks=()=>run(()=>{
    const fx=document.querySelector('.ag-v2-chroma-fx');
    if(!fx.width)return [];
    const rgba=fx.getContext('2d').getImageData(0,0,fx.width,fx.height).data;
    const rows=[];
    for(let k=0;k<rgba.length;k+=4){
      if(rgba[k]===202&&rgba[k+1]===134&&rgba[k+2]===68)
        rows.push(Math.floor(k/4/fx.width)*160/fx.height);
    }
    return rows;
  });
  const rows=await marks();
  assert.ok(rows.length>25 && Math.min(...rows)>130 && Math.max(...rows)<158);
  await run(()=>rig.outside({id:'dragon',action:'dock',cx:240,dy:0}));
  assert.equal((await snap()).scene,null);
  assert.equal((await marks()).length,0);
  await run(()=>{rig.setState({jobs:{dragon:'code'}});rig.teamCue('tug');});
  const match=await waitFor(v=>v.scene?.key==='tug' && v.scene.beat>=2,4900);
  assert.ok(match.scene.offsets.every(a=>a.x<175) || match.scene.offsets.every(a=>a.x>305));
  assert.ok(match.actions.includes('code') && (await marks()).length>25);
  await run(()=>rig.setState({jobs:{dragon:'code',clawd:'read'}}));
  assert.equal((await snap()).scene,null);
  assert.equal((await marks()).length,0);
  await run(()=>rig.setState({jobs:{}}));
  console.log('PASS tug with an absent middle pet, low rope, docking, work and cancellation');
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

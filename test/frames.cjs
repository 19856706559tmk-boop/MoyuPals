// Compare the same animation under both compositors on the same Windows desktop.
// Run "npm run test:frames" inside desktop, optionally with "-- --gpu".
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const path=require('node:path');
const gpu=process.argv.includes('--gpu');
if (!gpu) app.disableHardwareAcceleration();
app.setName('MoyuPals Frame Test');
app.whenReady().then(async()=>{
  const win=new BrowserWindow({width:408,height:270,frame:false,transparent:true,
    show:false,skipTaskbar:true,focusable:false,alwaysOnTop:true,
    webPreferences:{backgroundThrottling:false,sandbox:true,contextIsolation:true}});
  await win.loadFile(path.join(__dirname,'stage.html'));
  // Windows limits animation callbacks to 1 Hz for completely hidden windows.
  win.setIgnoreMouseEvents(true);
  win.setOpacity(.02);
  win.showInactive();
  const measure=async eco=>win.webContents.executeJavaScript('('+ (async function(eco){
    const stage=document.getElementById('stage');
    const frames=[],draws=[],dragFrames=[];
    const troupe={...MoyuTroupe,paint(...args){
      const now=performance.now();
      if(!draws.length || now-draws.at(-1)>2) draws.push(now);
      MoyuTroupe.paint(...args);
    }};
    const rig=window.__agDualMascotRig.mountDualMascotStage(stage,{
      mascot:troupe.roster,troupe,activity:MoyuActivity,freeRoam:true,
      camp:'gpt',positions:{cat:.21,dragon:.5,clawd:.79},stacks:{},presentation:{},rainbow:'on',
      keepTowerSilhouettes:true,prismTower:true,retainFrameWhenHidden:true,
      behavior:{weights:{theater:0,jump:0,toss:0}},eco:()=>eco,
    });
    const sleep=ms=>new Promise(done=>setTimeout(done,ms));
    const stats=samples=>{
      const steps=samples.slice(1).map((t,i)=>t-samples[i]).sort((a,b)=>a-b);
      const p95=steps[Math.floor(steps.length*.95)];
      return {samples:samples.length,rate:Math.round(10000*steps.length/(samples.at(-1)-samples[0]))/10,
        p95ms:Math.round(p95*10)/10,over50ms:steps.filter(n=>n>50).length};
    };
    try {
      rig.setHabitatPreview('hidden');
      await sleep(350);
      let painting=true;
      const loop=t=>{ if(painting){frames.push(t);requestAnimationFrame(loop);} };
      requestAnimationFrame(loop);
      rig.teamCue('fireworks');
      await sleep(5400);
      painting=false;
      const lead=stage.querySelector('[data-mascot-id=cat]');
      const fire=(type,x,y)=>lead.dispatchEvent(new PointerEvent(type,{
        pointerId:22,button:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:y,bubbles:true,
      }));
      const t0=performance.now();
      const before=lead.style.transform;
      fire('pointerdown',80,250);
      let moved=false;
      await new Promise(done=>{
        const drag=time=>{
          const p=Math.max(0,(time-t0)/1200);
          fire('pointermove',80+180*p,250-80*Math.sin(Math.PI*p));
          if (lead.style.transform!==before) moved=true;
          dragFrames.push(time);
          if (p>=1) done(); else requestAnimationFrame(drag);
        };
        requestAnimationFrame(drag);
      });
      fire('pointerup',260,250);
      return {eco,display:stats(frames),fireworks:stats(draws),drag:stats(dragFrames),moved};
    } finally {rig.dispose();}
  }).toString()+')('+eco+')');
  for(const eco of [true,false]){
    const result=await measure(eco);
    console.log(JSON.stringify({gpu,...result}));
    assert.ok(result.moved && result.drag.samples>10);
    assert.ok(result.fireworks.samples>20);
  }
  app.exit(0);
}).catch(e=>{console.error(e);app.exit(1);});

// Exercise the complete cast, mini-only ensembles, work interruptions, and
// reactions in the production animation engine. Does not read the desktop.
const {app,BrowserWindow}=require('electron');
const path=require('node:path');
const assert=require('node:assert/strict');
app.disableHardwareAcceleration();
app.setName('MoyuPals Ensemble Test');
app.whenReady().then(async()=>{
  const win=new BrowserWindow({width:408,height:270,frame:false,show:false,transparent:true,
    focusable:false,skipTaskbar:true,alwaysOnTop:true,
    webPreferences:{sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const errors=[];
  win.webContents.on('console-message',(_event,details)=>{if(details.level==='error')errors.push(details.message);});
  await win.loadFile(path.join(__dirname,'stage.html'));
  win.setIgnoreMouseEvents(true);
  win.setOpacity(.01);
  win.showInactive();
  const results=await win.webContents.executeJavaScript('('+(async function(){
    const root=document.querySelector('#stage');
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const results=[];
    for(const [mascot,ids] of [['quad-minis',['cowboy','shades','wizard']],['quad',[]],['r:+m',['shades','wizard']]]){
      const rig=__agDualMascotRig.mountDualMascotStage(root,{mascot,miniCrabIds:ids,
        troupe:MoyuTroupe,activity:MoyuActivity,freeRoam:true,camp:'gpt',positions:{},stacks:{},presentation:{},
        behavior:{showSpeed:120,weights:{toss:0,jump:0}},keepTowerSilhouettes:true});
      rig.setHabitatPreview('hidden');
      const snap=()=>rig.getLayoutSnapshot();
      const items=[...root.querySelectorAll('[data-mascot-id],[data-mini-crab]')];
      const leader=snap().actors[0]||snap().minis[0];
      rig.encounter({type:'mouse',speed:1.2,x:leader.worldCx-10,y:-18});
      if(snap().lastInteraction.type!=='desktop-mouse')throw Error('no response to near mouse');
      for(const dx of [30,-22,33])rig.encounter({type:'mouse',x:leader.worldCx+dx,y:-20,speed:.4});
      if(snap().lastInteraction.type!=='desktop-tease')throw Error('no reaction to repeated direction changes');
      if(mascot==='quad-minis'){
        await wait(300);
        rig.teamCue('yarn');
        rig.setState({jobs:{dragon:'terminal'}});
        if(snap().scene||snap().jobs.dragon!=='terminal')throw Error('task did not interrupt');
        rig.setState({jobs:{}});
      }
      for(const key of Object.keys(MoyuTroupe.groupTitles)){
        rig.teamCue(key);
        const start=snap().scene;
        if(start?.key!==key || start.order.length!==items.length)throw Error(key+' incorrect roles');
        await wait(1170);
        const scene=snap().scene;
        if(scene?.key!==key || scene.beat<1 || scene.offsets?.length!==items.length)throw Error('incomplete '+key);
        const xs=items.map(e=>{
          const r=e.getBoundingClientRect();
          if(!r.width||!r.height||r.bottom<30||r.left+r.width/2<12||r.left+r.width/2>396)throw Error('out of bounds '+key);
          // The mini canvases tilt around the feet, 10px below their centre.
          const matrix=new DOMMatrixReadOnly(getComputedStyle(e).transform);
          return r.left+r.width/2+(e.dataset.miniCrab ? matrix.c*10 : 0);
        });
        if(new Set(xs).size!==items.length)throw Error('overlap '+key);
        for(const {x} of scene.offsets)if(!xs.some(cx=>Math.abs(cx-x)<2))throw Error('motion missing '+JSON.stringify({xs,scene}));
        results.push([mascot,key,items.length]);
      }
      rig.dispose();
    }
    const auto=__agDualMascotRig.mountDualMascotStage(root,{mascot:'quad-minis',
      troupe:MoyuTroupe,activity:MoyuActivity,freeRoam:true,camp:'gpt',positions:{},stacks:{},presentation:{},
      behavior:{weights:{jump:0,toss:0,gesture:0,effect:0,snack:0,theater:45}},keepTowerSilhouettes:true});
    auto.setState({jobs:{dragon:'terminal'}});
    const start=performance.now();
    while(performance.now()-start<24000){
      const frame=auto.getLayoutSnapshot();
      if(frame.scene?.order.length===6 && !frame.scene.order.includes('dragon')&&
          frame.scene.order.includes('whale')&&frame.jobs.dragon==='terminal')break;
      await wait(100);
    }
    if(auto.getLayoutSnapshot().scene?.order.length!==6)throw Error('six friends did not start automatically');
    auto.dispose();
    return results;
  }).toString()+')()');
  assert.equal(results.length,18);
  assert.deepEqual(errors,[]);
  console.log('PASS 18 performances, seven, four and two minis. Automatic six while one works. Cursor play and work interruption.');
  app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});

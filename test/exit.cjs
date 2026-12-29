// node test/exit.cjs after installation. Exercise the real menu, independently
// of the user's running app, profile, clients and plugin configuration.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {setTimeout:delay} = require('node:timers/promises');

if (!process.versions.electron) {
  const exe=process.env.MOYU_TEST_ELECTRON || path.resolve(__dirname,'../desktop/node_modules/electron/dist/electron.exe');
  const root=fs.realpathSync(os.tmpdir());
  const dir=fs.mkdtempSync(path.join(root,'moyupals-exit-'));
  try {
    for (const action of ['all','last','normal','drag','tower','fall','wide','second','auto','tug']) {
      const child=spawnSync(exe,[__filename,action],{windowsHide:true,timeout:23000,encoding:'utf8',
        env:{...process.env,MOYU_TEST_DIR:dir}});
      assert.ifError(child.error);
      assert.equal(child.status,['all','last'].includes(action)?42:0,child.stderr||child.stdout);
      if(child.stdout.trim())console.log(child.stdout.trim());
      console.log('PASS',action,child.status);
    }
  } finally {
    if (path.dirname(fs.realpathSync(dir))===root && path.basename(dir).startsWith('moyupals-exit-')) {
      fs.rmSync(dir,{recursive:true,force:true});
    }
  }
} else {
  const {app,BrowserWindow} = require('electron');
  const dir=process.env.MOYU_TEST_DIR;
  assert.ok(dir && fs.existsSync(dir));
  app.setPath('appData',dir);
  require('../shared/profile.cjs').localDir=dir;
  const winApi=require('../desktop/windows.cjs');
  require('../desktop/composer.cjs').desktopIcons=()=>[];
  winApi.watchClientWindow=()=>()=>{};
  winApi.clientTheme=()=> 'dark';
  winApi.watchMenuMouseDown=()=>()=>{};
  winApi.ledges=()=>[];
  const available={kind:'openai',handle:1n,foreground:true,mode:'chatgpt',anchor:{x:120,y:550,width:800,height:80}};
  let busy=true;
  require('../desktop/stations.cjs').stations=()=>({
    read:()=>({count:1,status:new Map([['openai',{mode:'chatgpt',busy}]]),visible:[available]}),
    close:()=>delay(80),
  });
  app.on('browser-window-created',(_,win)=>win.setOpacity(.01));
  const mode=process.argv[2];
  if(mode==='tug')available.blocked={x:160,y:512,width:720,height:38};
  let clockOffset=0;
  if(mode==='auto'){
    const wall=Date.now;
    Date.now=()=>wall()+clockOffset;
    Math.random=()=>.2;
    busy=false;
  }
  if(mode==='second')app.whenReady().then(()=>{
    const {screen}=require('electron');
    const second=screen.getAllDisplays().find(d=>d.id!==screen.getPrimaryDisplay().id);
    if(!second){app.exit(0);return;}
    const area=screen.dipToScreenRect(null,second.workArea);
    available.anchor={x:area.x+area.width/2-400,y:area.y+area.height*.75,width:800,height:72};
  });
  let pointer={x:340,y:340},held=true;
  const drawn=new Map();
  let box;
  if(mode==='drag'||mode==='tower'||mode==='fall'||mode==='tug'){
    const move=winApi.moveStage;
    winApi.moveStage=(handle,rect)=>{box=rect;return move(handle,rect);};
    require('electron').Menu.prototype.popup=function(options){
      global.testPopup=this;
      options.callback();
    };
    winApi.pointer=()=>pointer;
    winApi.pressed=()=>held;
    const surfaces=require('../desktop/surface.cjs');
    const create=surfaces.createSprite;
    surfaces.createSprite=(owner,receive)=>{
      const sprite=create(owner,receive);
      const info={receive,steps:[]};
      drawn.set(sprite,info);
      return {
        paint(frame,scale,x,y){
          info.green=frame.data.some((v,i,d)=>i%4===0&&v===100&&d[i+1]===255&&d[i+2]===207&&d[i+3]===255);
          Object.assign(info,{scale,x,y,busy:frame.busy,visible:frame.data.some((a,i)=>i%4===3&&a>0)});
          if(mode==='fall'||mode==='tug')frame.data.fill(0); // Keep the timed surface click-through.
          sprite.paint(frame,scale,x,y);
        },
        move(x,y){
          Object.assign(info,{x,y});
          sprite.move(x,y);
          if(mode==='fall')info.steps.push({t:performance.now(),y});
        },
        close(){drawn.delete(sprite);sprite.close();}
      };
    };
  }
  require('../desktop/main.cjs');

  async function verify() {
    let overlay;
    for(let i=0;i<120;i++){
      await delay(50);
      overlay=BrowserWindow.getAllWindows().find(w=>w.isVisible() && !w.webContents.isLoading());
      if(overlay)break;
    }
    assert.ok(overlay);
    const run=(fn,...args)=>overlay.webContents.executeJavaScript('('+fn.toString()+')(...'+JSON.stringify(args)+')');
    const cast=()=>run(()=>[...document.querySelectorAll('[data-mascot-id],[data-mini-crab]')]
      .map(n=>n.dataset.mascotId||n.dataset.miniCrab).sort());
    const trio=['cat','clawd','dragon'];
    assert.deepEqual(await cast(),trio);
    if(mode==='normal') {app.quit();return;}
    const menu=async(actor,branch)=>{
      const labels=await run(async(id,branch)=>{
        const node=document.querySelector('[data-mascot-id="'+id+'"],[data-mini-crab="'+id+'"]');
        node.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,button:2,clientX:180,clientY:200}));
        const root=document.getElementById('companion-menu');
        for(let i=0;i<100&&root.hidden;i++) await new Promise(r=>setTimeout(r,20));
        const list=()=>[...root.querySelectorAll('button')];
        const parent=list().find(b=>b.textContent===branch);
        if(!parent || parent.offsetTop+parent.offsetHeight>root.clientHeight)throw Error('Menu out of view: '+branch);
        parent.click();
        return list().filter(b=>!b.disabled && !b.hasAttribute('data-back')).map(b=>b.textContent);
      },actor,branch);
      return labels;
    };
    const pick=async label=>{
      await run(label=>{
        const item=[...document.querySelectorAll('#companion-menu button')].find(b=>!b.disabled&&b.textContent===label);
        if(!item)throw Error('Missing menu item '+label);
        setTimeout(()=>item.click(),30);
        return true;
      },label);
      await delay(200);
    };
    const exitOne=async id=>{
      const choices=await menu(id,'退出宠物');
      assert.ok(choices[0].startsWith('退出这只'));
      assert.equal(choices.at(-1),'全部退出');
      await pick(choices[0]);
    };
    if(mode==='tug'){
      const snap=()=>run(()=>stage.snapshot());
      const home=overlay.getBounds();
      await menu('cat','本次登场');
      await pick('全员登场');
      await delay(380);
      const before=await snap();
      const desk=before.actors.find(a=>a.id==='dragon').worldCx;
      await menu('cat','伙伴互动');
      await pick('双宠小剧场');
      await pick('拔河较劲');
      const active=await snap();
      assert.equal(active.scene?.key,'tug');
      assert.equal(active.scene.order.length,2);
      assert.ok(!active.scene.order.includes('dragon'));
      assert.ok(overlay.getBounds().width>home.width,'make space beside the group');
      await run(ms=>{
        const time=performance.now.bind(performance);
        performance.now=()=>time()+ms;
      },active.scene.duration/2/active.scene.speed);
      await delay(250);
      const match=await snap();
      assert.equal(match.jobs.dragon,'busy');
      assert.equal(match.actors.find(a=>a.id==='dragon').worldCx,desk);
      const hands=match.scene.order.map(id=>match.actors.find(a=>a.id===id).rect.left+48);
      assert.ok(hands[1]-hands[0]>=64);
      assert.ok(hands.every(x=>x>=28&&x<overlay.getBounds().width-28));
      assert.ok(hands[1]<match.scene.offset || hands[0]>match.scene.offset+408,'clear of the occupied stage');
      await run(()=>{
        const time=performance.now.bind(performance);
        performance.now=()=>time()+16000;
      });
      await delay(480);
      assert.equal((await snap()).scene,null);
      assert.deepEqual(overlay.getBounds(),home);
      assert.equal(await run(()=>document.documentElement.hasAttribute('data-trail')),false);
      for (const [title,key] of [['一起跳长绳','rope'],['多米诺接力','domino'],['挤一把小伞','rain']]){
        await menu('cat','伙伴互动');
        await pick('三宠小剧场');
        await pick(title);
        const act=await snap();
        assert.equal(act.scene?.key,key);
        assert.equal(act.scene.order.length,3);
        assert.ok(overlay.getBounds().width>home.width);
        await run(ms=>{
          const now=performance.now.bind(performance);
          performance.now=()=>now()+ms;
        },act.scene.duration/2/act.scene.speed);
        await delay(200);
        const mid=await snap();
        const centers=mid.scene.order.map(id=>mid.actors.find(a=>a.id===id).rect.left+48);
        assert.ok(centers.every(x=>x<mid.scene.offset || x>mid.scene.offset+408));
        assert.equal(await run(()=>document.querySelectorAll('.moyu-show-job').length),1);
        await menu('cat','伙伴互动');
        await pick('结束小剧场');
        assert.equal((await snap()).scene,null);
        assert.deepEqual(overlay.getBounds(),home);
      }
      console.log('PASS seven pets, rope, domino, umbrella and manual return');
      await menu('cat','伙伴互动');
      await pick('双宠小剧场');
      await pick('拔河较劲');
      const second=await snap();
      assert.equal(second.scene?.key,'tug');
      const id=second.scene.order[0];
      held=true;
      pointer={x:box.x+150,y:box.y+88};
      await run(id=>{
        const pet=document.querySelector('[data-mascot-id="'+id+'"]');
        const r=pet.getBoundingClientRect();
        for(const [type,dx] of [['pointerdown',0],['pointermove',27]])pet.dispatchEvent(new PointerEvent(type,{
          button:0,buttons:1,pointerId:24,clientX:r.left+48+dx,clientY:r.bottom-15,bubbles:true}));
      },id);
      await delay(300);
      const after=await snap();
      assert.equal(after.scene,null);
      assert.ok(after.outside.includes(id));
      assert.equal(drawn.size,1);
      assert.deepEqual(overlay.getBounds(),home);
      assert.equal(await run(()=>document.querySelector('.ag-v2-chroma-fx').width),0);
      held=false;
      await delay(190);
      console.log('PASS crowded tug, stationary worker, both ends on screen, drag interruption and overlay restoration');
      app.quit();return;
    }
    if(mode==='auto'){
      const original=overlay.getBounds();
      clockOffset=79000;
      await delay(1220);
      const start=await run(()=>stage.snapshot().scene);
      assert.ok(start?.width>600,'automatic departure');
      busy=true;
      await delay(760);
      const after=await run(()=>stage.snapshot());
      assert.equal(after.jobs.dragon,'busy');
      assert.ok(!after.scene||after.scene.phase==='return');
      await delay(2450);
      assert.equal(await run(()=>stage.snapshot().scene),null);
      assert.deepEqual(overlay.getBounds(),original);
      console.log('PASS automatic departure, work recall and restored footprint');
      app.quit();return;
    }
    if(mode==='wide'||mode==='second'){
      await delay(450);
      const home=overlay.getBounds();
      const display=require('electron').screen.getDisplayMatching(home);
      const original=await run(()=>stage.snapshot().actors.map(a=>a.rect.left));
      await menu('cat','伙伴互动');
      await pick('横屏大冒险');
      await pick('蘑菇障碍赛');
      const first=await run(()=>stage.snapshot());
      assert.equal(first.scene?.key,'hurdles');
      assert.equal(first.jobs.dragon,'busy');
      assert.ok(Math.abs(overlay.getBounds().width-display.workArea.width)<=2,JSON.stringify(overlay.getBounds()));
      assert.equal(first.stageWidth,408);
      assert.ok(Math.abs(first.scene.width-display.workArea.width)<=2);
      assert.equal(await run(()=>getComputedStyle(document.getElementById('stage')).overflow),'visible');
      await run(()=>{
        const original=performance.now.bind(performance);
        window.testOffset=0;
        performance.now=()=>original()+window.testOffset;
      });
      const seen=[[],[],[]];
      let hops=0;
      for(let i=0;i<120;i++){
        const snap=await run(()=>{
          window.testOffset+=330;
          const frame=stage.snapshot();
          if(!frame.scene)return null;
          if(!frame.scene.offsets.every(o=>Number.isFinite(o.x)&&Number.isFinite(o.y)))
            throw Error('Invalid coordinates on the '+frame.scene.phase+' leg');
          return {coords:frame.actors.map(a=>a.rect.left+48),leap:frame.scene.offsets?.some(p=>p.y<-27)};
        });
        if(!snap)break;
        snap.coords.forEach((x,j)=>seen[j].push(x));
        if(snap.leap)hops++;
        await delay(58);
      }
      const left=Math.min(...seen.flat()),right=Math.max(...seen.flat());
      assert.ok(left<48 && right>display.workArea.width-48,'missed edge '+[left,right,display.workArea.width]);
      assert.ok(hops>2 && seen.every(xs=>Math.max(...xs)-Math.min(...xs)>display.workArea.width*.6));
      await delay(260);
      assert.deepEqual(overlay.getBounds(),home);
      const after=await run(()=>stage.snapshot());
      assert.equal(after.scene,null);
      const final=after.actors.map(a=>a.rect.left);
      assert.ok(final.every((x,i)=>Math.abs(x-original[i])<3),JSON.stringify({original,final,home,left,right}));
      assert.equal(await run(()=>document.querySelector('.ag-v2-chroma-fx').width),0);
      console.log('PASS left/right footprint',left,right,display.workArea.width,'hops',hops);
      app.quit();return;
    }
    if(mode==='fall'){
      const screens=require('../desktop/layout.cjs').displaysFor(require('electron').screen);
      const stats=[];
      for(const [i,area] of screens.slice(0,2).entries()){
        const s=area.scale;
        const target=Math.round(area.y+area.height-81*s);
        held=true;
        pointer={x:area.x+area.width-105,y:area.y+Math.round(80*s)};
        await run(id=>{
          const el=document.querySelector('[data-mascot-id="'+id+'"]');
          const r=el.getBoundingClientRect();
          const fire=(type,dx)=>el.dispatchEvent(new PointerEvent(type,
            {button:0,buttons:1,pointerId:22,clientX:r.left+48+dx,clientY:r.bottom-15,bubbles:true}));
          fire('pointerdown',0);fire('pointermove',16);
          window.finishFall=()=>fire('pointerup',16);
        },i?'dragon':'cat');
        await delay(235);
        const pet=[...drawn.values()].at(-1);
        assert.equal(pet?.scale,s);
        const start=pet.y;
        pet.steps.length=0;
        held=false;
        await run(()=>finishFall());
        await delay(1700);
        assert.equal(pet.y,target,'landed on work area');
        // Measure actual Win32 moves while the pet is descending, excluding
        // slow subpixel movement at release and the turnaround at impact.
        const end=pet.steps.findIndex(p=>p.y>=target-1);
        assert.ok(end>0,'no floor contact');
        const moves=pet.steps.slice(0,end+1).filter(p=>p.y>=start+80*s);
        const gaps=moves.slice(1).map((p,j)=>p.t-moves[j].t).sort((a,b)=>a-b);
        const px=moves.slice(1).map((p,j)=>p.y-moves[j].y);
        assert.ok(gaps.length && px.every(d=>d>0));
        const ms=n=>Math.round(n*10)/10;
        stats.push({scale:s,moves:moves.length,meanMs:ms((moves.at(-1).t-moves[0].t)/gaps.length),
          p95ms:ms(gaps[Math.ceil(.95*gaps.length)-1]),maxPx:Math.max(...px)});
      }
      console.log('Native gravity',JSON.stringify(stats));
      for(const report of stats){
        assert.ok(report.meanMs<22 && report.p95ms<32,'irregular or low-rate fall '+JSON.stringify(report));
      }
      app.quit();return;
    }
    if(mode==='tower'){
      const {support}=require('../shared/bodies.js');
      const s=box.width/408;
      const snap=()=>run(()=>stage.snapshot());
      const start=async(id,target)=>{
        held=true;
        const peer=(await snap()).actors.find(a=>a.id===target);
        const tx=box.x+peer.worldCx*s;
        const ty=box.y+box.height+(peer.footY-support(target)-box.inset)*s;
        pointer={x:tx+20*s,y:ty-26*s};
        await run(id=>{
          const el=document.querySelector('[data-mascot-id="'+id+'"]');
          const r=el.getBoundingClientRect();
          const fire=(type,dx)=>el.dispatchEvent(new PointerEvent(type,
            {button:0,buttons:1,pointerId:67,clientX:r.left+r.width/2+dx,clientY:r.bottom-15,bubbles:true}));
          fire('pointerdown',0);fire('pointermove',22);
          window.finishDrag=()=>fire('pointerup',22);
        },id);
        await delay(235);
        const item=[...drawn.values()].at(-1);
        assert.ok(item?.green,'lock indicator on '+target);
        assert.ok(Math.abs(item.x+48*s-tx)<4*s,'magnet pulled towards '+target);
      };
      const release=async()=>{
        held=false;
        await run(()=>finishDrag());
        await delay(330);
      };
      await start('cat','dragon');
      await release();
      assert.deepEqual((await snap()).towers,[['dragon','cat']]);
      await start('clawd','cat');
      await release();
      const full=await snap();
      assert.deepEqual(full.towers,[['dragon','cat','clawd']]);
      assert.equal(full.jobs.dragon,'busy');
      assert.ok(await run(()=>document.querySelector('[data-mascot-id=dragon]').dataset.carryLabel));
      assert.equal(drawn.size,0);
      held=true;
      pointer={x:box.x+box.width+100,y:box.y+98};
      await run(()=>{
        const el=document.querySelector('[data-mascot-id=cat]');
        const r=el.getBoundingClientRect();
        for(const [type,dx] of [['pointerdown',0],['pointermove',42]])el.dispatchEvent(new PointerEvent(type,
          {button:0,buttons:1,pointerId:71,clientX:r.left+48+dx,clientY:r.bottom-15,bubbles:true}));
      });
      await delay(360);
      assert.deepEqual((await snap()).towers,[['dragon','clawd']]);
      held=false;
      await delay(90);
      assert.ok(drawn.size===1);
      console.log('PASS green magnet hint, two manual landings on working pet, gravity after removing middle');
      app.quit();return;
    }
    if(mode==='drag'){
      await menu('cat','本次登场');
      await pick('全员登场');
      const displays=require('../desktop/layout.cjs').displaysFor(require('electron').screen);
      const home=overlay.getBounds();
      for(const [index,id] of ['whale','wizard','dragon'].entries()){
        held=true;
        const area=displays[index%displays.length];
        pointer={x:area.x+area.width-130,y:area.y+100+index*65};
        await run(id=>{
          const el=document.querySelector('[data-mascot-id="'+id+'"],[data-mini-crab="'+id+'"]');
          const rect=el.getBoundingClientRect();
          const fire=(type,dx)=>el.dispatchEvent(new PointerEvent(type,
            {button:0,buttons:1,pointerId:55,clientX:rect.left+rect.width/2+dx,clientY:rect.bottom-15,bubbles:true}));
          fire('pointerdown',0);
          fire('pointermove',25);
          window.endTestDrag=()=>fire('pointerup',25);
        },id);
        await delay(240);
        assert.equal(drawn.size,index+1);
        const placed=[...drawn.values()].at(-1);
        assert.ok(placed.visible,id+' created a painted native sprite');
        assert.equal(placed.scale,area.scale);
        const other=displays[(index+1)%displays.length];
        pointer={x:other.x+other.width-170,y:other.y+other.height-200-index*120};
        await delay(140);
        assert.equal(placed.scale,other.scale);
        const width=id==='wizard'?40:96;
        assert.ok(Math.abs(placed.x+width/2*placed.scale-pointer.x)<3,id+' stayed on pointer X');
        assert.ok(Math.abs(placed.y+((id==='wizard'?32:84)-15)*placed.scale-pointer.y)<3,id+' stayed on pointer Y');
        held=false;
        if(id!=='wizard')await run(()=>endTestDrag());
        await delay(230);
        assert.equal(placed.busy,id==='dragon');
        const snapshot=await run(()=>({outside:stage.snapshot().outside,drag:dragPointer,
          bg:getComputedStyle(document.documentElement).backgroundColor}));
        assert.ok(snapshot.outside.includes(id));
        assert.equal(snapshot.drag,null);
        assert.equal(snapshot.bg,'rgba(0, 0, 0, 0)');
        assert.deepEqual(overlay.getBounds(),home);
        const before=placed.x;
        held=true;placed.receive('down',1);
        pointer={...pointer,x:pointer.x-120};
        await delay(110);
        held=false;placed.receive('up',0);
        await delay(70);
        assert.ok(Math.abs(placed.x-before+120)<4,'drag again');
        placed.receive('menu',0);
        assert.equal(global.testPopup.items[0].label,'让这只走回去');
        assert.ok(global.testPopup.items.some(item=>item.label==='退出宠物'));
        global.testPopup.items[1].click();
        assert.equal(global.testPopup.items[1].checked,true);
      }
      await menu('cat','本次登场');
      await pick('三位搭子');
      assert.equal(drawn.size,1);
      assert.deepEqual(await run(()=>stage.snapshot().outside),['dragon']);
      assert.deepEqual(await cast(),trio);
      await exitOne('dragon');
      assert.equal(drawn.size,0);
      app.quit();return;
    }
    const menus=await menu('cat','伙伴互动');
    assert.ok(menus.includes('双宠小剧场')&&menus.includes('三宠小剧场'));
    await pick('双宠小剧场');
    await pick('羽毛球对打');
    const pair=await run(()=>stage.snapshot().scene);
    assert.equal(pair.key,'shuttle');
    assert.ok(!pair.order.includes('dragon'));
    await exitOne('dragon');
    assert.deepEqual(await cast(),['cat','clawd']);
    assert.equal((await run(()=>stage.snapshot().jobs)).dragon,undefined);
    const choices=await menu('cat','伙伴互动');
    assert.ok(!choices.includes('三宠叠罗汉') && !choices.includes('三宠小剧场'));
    await run(()=>closeMenu());
    await menu('cat','本次登场');
    await pick('GPT白龙');
    assert.deepEqual(await cast(),trio);
    assert.equal((await run(()=>stage.snapshot().jobs)).dragon,'busy');
    if (mode==='all') {
      await menu('clawd','本次登场');
      await pick('全员登场');
      assert.equal((await cast()).length,7);
      await menu('cat','伙伴互动');
      await pick('全员一起玩');
      await pick('追着毛线球跑');
      const state=await run(()=>stage.snapshot());
      assert.equal(state.scene.key,'yarn');
      assert.equal(state.scene.order.length,7);
      assert.equal(state.scene.offsets.length,7);
      assert.equal(state.jobs.dragon,'busy');
      await exitOne('wizard');
      assert.equal((await cast()).length,6);
      assert.ok(!(await cast()).includes('wizard'));
      await menu('cat','退出宠物');
      await pick('退出 GPT白龙');
      assert.ok(!(await cast()).includes('dragon'));
      await menu('shades','伙伴互动');
      await pick('全员一起玩');
      await pick('一起踩浪花');
      const smaller=await run(()=>stage.snapshot().scene);
      assert.equal(smaller.order.length,5);
      assert.ok(!smaller.order.includes('dragon')&&!smaller.order.includes('wizard'));
      await menu('clawd','退出宠物');
      await pick('全部退出');
    } else {
      await exitOne('clawd');
      await exitOne('cat');
      assert.deepEqual(await cast(),['dragon']);
      await exitOne('dragon');
    }
    await delay(3000);
    throw Error('Exit command did not close the app');
  }
  verify().catch(e=>{console.error(e);app.exit(1);});
}

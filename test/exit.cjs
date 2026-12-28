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
    for (const action of ['all','last','normal','drag']) {
      const child=spawnSync(exe,[__filename,action],{windowsHide:true,timeout:23000,encoding:'utf8',
        env:{...process.env,MOYU_TEST_DIR:dir}});
      assert.ifError(child.error);
      assert.equal(child.status,['normal','drag'].includes(action)?0:42,child.stderr||child.stdout);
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
  require('../desktop/stations.cjs').stations=()=>({
    read:()=>({count:1,status:new Map([['openai',{mode:'chatgpt',busy:true}]]),visible:[available]}),
    close:()=>delay(80),
  });
  app.on('browser-window-created',(_,win)=>win.setOpacity(.01));
  const mode=process.argv[2];
  let pointer={x:340,y:340},held=true;
  const drawn=new Map();
  if(mode==='drag'){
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
      const info={receive};
      drawn.set(sprite,info);
      return {
        paint(frame,scale,x,y){
          Object.assign(info,{scale,x,y,busy:frame.busy,visible:frame.data.some((a,i)=>i%4===3&&a>0)});
          sprite.paint(frame,scale,x,y);
        },
        move(x,y){Object.assign(info,{x,y});sprite.move(x,y);},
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

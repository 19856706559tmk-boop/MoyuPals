// node test/exit.cjs after installation. Exercise the real menu, independently
// of the user's running app, profile, clients and plugin configuration.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {setTimeout:delay} = require('node:timers/promises');

if (!process.versions.electron) {
  const exe=path.resolve(__dirname,'../desktop/node_modules/electron/dist/electron.exe');
  const root=fs.realpathSync(os.tmpdir());
  const dir=fs.mkdtempSync(path.join(root,'moyupals-exit-'));
  try {
    for (const action of ['all','last','normal']) {
      const child=spawnSync(exe,[__filename,action],{windowsHide:true,timeout:23000,encoding:'utf8',
        env:{...process.env,MOYU_TEST_DIR:dir}});
      assert.ifError(child.error);
      assert.equal(child.status,action==='normal'?0:42,child.stderr||child.stdout);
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
  winApi.watchClientWindow=()=>()=>{};
  winApi.clientTheme=()=> 'dark';
  winApi.watchMenuMouseDown=()=>()=>{};
  const available={kind:'openai',handle:1n,foreground:true,mode:'chatgpt',anchor:{x:120,y:550,width:800,height:80}};
  require('../desktop/stations.cjs').stations=()=>({
    read:()=>({count:1,status:new Map([['openai',{mode:'chatgpt',busy:true}]]),visible:[available]}),
    close:()=>delay(80),
  });
  app.on('browser-window-created',(_,win)=>win.setOpacity(.01));
  const mode=process.argv[2];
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
      await exitOne('wizard');
      assert.equal((await cast()).length,6);
      assert.ok(!(await cast()).includes('wizard'));
      await menu('cat','退出宠物');
      await pick('退出 GPT白龙');
      assert.ok(!(await cast()).includes('dragon'));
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

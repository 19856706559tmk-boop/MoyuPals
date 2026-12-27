// Two synthetic, transparent, non-focusable inputs. No real client or prompt is needed.
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {trackComposer}=require('../desktop/composer.cjs');
app.setName('MoyuPals Input Test');
app.commandLine.appendSwitch('force-renderer-accessibility');
app.whenReady().then(async()=>{
  const windows=[], probes=[];
  const add=async (x, label)=>{
    const win=new BrowserWindow({x,y:85,width:420,height:190,opacity:0,skipTaskbar:true,show:false,focusable:false,
      webPreferences:{sandbox:true,backgroundThrottling:false}});
    windows.push(win);
    win.setIgnoreMouseEvents(true);
    const html='<title>Input check</title><main><div style="padding:12px;border:1px solid gray"><div>'+
      '<textarea style="width:90%" id="prompt-textarea" aria-label="Ask anything"></textarea></div>'+
      '<div><button aria-label="'+label+'">'+label+'</button></div></div></main>';
    await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));
    win.showInactive();
    probes.push(trackComposer(()=>{}));
  };
  const read=i=>probes[i].read(windows[i].getNativeWindowHandle().readBigUInt64LE(),{x:i});
  async function waitFor(ids,values){
    for(let n=0;n<55;n++){
      const rows=ids.map(read);
      if(rows.every((r,j)=>r?.busy===values[j] && r.mode==='chatgpt' && r.frame.x===ids[j]))return rows;
      await delay(100);
    }
    throw Error('Input response did not match its window');
  }
  try {
    await add(40,'Stop generating');
    await add(488,'Send message');
    const rows=await waitFor([0,1],[true,false]);
    assert.ok(rows[0].anchor.x<rows[1].anchor.x);
    await windows[0].webContents.executeJavaScript('document.querySelector("button").setAttribute("aria-label","Send message")');
    await windows[1].webContents.executeJavaScript('document.querySelector("button").setAttribute("aria-label","Stop generating")');
    await waitFor([0,1],[false,true]);
    probes[0].close();
    windows[0].destroy();
    await windows[1].webContents.executeJavaScript('document.querySelector("button").setAttribute("aria-label","Send message")');
    await waitFor([1],[false]);
    console.log('PASS two concurrent editors, reversed busy states and independent close');
  } finally {
    for(const probe of probes)probe.close();
    for(const win of windows)if(!win.isDestroyed())win.destroy();
  }
  app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});

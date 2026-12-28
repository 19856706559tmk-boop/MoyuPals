// A real per-pixel Win32 surface with no synthetic mouse input to other apps.
const {app,screen} = require('electron');
const assert = require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
  const {createSprite}=require('../desktop/surface.cjs');
  const k=require(require.resolve('koffi',{paths:[require('node:path').resolve(__dirname,'../desktop')]}));
  const u=k.load('user32.dll');
  const rect=u.func('int __stdcall GetWindowRect(uintptr_t h, _Out_ int32_t *r)');
  const post=u.func('int __stdcall PostMessageW(uintptr_t h, uint32_t msg, uintptr_t w, intptr_t l)');
  const hit=u.func('uintptr_t __stdcall WindowFromPoint(int64_t p)');
  const count=app.getAppMetrics().filter(p=>p.type==='Tab').length;
  const events=[];
  const sprite=createSprite(0n,(name)=>events.push(name));
  try {
    const data=new Uint8ClampedArray(32*32*4);
    for(let i=8;i<24;i++)for(let j=8;j<24;j++)data.set([89,160,229,92],(i*32+j)*4);
    for(const d of screen.getAllDisplays()){
      const b=screen.dipToScreenRect(null,d.workArea);
      const x=b.x+120,y=b.y+105;
      const size=Math.round(32*d.scaleFactor);
      sprite.paint({width:32,height:32,data},d.scaleFactor,x,y);
      await delay(110);
      const box=new Int32Array(4);
      assert.ok(rect(sprite.handle,box));
      assert.deepEqual([...box],[x,y,x+size,y+size]);
      const at=(a,b)=>BigInt(hit((BigInt(b)<<32n)|BigInt(a>>>0)))===BigInt(sprite.handle);
      assert.ok(at(x+size/2,y+size/2),'visible pixels receive input');
      assert.ok(!at(x+1,y+1),'transparent pixels pass through');
      sprite.move(x+50,y+90);
      assert.ok(at(x+50+size/2,y+90+size/2));
      console.log('PASS layered sprite on display',b.width,b.height,d.scaleFactor);
    }
    for(const msg of [0x201,0x202,0x205])post(sprite.handle,msg,0,0);
    await delay(100);
    assert.deepEqual(events,['down','up','menu']);
    assert.equal(app.getAppMetrics().filter(p=>p.type==='Tab').length,count);
  } finally {sprite.close();}
  console.log('PASS native pointer delivery without an extra renderer');
  app.exit(0);
}).catch(e=>{console.error(e);app.exit(1);});

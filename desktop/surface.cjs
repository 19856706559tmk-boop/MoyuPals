// One small per-pixel Win32 surface for each pet away from the group.
// All art still comes from the original sandboxed renderer. No webview per pet.
const k=require('koffi');
const u=k.load('user32.dll'), g=k.load('gdi32.dll'), ctl=k.load('comctl32.dll');
const make=u.func('uintptr_t __stdcall CreateWindowExW(uint32_t ex,const char16_t *cls,const char16_t *name,uint32_t style,int x,int y,int w,int h,uintptr_t owner,uintptr_t menu,uintptr_t instance,void *param)');
const destroy=u.func('int __stdcall DestroyWindow(uintptr_t h)');
const pos=u.func('int __stdcall SetWindowPos(uintptr_t h,intptr_t after,int x,int y,int w,int height,uint32_t flags)');
const update=u.func('int __stdcall UpdateLayeredWindow(uintptr_t h,void *dest,const int32_t *at,const int32_t *size,void *src,const int32_t *from,uint32_t color,const uint8_t *blend,uint32_t flags)');
const sub=k.proto('intptr_t __stdcall PalSpriteProc(uintptr_t h,uint32_t msg,uintptr_t w,intptr_t l,uintptr_t id,uintptr_t data)');
const attach=ctl.func('int __stdcall SetWindowSubclass(uintptr_t h,PalSpriteProc *fn,uintptr_t id,uintptr_t data)');
const detach=ctl.func('int __stdcall RemoveWindowSubclass(uintptr_t h,PalSpriteProc *fn,uintptr_t id)');
const original=ctl.func('intptr_t __stdcall DefSubclassProc(uintptr_t h,uint32_t msg,uintptr_t w,intptr_t l)');
const newDC=g.func('void * __stdcall CreateCompatibleDC(void *dc)');
const newBitmap=g.func('void * __stdcall CreateDIBSection(void *dc,const void *info,uint32_t usage,_Out_ void **bits,void *section,uint32_t offset)');
const select=g.func('void * __stdcall SelectObject(void *dc,void *obj)');
const free=g.func('int __stdcall DeleteObject(void *obj)');
const freeDC=g.func('int __stdcall DeleteDC(void *dc)');
const copy=k.load('kernel32.dll').func('void __stdcall RtlMoveMemory(void *to,const void *from,size_t n)');
const source=[0,0], blend=[0,0,255,1];
const events={0x201:'down',0x203:'down',0x202:'up',0x205:'menu'};

function createSprite(owner,onInput) {
  // WS_EX_LAYERED | NOACTIVATE | TOOLWINDOW | TOPMOST, WS_POPUP | SS_NOTIFY
  const handle=make(0x08080088,'Static','MoyuPals',0x80000100,0,0,1,1,owner,0,0,null);
  if(!handle)throw Error('Cannot create the pet surface');
  let dc,bitmap,previous,bits,pixels,width,height,closed=false,shown=false;
  const proc=k.register((h,msg,w,l)=>{
    if(msg===0x21)return 3; // MA_NOACTIVATE
    const type=events[msg];
    if(type){
      setImmediate(()=>{ if(!closed)onInput(type,Number(w)); });
      return 0;
    }
    return original(h,msg,w,l);
  },k.pointer(sub));
  if(!attach(handle,proc,1,0)){
    destroy(handle);
    k.unregister(proc);
    throw Error('Cannot attach pet input');
  }
  function release(){
    if(previous)select(dc,previous);
    if(bitmap)free(bitmap);
    if(dc)freeDC(dc);
    dc=bitmap=previous=pixels=bits=null;
  }
  function paint(frame,scale,x,y){
    const {data,width:w,height:h}=frame;
    const n=Math.round(w*scale), m=Math.round(h*scale);
    if(!pixels||width!==n||height!==m){
      release();
      width=n; height=m;
      dc=newDC(null);
      const info=new Int32Array([40,n,-m,0x200001,0,0,0,0,0,0]);
      const ptr=[null];
      bitmap=newBitmap(dc,info,0,ptr,null,0);
      bits=ptr[0];
      if(!dc||!bitmap||!bits)throw Error('Cannot allocate a pet bitmap');
      previous=select(dc,bitmap);
      pixels=Buffer.alloc(n*m*4);
    }
    // Nearest neighbour keeps the pixel edges crisp across DPI boundaries.
    for(let j=0,i=0;j<m;j++){
      const row=Math.floor((j+.5)*h/m)*w;
      for(let k=0;k<n;k++,i+=4){
        const p=(row+Math.floor((k+.5)*w/n))*4;
        const a=data[p+3];
        pixels[i]=data[p+2]*a/255;
        pixels[i+1]=data[p+1]*a/255;
        pixels[i+2]=data[p]*a/255;
        pixels[i+3]=a;
      }
    }
    copy(bits,pixels,pixels.length);
    if(!update(handle,null,[x,y],[n,m],dc,source,0,blend,2))throw Error('Cannot paint the pet surface');
    if(!shown) {
      pos(handle,-1,x,y,0,0,0x51);
      shown=true;
    }
  }
  return {handle,paint,
    move(x,y){pos(handle,0,x,y,0,0,0x15);},
    close(){
      if(closed)return;
      closed=true;
      detach(handle,proc,1);
      destroy(handle);
      k.unregister(proc);
      release();
    }
  };
}
module.exports={createSprite};

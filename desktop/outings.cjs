// One controller for all independently placed companions. Rig animation and
// work status stay in the same renderer. Coordinates here are physical pixels.
const {nearest,nextLeg,dist,width}=require('./layout.cjs');
const {within,landing,sceneAt,response,visits,walkingStop}=require('./habitat.cjs');
const {createSprite}=require('./surface.cjs');
const {pointer,pressed,ledges}=require('./windows.cjs');
const {desktopIcons}=require('./composer.cjs');

function outings({owner,displays,stage,prefs,send,menu,release,guide,create=createSprite,
    cursor=pointer,down=pressed,frames=ledges,icons=desktopIcons,random=Math.random}) {
  const pets=new Map();
  let timer,grab,pending,windows=[],nextScan=0,scene,closed=false,previous=0;
  const enabled=()=>prefs().interact && !prefs().reduce;
  const delay=(a,b)=>a+random()*(b-a);
  function places(area,now=Date.now()){
    if(!enabled())return [];
    if(now>=nextScan){
      windows=frames();
      nextScan=now+250;
      scene=new Map();
    }
    if(!scene.has(area.id))scene.set(area.id,sceneAt(area,windows,icons()));
    return scene.get(area.id);
  }
  function paint(pet,area,force=false) {
    const {x,y,frame,sprite}=pet;
    if(!frame)return;
    const left=Math.round(x-frame.width/2*area.scale);
    const top=Math.round(y-(frame.height-3)*area.scale);
    if(force || pet.scale!==area.scale) sprite.paint(frame,area.scale,left,top);
    else if(pet.left!==left || pet.top!==top) sprite.move(left,top);
    Object.assign(pet,{left,top,scale:area.scale});
  }
  function pose(pet,action,dir=0){
    if(pet.pose===action&&dir===pet.dir)return;
    pet.pose=action; pet.dir=dir;
    send('outside-state',{id:pet.id,action,dir});
  }
  function update(id,frame) {
    const pet=pets.get(id);
    if(!pet || !frame || ![[96,84],[40,32]].some(([w,h])=>frame.width===w && frame.height===h)
       || !ArrayBuffer.isView(frame.data) || frame.data.byteLength!==frame.width*frame.height*4)return;
    pet.frame=frame;
    pet.cx=Number.isFinite(frame.cx)?Math.min(width,Math.max(0,frame.cx)):width/2;
    pet.busy=!!frame.busy;
    try { paint(pet,nearest(displays(),pet),true); }
    catch(error) {console.error(error);dock(pet);}
  }
  function dock(pet,pos) {
    if(!pets.delete(pet.id))return;
    if(grab?.pet===pet){grab=null;release();}
    pet.sprite.close();
    send('outside-state',{id:pet.id,action:'dock',...pos});
    if(!pets.size&&pending) {
      const after=pending;
      pending=null;
      setImmediate(after);
    }
  }
  function start(pet,p,dx,dy,again=false,ctrl=false){
    grab={pet,p,dx,dy,ctrl,moved:!again,at:Date.now()};
    if(!again)pose(pet,'dangle');
    schedule(0);
  }
  function lift(id,grip) {
    const p=cursor();
    if(!p || grab || !displays().length || pets.has(id) || !Number.isFinite(grip?.dx)||!Number.isFinite(grip.dy)){
      send('outside-state',{id,action:'dock'});return;
    }
    const area=nearest(displays(),p);
    const dx=Math.max(-46,Math.min(46,grip.dx)),dy=Math.max(-4,Math.min(60,grip.dy));
    const pet={id,mini:grip.mini===true,cx:width/2,
      ...within({x:p.x-dx*area.scale,y:p.y+dy*area.scale},area,grip.mini)};
    try { pet.sprite=create(owner,(type,flags)=>input(pet,type,flags)); }
    catch(error) { console.error(error);send('outside-state',{id,action:'dock'});return; }
    pets.set(id,pet);
    start(pet,p,dx,dy);
    if(enabled())icons();
  }
  function input(pet,type,flags){
    if(!pets.has(pet.id))return;
    const p=cursor();
    if(!p)return;
    if(type==='menu'&&!grab)menu(pet);
    if(type==='down'&&!grab)start(pet,p,(p.x-pet.x)/pet.scale,(pet.y-p.y)/pet.scale,true,!!(flags & 8));
    if(type==='up' && grab?.pet===pet)drop();
  }
  function follow(point) {
    const g=grab, pet=g.pet;
    if(!g.moved && dist(g.p,point)<3)return;
    g.moved=true;
    if(g.ctrl)return;
    pet.returning=false;
    pending=null;
    pet.dest=pet.place=null;
    const area=nearest(displays(),point);
    const to=within({x:point.x-g.dx*area.scale,y:point.y+g.dy*area.scale},area,pet.mini);
    const dir=Math.abs(to.x-pet.x)>3 ? Math.sign(to.x-pet.x) : 0;
    pose(pet,'dangle',dir);
    Object.assign(pet,to);
    paint(pet,area);
  }
  function drop(){
    if(!grab)return;
    const g=grab, pet=g.pet, now=Date.now(), p=cursor();
    if(p)follow(p);
    grab=null;
    release();
    if(g.ctrl && p && g.moved && !prefs().reduce){guide(p);return;}
    if(!g.moved){
      pose(pet,response(pet.id,'touch',random));
      pet.next=now+1700;
      return;
    }
    const box=stage(),scale=box.width/width;
    const cx=(pet.x-box.x)/scale,dy=(pet.y-box.y-box.height)/scale+box.inset;
    // A drop onto the original floor or a companion's head still belongs
    // to the rig. Arbitrary positions above/below it stay on the desktop.
    if(cx>32 && cx<width-32 && (Math.abs(dy)<10 ||
       (dy<0 && pet.neighbors?.some(([x,y])=>Math.abs(x-cx)<25 && Math.abs(y-dy)<15)))){
      dock(pet,{cx,dy});return;
    }
    const area=nearest(displays(),pet);
    nextScan=0;
    const landed=landing(pet,area,places(area,now),pet.mini);
    Object.assign(pet,{place:null},landed);
    paint(pet,area);
    pet.returnAt=now+delay(55000,95000);
    pet.next=now+delay(1900,3400);
    pet.check=0;
    pet.react=now+1800;
    pet.anchor=pet.x;
    pose(pet,enabled()?response(pet.id,pet.place?.type || 'greeting',random):'idle');
    schedule(0);
  }
  function returnOne(pet) {
    if(grab?.pet===pet)return;
    pet.place=pet.dest=null;
    pet.returning=true;
    if(prefs().reduce)dock(pet);
    else schedule(0);
  }
  function gather(after){
    if(!pets.size){after?.();return;}
    pending=after;
    for(const pet of pets.values())returnOne(pet);
  }
  function checkPerch(pet,area,now) {
    if(!pet.place || now<pet.check || !enabled())return;
    pet.check=now+(pet.place.type==='window'?260:1700);
    const old=pet.place;
    const next=places(area,now).find(v=>v.type===old.type && (v.type==='window'?
      v.handle===old.handle && v.origin+old.offset>=v.left && v.origin+old.offset<=v.right :
      v.type==='bar' || Math.abs(v.left-old.left)<4 && Math.abs(v.y-old.y)<4));
    if(!next){
      pet.place=pet.dest=null;
      pet.anchor=pet.x;
      pose(pet,'wow');
      pet.next=now+950;
      if(!pet.pinned)pet.returnAt=Math.min(pet.returnAt,now+delay(1700,3900));
      return;
    }
    if(next.type==='window'){
      const x=next.origin+old.offset;
      if(Math.abs(x-pet.x)>1 || next.y!==pet.y){
        pet.anchor+=x-pet.x;
        Object.assign(pet,within({x,y:next.y},area,pet.mini));
        pet.dest=null;
        pose(pet,'balance');
        pet.next=now+1000;
      }
      pet.place={...next,offset:old.offset};
    }
  }
  function explore(pet,area,now,mouse){
    if(!enabled() || pet.busy || prefs().still(pet.id)){
      pet.dest=null;
      if(!enabled())pet.place=null;
      pose(pet,'idle');return;
    }
    const s=area.scale;
    if(mouse && now>=pet.react && dist(mouse,pet)<s*105 && (!pet.hand || dist(mouse,pet.hand)>s*14)){
      const fast=pet.hand && now-pet.seen<380 && dist(mouse,pet.hand)>s*55;
      const dir=mouse.x<pet.x?-1:1;
      pet.react=now+delay(2200,5400);
      pet.next=now+delay(1300,2300);
      pet.dest=null;
      if(pet.place?.type!=='icon' && (fast||pet.id==='cat'||pet.mini))
        pet.dest={x:pet.x+dir*(fast?-28:22)*s,y:pet.y};
      pose(pet,response(pet.id,fast?'surprise':'curious',random),dir);
    }
    pet.hand=mouse; pet.seen=now;
    if(now>=pet.next && !pet.dest){
      const type=pet.place?.type;
      pet.next=now+delay(3200,7800);
      if(type!=='icon' && random()<(type ? .54:.28)){
        pet.dest={x:pet.anchor+delay(-74,74)*s,y:pet.y};
      }else pose(pet,response(pet.id,type && random()<.55?type:'quiet',random),random()<.5?-1:1);
    }
    if(pet.dest) {
      const low=pet.place?.left ?? area.x, high=pet.place?.right ?? area.x+area.width;
      const pad=s*(pet.mini?15:28);
      pet.dest.x=Math.max(low+pad,Math.min(high-pad,pet.dest.x));
    }
  }
  function step(pet,seconds,now,mouse) {
    const areas=displays(), area=nearest(areas,pet);
    if(!pet.returning && !pet.pinned && now>=pet.returnAt)returnOne(pet);
    if(!pets.has(pet.id))return;
    if(pet.returning){
      const box=stage();
      if(!box)return;
      const scale=box.width/width;
      const target={x:box.x+pet.cx*scale,y:box.y+box.height-box.inset*scale};
      if(dist(target,pet)<=Math.max(3,area.width/14*seconds)){dock(pet);return;}
      pet.dest=nextLeg(pet,target,areas);
    }else{
      checkPerch(pet,area,now);
      explore(pet,area,now,mouse);
    }
    if(pet.dest){
      const distance=dist(pet,pet.dest);
      const speed=pet.returning?area.width/14:area.scale*(pet.mini?47:34);
      const t=Math.min(1,speed*seconds/Math.max(distance,.01));
      if(!pet.returning && t===1){pose(pet,'idle');pet.next=now+delay(1300,4300);}
      else pose(pet,'walk',Math.sign(pet.dest.x-pet.x));
      pet.x+=(pet.dest.x-pet.x)*t;
      pet.y+=(pet.dest.y-pet.y)*t;
      if(pet.place?.type==='window')pet.place.offset=pet.x-pet.place.origin;
      if(t===1)pet.dest=null;
    }
    paint(pet,nearest(areas,pet));
  }
  function tick(){
    timer=null;
    if(!pets.size||closed)return;
    const now=Date.now(),seconds=Math.min(.08,(now-previous)/1000);
    previous=now;
    const mouse=cursor();
    if(grab && now-grab.at>90 && !down())drop();
    for(const pet of pets.values()){
      if(grab?.pet===pet){if(mouse)follow(mouse);}
      else step(pet,seconds,now,mouse);
    }
    schedule(grab ? 12 : [...pets.values()].some(p=>p.dest||p.returning)?(prefs().eco?32:16):125);
  }
  function schedule(ms) {
    if(!pets.size||closed)return;
    clearTimeout(timer);
    timer=setTimeout(tick,ms);
  }
  function clear(){
    pending=null;
    for(const pet of pets.values())dock(pet);
    clearTimeout(timer);
  }
  return {lift,drop,update,gather,returnOne,clear,
    warm(){if(enabled())icons();},
    released(){if(grab&&!down())drop();},
    refresh(present){
      pending=null;
      for(const pet of pets.values()){
        if(!present(pet.id))dock(pet);
        else send('outside-state',{id:pet.id,action:pet.pose,dir:pet.dir,restore:true});
      }
    },
    neighbors(id,list){const p=pets.get(id);if(p)p.neighbors=list;},
    get busy(){return !!grab||!!pending;},
    get size(){return pets.size;},
    destinations(origin,hosts){
      if(!origin||!enabled())return {};
      // Prefer this display. Other displays contribute only missing targets.
      const here=nearest(displays(),origin),targets={};
      for(const area of [here,...displays().filter(a=>a!==here)]){
        const available=visits(area,origin,hosts,places(area));
        for(const kind of ['window','icon','bar']){
          const set=available.filter(p=>p.landmark===kind);
          if(set.length&&!targets[kind])targets[kind]=set[Math.floor(random()*set.length)];
        }
      }
      return targets;
    },
    scenic:(areas,at,hosts,rng)=>walkingStop(areas,at,hosts,rng,places),
    close(){closed=true;clear();}
  };
}
module.exports={outings};

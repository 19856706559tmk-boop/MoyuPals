// One controller for all independently placed companions. Rig animation and
// work status stay in the same renderer. Coordinates here are physical pixels.
const {nearest,nextLeg,dist,width}=require('./layout.cjs');
const {within,landing,sceneAt,response,visits,walkingStop}=require('./habitat.cjs');
const {createSprite}=require('./surface.cjs');
const bodies=require('../shared/bodies.js');
const gravity=require('./gravity.cjs');
const {pointer,pressed,ledges,frameClock}=require('./windows.cjs');
const {desktopIcons}=require('./composer.cjs');

function outings({owner,displays,stage,floor=()=>null,prefs,send,menu,release,guide,create=createSprite,
    cursor=pointer,down=pressed,frames=ledges,icons=desktopIcons,random=Math.random}) {
  const pets=new Map();
  const clock=frameClock(tick);
  let grab,pending,windows=[],nextScan=0,scene,closed=false,previous=0,locals=[];
  const enabled=()=>prefs().interact && !prefs().reduce;
  const gravityOn=()=>prefs().gravity!==false&&!prefs().reduce;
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
    const top=Math.round(y-(frame.height-(pet.mini?10:3))*area.scale);
    if(force || pet.scale!==area.scale) sprite.paint(frame,area.scale,left,top);
    else if(pet.left!==left || pet.top!==top) sprite.move(left,top);
    Object.assign(pet,{left,top,scale:area.scale});
  }
  function pose(pet,action,dir=0,snap=false){
    if(pet.pose===action&&dir===pet.dir&&pet.snap===snap)return;
    pet.pose=action; pet.dir=dir;pet.snap=snap;
    send('outside-state',{id:pet.id,action,dir,snap});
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
    if(!pets.size)clock.cancel();
    removeSupport(pet);
    if(grab?.pet===pet){grab=null;release();}
    pet.sprite.close();
    send('outside-state',{id:pet.id,action:'dock',...pos});
    if(!pets.size&&pending) {
      const after=pending;
      pending=null;
      setImmediate(after);
    }
  }
  function rider(id){
    return [...pets.values()].find(p=>p.on===id);
  }
  function availableHeads(pet,area) {
    const box=stage(), heads=[];
    const minimum=area.y+(pet.mini?23:43)*area.scale;
    if(box){
      const s=box.width/width;
      for(const item of locals){
        if(pets.has(item.id)||!item.ready)continue;
        const x=box.x+item.x*s,y=box.y+box.height+(item.y-box.inset-bodies.support(item.id))*s;
        if(y>=minimum&&nearest(displays(),{x,y}).id===area.id)
          heads.push({id:item.id,x,y,local:true,cx:item.x,dy:item.y-bodies.support(item.id)});
      }
    }
    for(const other of pets.values()){
      if(other===pet||other.returning||other.flight||other.pull||other===grab?.pet||rider(other.id))continue;
      const x=other.x,y=other.y-area.scale*bodies.support(other.id);
      if(y<minimum||nearest(displays(),other).id!==area.id)continue;
      let base=other;
      while(base?.on&&base!==pet)base=pets.get(base.on);
      if(base && base!==pet)heads.push({id:other.id,x,y});
    }
    return heads;
  }
  function startFall(pet,vx=0,vy=0){
    pet.slide=null;
    pet.on=pet.pull=pet.dest=pet.place=pet.prev=pet.flight=pet.settleAt=null;
    if(!gravityOn()){
      pet.anchor=pet.x;
      pet.next=Date.now()+2000;
      pet.returnAt=Date.now()+delay(55000,95000);
      pose(pet,'idle');
      return;
    }
    // Do not count an old idle tick or time held in the user's hand.
    pet.flight={vx,vy,bounces:0,last:performance.now()};
    pose(pet,'wow');
    clock.frame();
  }
  function removeSupport(base){
    const above=rider(base.id);
    if(above)startFall(above);
  }
  function restAt(pet,place,now,action){
    pet.flight=pet.pull=pet.dest=pet.prev=null;
    pet.place=place?{...place,offset:pet.x-(place.origin||0)}:null;
    pet.anchor=pet.x;
    pet.returnAt=now+delay(55000,95000);
    pet.next=now+delay(1900,3400);
    pet.check=0;
    pet.react=now+1800;
    pose(pet,action||(enabled()?response(pet.id,place?.type||'greeting',random):'idle'));
    paint(pet,nearest(displays(),pet));
  }
  function latch(pet,head){
    pet.flight=pet.dest=pet.place=pet.prev=null;
    pet.pull={target:head.id,x:pet.x,y:pet.y,at:performance.now()};
    pose(pet,'dangle',0,true);
    clock.frame();
  }
  function settle(pet,area,now){
    const pull=pet.pull;
    const target=availableHeads(pet,area).find(h=>h.id===pull.target);
    if(!target||dist(pull,target)>80*area.scale){
      startFall(pet);
      return;
    }
    const t=prefs().reduce?1:Math.min(1,(performance.now()-pull.at)/155);
    pet.x=pull.x+(target.x-pull.x)*(1-(1-t)**3);
    pet.y=pull.y+(target.y-pull.y)*t-4*area.scale*Math.sin(Math.PI*t);
    paint(pet,area);
    if(t<1)return;
    if(target.local){
      dock(pet,{cx:target.cx,dy:target.dy,seat:target.id});
      return;
    }
    const base=pets.get(target.id);
    if(!base)return startFall(pet);
    pet.on=base.id;
    restAt(pet,null,now,'happy');
    base.dest=null;
    base.returnAt=Math.max(base.returnAt,pet.returnAt);
    base.next=now+2400;
    pose(base,'balance');
  }
  function falling(pet,area,now){
    const hover=pet.flight.hover;
    if(!gravityOn()&&(!hover||prefs().reduce))return startFall(pet);
    const a=floor();
    const anchor=a&&a.y>=area.y&&a.y<area.y+area.height ?
      {type:'composer',left:a.x,right:a.x+a.width,y:a.y,origin:a.x}:null;
    const surfaces=hover?[hover]:gravity.floors(area,places(area,now),availableHeads(pet,area),anchor,pet.mini);
    const stamp=performance.now();
    const hit=gravity.advance(pet,(stamp-pet.flight.last)/1000,area,surfaces);
    pet.flight.last=stamp;
    paint(pet,area);
    if(!hit)return;
    if(hit.type==='head')return latch(pet,hit.head);
    if(hit.type==='composer'){
      const box=stage(),s=box.width/width,cx=(pet.x-box.x)/s;
      if(cx>56&&cx<width-40&&Math.abs(hit.y-box.y-box.height+box.inset*s)<8*s){
        dock(pet,{cx,dy:0,landed:true});
        return;
      }
    }
    restAt(pet,hover?null:hit,now,'squash');
    pet.settleAt=now+165;
  }
  function start(pet,p,dx,dy,again=false,ctrl=false){
    grab={pet,p,dx,dy,ctrl,moved:!again,at:Date.now(),last:p,sample:Date.now(),vx:0,vy:0};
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
    if(!pets.size)locals=[];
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
    removeSupport(pet);
    pet.slide=null;
    pet.flight=pet.on=pet.pull=pet.settleAt=null;
    pet.returning=false;
    pet.prev=null;
    pending=null;
    pet.dest=pet.place=null;
    const area=nearest(displays(),point);
    const to=within({x:point.x-g.dx*area.scale,y:point.y+g.dy*area.scale},area,pet.mini);
    const now=Date.now(),s=area.scale;
    if(point.x!==g.last.x||point.y!==g.last.y){
      const dt=Math.max(9,now-g.sample);
      const k=1000/(dt*s);
      g.vx=g.vx*.32+(point.x-g.last.x)*k*.68;
      g.vy=g.vy*.32+(point.y-g.last.y)*k*.68;
      g.last=point;g.sample=now;
    }
    const head=gravity.magnet(to,availableHeads(pet,area),s,g.head?.id);
    if(head){
      if(g.head?.id!==head.id)g.lockedAt=now;
      const blend=prefs().reduce?1:.44+.5*Math.min(1,(now-g.lockedAt)/125);
      to.x+=(head.x-to.x)*blend;
      to.y+=(head.y-4*s-to.y)*blend;
    }
    g.head=head;
    const dir=head?0:Math.abs(to.x-pet.x)>3 ? Math.sign(to.x-pet.x) : 0;
    pose(pet,'dangle',dir,!!head);
    const box=stage();
    if(!head&&box&&enabled()&&Date.now()>=(g.brushAt||0)){
      const s=box.width/width;
      const cx=(to.x-box.x)/s,dy=(to.y-box.y-box.height)/s+box.inset;
      if(cx>0&&cx<width&&Math.abs(dy)<18){
        g.brushAt=Date.now()+64;
        send('outside-state',{id:pet.id,action:'brush',cx,dy});
      }
    }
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
      if(pet.flight){pet.flight.last=performance.now();clock.frame();return;}
      pose(pet,response(pet.id,'touch',random));
      pet.next=now+1700;
      return;
    }
    if(g.head){latch(pet,g.head);return;}
    const box=stage(),scale=box.width/width;
    const cx=(pet.x-box.x)/scale,dy=(pet.y-box.y-box.height)/scale+box.inset;
    if(cx>32 && cx<width-32 && Math.abs(dy)<9){
      dock(pet,{cx,dy:0});return;
    }
    const area=nearest(displays(),pet);
    nextScan=0;
    const landed=landing(pet,area,places(area,now),pet.mini);
    const recent=now-g.sample<65;
    const vx=recent?Math.max(-440,Math.min(440,g.vx*.47)):0;
    const vy=recent?Math.max(-630,Math.min(675,g.vy*.56)):0;
    if(gravityOn() && (!landed.place||vy< -280)){
      startFall(pet,vx,vy);
      return;
    }
    Object.assign(pet,landed);
    restAt(pet,landed.place,now);
    separate(now);
    schedule(0);
  }
  function returnOne(pet) {
    if(grab?.pet===pet)return;
    removeSupport(pet);
    pet.slide=pet.place=pet.dest=pet.flight=pet.pull=pet.on=pet.settleAt=null;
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
    if(!pet.place || now<pet.check || pet.place.type==='floor')return;
    pet.check=now+(pet.place.type==='window'?260:1700);
    const old=pet.place;
    const anchor=old.type==='composer'&&floor();
    const next=anchor?{type:'composer',left:anchor.x,right:anchor.x+anchor.width,y:anchor.y,origin:anchor.x}:
      places(area,now).find(v=>v.type===old.type && (v.type==='window'?
      v.handle===old.handle && v.origin+old.offset>=v.left && v.origin+old.offset<=v.right :
      v.type==='bar' || Math.abs(v.left-old.left)<4 && Math.abs(v.y-old.y)<4));
    if(!next){
      pet.place=pet.dest=null;
      pet.anchor=pet.x;
      if(gravityOn() && old.type!=='bar'){
        startFall(pet);
        return;
      }
      pose(pet,'wow');
      pet.next=now+950;
      if(!pet.pinned)pet.returnAt=Math.min(pet.returnAt,now+delay(1700,3900));
      return;
    }
    if(next.type==='window'||next.type==='composer'){
      const x=next.origin+old.offset;
      if(x<next.left||x>next.right||x<area.x||x>area.x+area.width||
          next.y<area.y+30*area.scale||next.y>area.y+area.height)return startFall(pet);
      if(Math.abs(x-pet.x)>1 || next.y!==pet.y){
        if(pet.slide){
          pet.slide.from+=x-pet.x;
          pet.slide.to+=x-pet.x;
        }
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
    if(rider(pet.id))return;
    if(pet.settleAt){
      if(now<pet.settleAt)return;
      pet.settleAt=null;
      pose(pet,'idle');
    }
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
  // A detached pet's DOM sprite only supplies its pixels. Movement commands
  // must go to the same native controller that handles pointer releases.
  function perform(id,action){
    const pet=pets.get(id);
    if(!pet||!['toss','moonwalk'].includes(action))return false;
    if(grab?.pet===pet||pet.returning||pet.pull||prefs().reduce)return true;
    const area=nearest(displays(),pet),s=area.scale;
    if(action==='toss'){
      removeSupport(pet);
      const from=pet.y;
      const hover=!gravityOn();
      const dir=pet.x<area.x+area.width/2?1:-1;
      const vx=hover||pet.place?.type==='icon'?0:dir*(pet.mini?95:145);
      const vy=pet.mini?-525:-665;
      if(hover){
        pet.on=pet.slide=pet.dest=pet.prev=pet.place=pet.settleAt=null;
        pet.flight={vx,vy,last:performance.now(),bounces:0,
          hover:{type:'hover',left:area.x,right:area.x+area.width,y:from}};
        clock.frame();
      }else startFall(pet,vx,vy);
      pose(pet,'dangle',dir);
      return true;
    }
    if(pet.busy||pet.on||rider(id)||pet.flight)return true;
    const pad=s*(pet.mini?15:29);
    let lo=Math.max(area.x+pad,pet.place?.left??-Infinity);
    let hi=Math.min(area.x+area.width-pad,pet.place?.right??Infinity);
    for(const other of pets.values()){
      if(other===pet||other.flight||other.pull||Math.abs(pet.y-other.y)>32*s)continue;
      const r=s*(bodies.radius(id)+bodies.radius(other.id)+3);
      if(other.x<pet.x)lo=Math.max(lo,other.x+r);
      else hi=Math.min(hi,other.x-r);
    }
    const dir=pet.x-lo>hi-pet.x?-1:1;
    const distance=Math.min(98*s,Math.max(0,dir<0?pet.x-lo:hi-pet.x));
    pet.dest=null;
    pet.settleAt=null;
    pet.slide={from:pet.x,to:pet.x+dir*distance,at:performance.now(),dir};
    pet.returnAt=Math.max(pet.returnAt||0,Date.now()+5000);
    pose(pet,'walk',-dir);
    send('character-action',{id,action});
    clock.frame();
    return true;
  }
  function moonwalk(pet,now){
    const slide=pet.slide;
    const t=Math.min(1,(performance.now()-slide.at)/3250);
    const x=slide.from+(slide.to-slide.from)*(t*t*(3-2*t));
    if(t>=1||pet.busy||prefs().reduce){
      pet.slide=null;
      pet.anchor=pet.x;
      pet.next=pet.react=now+1800;
      pose(pet,'idle');return;
    }
    pet.x=x;
    if(pet.place?.type==='window'||pet.place?.type==='composer')pet.place.offset=x-pet.place.origin;
  }
  function step(pet,seconds,now,mouse) {
    const areas=displays(), area=nearest(areas,pet);
    if(pet.pull)return settle(pet,area,now);
    if(pet.flight)return falling(pet,area,now);
    if(pet.on){
      if(!pets.has(pet.on))startFall(pet);
      return;
    }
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
      if(pet.flight)return;
      if(pet.slide)return moonwalk(pet,now);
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
      if(pet.place?.type==='window'||pet.place?.type==='composer')pet.place.offset=pet.x-pet.place.origin;
      if(t===1)pet.dest=null;
    }
    if(pet.returning)paint(pet,nearest(areas,pet));
  }
  function separate(now){
    const areas=displays(),box=stage();
    if(!areas.length||!box)return;
    const lists=new Map(),scale=box.width/width;
    const put=(area,body)=>{
      if(!lists.has(area))lists.set(area,[]);
      lists.get(area).push(body);
    };
    for(const pet of pets.values()){
      // A held sprite stays under the pointer. On release the neighbours
      // respond, even when the three sprites were dropped in the same spot.
      if(pet.returning||pet.on||pet.pull||pet.flight)continue;
      const area=nearest(areas,pet),s=area.scale,pad=(pet.mini?15:29)*s;
      if(grab?.pet===pet){
        if(grab.moved&&!grab.ctrl&&!grab.head)put(area,{id:pet.id,x:pet.x,y:pet.y,scale:s,fixed:true,
          lo:area.x+pad,hi:area.x+area.width-pad});
        continue;
      }
      put(area,{id:pet.id,pet,x:pet.x,y:pet.y,prev:pet.prev,scale:s,lo:area.x+pad,
        hi:area.x+area.width-pad,busy:pet.busy,fixed:pet.busy||pet.pinned});
    }
    if(!lists.size)return;
    for(const item of locals){
      if(pets.has(item.id))continue;
      const x=box.x+item.x*scale,y=box.y+box.height+(item.y-box.inset)*scale;
      const area=nearest(areas,{x,y});
      if(lists.has(area))put(area,{id:item.id,x,y,scale,busy:item.busy,fixed:true,lo:x,hi:x});
    }
    for(const [area,list] of lists){
      const hits=bodies.resolve(list);
      for(const entry of list){
        const pet=entry.pet;
        if(!pet)continue;
        const moved=Math.abs(entry.x-pet.x)>.01;
        if(moved){
          pet.x=entry.x;
          pet.slide=null;
          pet.anchor=entry.x;
          pet.dest=null;
          if(pet.place && (pet.x<pet.place.left||pet.x>pet.place.right))startFall(pet);
          if(pet.place?.type==='window'||pet.place?.type==='composer')pet.place.offset=pet.x-pet.place.origin;
        }
        if(enabled() && !entry.fixed && !prefs().still(pet.id) && !(now<pet.bumpUntil) &&
            hits.some(pair=>pair.includes(entry))){
          pet.bumpUntil=now+1650;
          pet.next=now+1200;
          pose(pet,random()<.5?'wow':'tilt');
        }
        pet.prev=pet.x;
        paint(pet,area);
      }
    }
  }
  function alignRiders() {
    for(const base of pets.values()){
      if(base.on)continue;
      let lower=base;
      const area=nearest(displays(),base);
      for(let n=0;n<pets.size;n++){
        const upper=rider(lower.id);
        if(!upper)break;
        upper.x=lower.x;
        upper.y=lower.y-bodies.support(lower.id)*area.scale;
        paint(upper,area);
        lower=upper;
      }
    }
  }
  function tick(){
    if(!pets.size||closed)return;
    const now=Date.now(),seconds=Math.min(.08,(now-previous)/1000);
    previous=now;
    const mouse=cursor();
    if(grab && now-grab.at>90 && !down())drop();
    for(const pet of pets.values()){
      if(grab?.pet===pet){if(mouse)follow(mouse);}
      else step(pet,seconds,now,mouse);
    }
    separate(now);
    alignRiders();
    schedule();
  }
  function schedule(ms) {
    if(!pets.size||closed)return;
    // Picking up one pet must not cancel a refresh for another in mid-air.
    const active=[...pets.values()];
    if(active.some(p=>p!==grab?.pet && (p.flight||p.pull||p.slide)))return clock.frame();
    if(ms!==undefined)return clock.after(ms);
    if(grab)return clock.after(12);
    const walking=active.some(p=>p.dest||p.returning);
    clock.after(walking?(prefs().eco?32:16):125);
  }
  function clear(){
    pending=null;
    locals=[];
    for(const pet of pets.values())dock(pet);
    clock.cancel();
  }
  return {lift,drop,update,gather,returnOne,clear,perform,
    warm(){if(enabled())icons();},
    released(){if(grab&&!down())drop();},
    refresh(present){
      pending=null;
      for(const pet of pets.values()){
        if(!present(pet.id))dock(pet);
        else send('outside-state',{id:pet.id,action:pet.pose,dir:pet.dir,restore:true});
      }
    },
    localBodies(list){locals=list;},
    get busy(){return !!grab||!!pending||[...pets.values()].some(p=>p.pull||p.flight);},
    get size(){return pets.size;},
    supported(point){
      if(!gravityOn())return point;
      const area=nearest(displays(),point);
      return gravity.restingSpot(point,area,places(area));
    },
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

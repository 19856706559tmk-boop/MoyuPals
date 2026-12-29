const {dist,nearest,onScreen,homePoint,randomStop,nextLeg} = require('./layout.cjs');

// Home follows the user's choice of app. Outings never write to that choice.
function createWalker(random = Math.random) {
  let at, home, homeHandle, destination, areas, stops;
  let phase='home', deadline=Infinity, paused=false, direction=1, leg, previous;
  let duration=15, requested=null, reduced=false, automatic=false;
  let fallSpeed=0;
  const delay = () => 90000+Math.round(random()*60000);
  function setDestination(target,mode,now) {
    destination=target;
    leg=null;
    if (phase!==mode) duration=13+random()*4;
    phase=mode;
    deadline=Infinity;
    if (!at || reduced) at={...target};
    if (dist(at,destination)<2) arrive(now);
  }
  function arrive(now) {
    at={...destination};
    leg=null;
    if (phase==='out'||phase==='down') {
      phase='rest';
      deadline=now+14000+Math.round(random()*12000);
    } else {
      phase='home';
      deadline=now+delay();
    }
  }
  function request(type, point) {
    requested={type,point};
  }
  function sync(inputs,now) {
    const {host,displays,available,hold,roam,reduce}=inputs;
    const topology=areas && (areas.length!==displays.length || areas.some((a,i)=>{
      const b=displays[i];
      return ['id','scale','x','y','width','height'].some(k=>a[k]!==b[k]);
    }));
    areas=displays;
    stops=available;
    if(paused && !hold && phase==='down')previous=now;
    paused=hold;
    reduced=reduce;
    const disable=automatic && !roam;
    automatic=roam;
    if (host) {
      const p=homePoint(areas,host);
      const changed=homeHandle!==host.handle;
      homeHandle=host.handle;
      home=p;
      if (changed) {
        requested=null;
        setDestination(home,'follow',now);
      } else if ((phase==='home' || phase==='follow' || phase==='back') && dist(destination,home)>4) {
        setDestination(home,'follow',now);
      }
    }
    if (!at) return;
    if (topology) {
      // A removed monitor is the only case in which the current position
      // can no longer be reached by walking along the connected desktop.
      at=onScreen(at,nearest(areas,at));
      home=onScreen(home,nearest(areas,home));
      setDestination(home,'back',now);
    }
    if (reduced && (phase!=='home' || dist(at,home)>2)) setDestination(home,'back',now);
    if (disable && ['out','rest','down'].includes(phase)) setDestination(home,'back',now);
    if (paused) return;
    if (requested) {
      const {type,point}=requested;
      requested=null;
      if (type==='home') setDestination(home,'back',now);
      else if(type==='visit' && !reduced)setDestination(point,'out',now);
      else if (!reduced) {
        const p=type==='to' ? onScreen(point,nearest(areas,point)) : randomStop(areas,at,stops,random,point);
        setDestination(type==='to'?p:inputs.supported?.(p)??p,'out',now);
      }
    } else if (phase==='rest' && now>=deadline) {
      setDestination(home,'back',now);
    } else if(phase==='rest' && at.landmark && inputs.supported){
      const spot=inputs.supported(at);
      if(spot.y>at.y+2){
        previous=now;
        fallSpeed=0;
        setDestination(spot,'down',now);
      }
    } else if (phase==='home' && !reduced && automatic && now>=deadline) {
      const scenic=inputs.scenic && random()<.65 && inputs.scenic(areas,at,stops,random);
      const p=scenic || randomStop(areas,at,stops,random);
      setDestination(inputs.supported?.(p)??p,'out',now);
    } else if(phase==='home' && !reduced && automatic && now>=deadline-3500) {
      inputs.warm?.();
    }
  }
  function state() {
    const walking=!!at && !paused && !reduced && phase!=='rest' && phase!=='home';
    if (walking) {
      const target=leg || destination;
      if (Math.abs(target.x-at.x)>3) direction=Math.sign(target.x-at.x);
    }
    return {at,phase,walking,direction,home,destination};
  }
  function step(now) {
    const seconds=previous==null ? 0 : Math.min(95,Math.max(0,now-previous))/1000;
    previous=now;
    if (!state().walking) return state();
    const surface=nearest(areas,at);
    if(phase==='down'){
      const initial=fallSpeed;
      fallSpeed=Math.min(1530,fallSpeed+2460*seconds);
      at={...at,y:at.y+(initial+fallSpeed)*.5*seconds*surface.scale};
      if(at.y>=destination.y)arrive(now);
      return state();
    }
    if (!leg || nearest(areas,leg).id===surface.id && leg!==destination && dist(at,leg)<3) {
      leg=nextLeg(at,destination,areas);
    }
    const length=dist(at,leg);
    // Linear footsteps, measured in physical pixels. No easing arc, lift,
    // or jump ahead if the machine was asleep or a menu was open.
    const step=surface.width/duration*seconds;
    if (length<=step || length<.05) {
      at={...leg};
      leg=null;
      if (dist(at,destination)<.5) arrive(now);
    } else {
      at={x:at.x+(leg.x-at.x)*step/length, y:at.y+(leg.y-at.y)*step/length};
    }
    return state();
  }
  function postpone(now){
    if(phase==='home')deadline=now+delay();
    if(phase==='rest')deadline=now+6500;
  }
  return {sync,step,state,request,postpone};
}
module.exports = {createWalker};

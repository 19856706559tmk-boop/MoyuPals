// Physical coordinates only. A perch is usable if it is in front of every
// other rectangle at its contact point and the pet fits on the display.
const {nearest, dist, width} = require('./layout.cjs');
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
function within(point,area,mini=false) {
  const pad=(mini?15:29)*area.scale;
  return {x:clamp(point.x,area.x+pad,area.x+area.width-pad),
    y:clamp(point.y,area.y+(mini?23:43)*area.scale,area.y+area.height)};
}
function sceneAt(area,windows,icons) {
  const {x,y,width:w,height:h,scale:s}=area;
  const places=[];
  const covered=(cx,cy,first)=>windows.some((win,i)=>i<first &&
    win.left<=cx && cx<win.right && win.top<=cy && cy<win.bottom);
  const taskY=y+h;
  if (area.bottomBar) places.push({type:'bar',left:x,right:x+w,y:taskY});
  for(const [i,win] of windows.entries()){
    if(win.top<y+44*s || win.top>=y+h)continue;
    const left=Math.max(x,win.left), right=Math.min(x+w,win.right);
    if(right-left<62*s)continue;
    // Subtract every foreground window, not just the one at the midpoint.
    let spans=[[left,right]];
    for(const other of windows.slice(0,i)){
      if(other.bottom<=win.top || other.top>win.top+1)continue;
      spans=spans.flatMap(([a,b])=>[[a,Math.min(b,other.left)],[Math.max(a,other.right),b]])
        .filter(([a,b])=>b-a>=62*s);
    }
    for(const [a,b] of spans)places.push({type:'window',handle:win.handle,left:a,right:b,y:win.top,origin:win.left});
  }
  for(const icon of icons){
    const cx=icon.x+icon.width/2, cy=icon.y;
    if(cx<x+28*s||cx>x+w-28*s||cy<y+44*s||cy>y+h-20*s)continue;
    if(covered(cx,cy+Math.min(icon.height/2,20*s),Infinity)||covered(cx,cy,Infinity))continue;
    places.push({type:'icon',left:cx-11*s,right:cx+11*s,y:cy});
  }
  return places;
}
function landing(point,area,places,mini) {
  const p=within(point,area,mini),s=area.scale;
  let score=Infinity,hit;
  for(const place of places){
    const {left,right,y,type}=place;
    const inset=type==='icon'?0:(mini?14:27)*s;
    const x=clamp(p.x,left+inset,right-inset);
    const d=dist(p,{x,y});
    if(d<score && d<=(type==='icon'?32:19)*s){
      hit={x,y,place:{...place,offset:x-(place.origin||0)}};
      score=d;
    }
  }
  return hit || p;
}
function visits(area,origin,hosts,places) {
  const s=area.scale, pad=width/2*s;
  const choices=[];
  for (const place of places) {
    const goal=(place.left+place.right)/2;
    const x=clamp(goal,area.x+pad,area.x+area.width-pad);
    const y=place.y;
    if(Math.abs(x-goal)>165*s || y<area.y+106*s || dist(origin,{x,y})<s*80)continue;
    if(hosts.some(({anchor:r})=>x>r.x-pad&&x<r.x+r.width+pad&&y>r.y-66*s&&y<r.y+r.height+80*s))continue;
    choices.push({x,y,landmark:place.type,focus:width/2+(goal-x)/s});
  }
  return choices;
}
function walkingStop(areas,origin,hosts,random,placesFor) {
  const area=nearest(areas,origin);
  const choices=visits(area,origin,hosts,placesFor(area));
  return choices[Math.floor(random()*choices.length)];
}
// Different dispositions affect repeated encounters with a slow hand, a sudden
// swipe or a quiet mouse. Remember the last encounter to avoid spamming reactions.
function response(id,event,random=Math.random){
  const options={
    window:['peek','lookNod','balance'], icon:['tilt','gaze','peek'], bar:['yawn','flat','nightSip'],
    touch:['pet','happy','tilt'], surprise:['wow','worry','squash'], greeting:['wave','chatGreet','tilt'],
    quiet:['stretch','yawn','tilt','idle','lookNod'], curious:['tilt','gaze','peek']
  };
  const own={
    cat:{curious:'gaze',touch:'groom',quiet:'catStretch',surprise:'squash',bar:'loaf',icon:'catRub'},
    clawd:{curious:'balance',touch:'carry',window:'balance',icon:'polish',bar:'nightSip'},
    dragon:{curious:'lookNod',touch:'wave',window:'salute',icon:'gaze',bar:'sleep'},
    whale:{curious:'tilt',touch:'whaleSpout',quiet:'whaleSpout',window:'peek',bar:'flat'}
  };
  if (own[id]?.[event] && random()<.63) return own[id][event];
  const list=options[event]||options.quiet;
  return list[Math.floor(random()*list.length)];
}
module.exports={within,sceneAt,landing,visits,walkingStop,response};

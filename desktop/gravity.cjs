// Physical coordinates, with velocities expressed in logical pixels/second.
// Find contacts on the swept path of the feet, even after a delayed frame.
const {support,magnet}=require('../shared/bodies.js');
const {width}=require('./layout.cjs');
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));

// A group chooses a supported destination before walking. A deliberately
// pointed Ctrl-drag destination remains under the user's control.
function restingSpot(point,area,ledges){
  const x=point.x+((point.focus??width/2)-width/2)*area.scale;
  let y=area.y+area.height,type=area.bottomBar?'bar':'floor';
  for(const ledge of ledges){
    if(x>=ledge.left&&x<=ledge.right&&ledge.y>=point.y-2&&ledge.y<=y){
      y=ledge.y;
      type=ledge.type;
    }
  }
  return {...point,y,landmark:type};
}

function floors(area,ledges,heads,anchor,mini){
  const pad=(mini?14:26)*area.scale;
  const surfaces=[{type:area.bottomBar?'bar':'floor',left:area.x,right:area.x+area.width,y:area.y+area.height}];
  for(const item of ledges){
    if(item.type==='bar')continue;
    const edge=item.type==='icon'?0:pad;
    if(item.right-item.left>=edge*2)surfaces.push({...item,left:item.left+edge,right:item.right-edge});
  }
  if(anchor)surfaces.push(anchor);
  for(const head of heads){
    const r=(support(head.id)<20?10:17)*area.scale;
    surfaces.push({type:'head',head,left:head.x-r,right:head.x+r,y:head.y});
  }
  return surfaces;
}
function impact(from,to,surfaces){
  if(to.y<from.y)return null;
  let hit;
  for(const surface of surfaces){
    const y=surface.y;
    if(y<from.y-.01||y>to.y||hit&&hit.y<y)continue;
    const t=(y-from.y)/Math.max(.001,to.y-from.y);
    const x=from.x+(to.x-from.x)*t;
    if(x<surface.left || x>surface.right)continue;
    hit={x,y,surface};
  }
  return hit;
}

function advance(body,dt,area,surfaces){
  const {scale:s}=area;
  const motion=body.flight;
  const step=Math.min(.08,Math.max(0,dt));
  const pad=s*(body.mini?15:29);
  const prevV=motion.vy;
  motion.vy=Math.min(1530,prevV+2460*step);
  motion.vx*=Math.exp(-1.65*step);
  const x=body.x+s*motion.vx*step;
  const next={x:clamp(x,area.x+pad,area.x+area.width-pad),y:body.y+s*step*(prevV+motion.vy)/2};
  if(x!==next.x)motion.vx*=-.32;
  const ceiling=area.y+(body.mini?23:43)*s;
  if(next.y<ceiling){next.y=ceiling;motion.vy=Math.max(0,motion.vy);}
  const hit=impact(body,next,surfaces);
  if(!hit){body.x=next.x;body.y=next.y;return null;}
  body.x=hit.x;
  body.y=hit.y;
  if(hit.surface.type!=='head' && hit.surface.type!=='icon' && motion.vy>340 && motion.bounces<2){
    motion.bounces++;
    motion.vy=-Math.min(274,motion.vy*.23);
    motion.vx*=.37;
    // Use a tiny clearance to distinguish the subsequent ascending frame.
    body.y-=.1*s;
    return null;
  }
  return hit.surface;
}
module.exports={magnet,floors,impact,advance,restingSpot};

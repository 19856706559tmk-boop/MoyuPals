// The walking plane is the physical desktop. Keep only a small transparent
// window around the group; never allocate a screen-sized WebGL surface.
const width = 408, height = 270;
const clamp = (n,a,b) => a>b ? (a+b)/2 : Math.min(b, Math.max(a,n));
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

function displaysFor(screen) {
  return screen.getAllDisplays().map(d => ({
    ...screen.dipToScreenRect(null,d.workArea), id:d.id, scale:d.scaleFactor,
    bottomBar:d.workArea.y+d.workArea.height<d.bounds.y+d.bounds.height,
  }));
}

function nearest(areas, point) {
  let closest, score = Infinity;
  for (const box of areas) {
    const dx = point.x-clamp(point.x,box.x,box.x+box.width-1);
    const dy = point.y-clamp(point.y,box.y,box.y+box.height-1);
    const d = dx*dx + dy*dy;
    if (d < score) { closest = box; score = d; }
  }
  return closest;
}

function onScreen(point, area) {
  const edge = Math.ceil(width/2 * area.scale);
  return {x:Math.round(clamp(point.x,area.x+edge,area.x+area.width-edge)),
    y:Math.round(clamp(point.y,area.y+122*area.scale,area.y+area.height-3*area.scale))};
}

function homePoint(areas, host) {
  const r = host.anchor;
  const p = {x:r.x+r.width/2,y:r.y};
  const area = nearest(areas,p);
  // Keep the team clear of the change summary beside the Codex editor.
  const b = host.blocked;
  if (b && b.y < r.y && b.y+b.height > r.y-90*area.scale) {
    const pad = (width/2+6)*area.scale;
    if (b.x >= p.x && b.x-pad >= r.x+pad) p.x = Math.min(p.x,b.x-pad);
    else if (b.x < p.x && b.x+b.width+pad < r.x+r.width-pad) p.x = Math.max(p.x,b.x+b.width+pad);
  }
  return onScreen(p,area);
}

function stageAt(point,area) {
  const w=Math.round(width*area.scale), h=Math.round(height*area.scale);
  // Near the top of a monitor shift the stage inside the window so the
  // context menu still opens entirely on the display.
  const bottom = Math.max(0,Math.min(h-1,Math.round(area.y+h-point.y)));
  return {x:Math.round(point.x-w/2), y:Math.round(point.y-h+bottom),
    width:w,height:h,inset:Math.round(bottom/area.scale)};
}

function randomStop(areas,origin,hosts,random,displayId) {
  const area=areas.find(a=>a.id===displayId) || areas[Math.floor(random()*areas.length)];
  let best, score=-Infinity;
  for (let i=0;i<24;i++) {
    const p = onScreen({x:area.x+random()*area.width,y:area.y+random()*area.height},area);
    // Do not stop on top of any app's text box during a casual outing.
    const overlaps = hosts.some(({anchor:r}) =>
      p.x+width/2*area.scale > r.x && p.x-width/2*area.scale < r.x+r.width &&
      p.y > r.y-70*area.scale && p.y-100*area.scale < r.y+r.height);
    const quality = Math.min(dist(p,origin)/area.width,.3)-(overlaps ? 1 : 0);
    if (quality>score) { best=p;score=quality; }
    if (quality>=.3) break;
  }
  return best;
}

// Cross at the shared portion of the display edges, even for different
// resolutions, scale factors, negative coordinates and offset monitors.
function nextLeg(from,to,areas) {
  const a=nearest(areas,from), b=nearest(areas,to);
  if (a.id===b.id) return to;
  const right=b.x>=a.x+a.width-2, left=a.x>=b.x+b.width-2;
  const down=b.y>=a.y+a.height-2, up=a.y>=b.y+b.height-2;
  if (right || left) {
    const low=Math.max(a.y+126*a.scale,b.y+126*b.scale);
    const high=Math.min(a.y+a.height-8,b.y+b.height-8);
    if (low<=high) {
      const x=right ? b.x+2 : b.x+b.width-3;
      const y=clamp(from.y+(to.y-from.y)*(x-from.x)/(to.x-from.x || 1),low,high);
      const approach=right ? a.x+a.width-width*a.scale/2 : a.x+width*a.scale/2;
      if (Math.abs(x-from.x)>Math.abs(x-approach)+3 && (from.y<low || from.y>high)) return {x:approach,y};
      return {x,y};
    }
  }
  if (down || up) {
    const low=Math.max(a.x+width*a.scale/2,b.x+width*b.scale/2);
    const high=Math.min(a.x+a.width-width*a.scale/2,b.x+b.width-width*b.scale/2);
    if (low<=high) return {x:clamp(to.x,low,high), y:down?b.y+3:b.y+b.height-3};
  }
  return to;
}

module.exports = {width,height,dist,displaysFor,nearest,onScreen,homePoint,stageAt,randomStop,nextLeg};

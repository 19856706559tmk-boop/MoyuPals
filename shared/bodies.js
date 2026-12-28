// Horizontal contacts use the painted body, not the transparent sprite canvas.
// Both the renderer (CSS pixels) and detached Windows pets (physical pixels)
// call this small solver. Feet and vertical extents decide which lanes meet.
(function(root,build){
  const api=build();
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.MoyuBodies=api;
})(globalThis,function(){
  const shapes={clawd:[23,28],cat:[21,31],dragon:[24,30],whale:[25,26],
    cowboy:[14,14],shades:[13,10],wizard:[14,15]};
  const radius=id=>shapes[id]?.[0]??22;
  const height=id=>shapes[id]?.[1]??29;
  const support=id=>({clawd:29,cat:32,dragon:32,whale:26,cowboy:13,shades:9,wizard:15})[id]??height(id);
  const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
  const meets=(a,b)=>a.y>b.y-b.h+2 && b.y>a.y-a.h+2;

  // Contacts form an acyclic left-to-right graph. Reserve room for the
  // entire chain at both walls before sharing the impulse between neighbours.
  // Previous centres prevent a fast mover from swapping sides in one frame.
  function resolve(input){
    if(input.length<2)return [];
    const list=input.map(b=>{
      const scale=b.scale||1;
      return {b,x:b.x,y:b.y??0,order:b.prev??b.x,r:(b.r??radius(b.id))*scale,
        extra:b.busy?Math.max(0,40-radius(b.id))*scale:0,
        h:(b.height??height(b.id))*scale,lo:b.lo,hi:b.hi,
        inv:b.fixed?0:1/(b.mass||1),scale};
    }).sort((a,b)=>a.order-b.order||a.x-b.x);
    const edges=[],hits=[];
    for(let i=0;i<list.length-1;i++)for(let j=i+1;j<list.length;j++){
      const a=list[i], b=list[j];
      if(!meets(a,b))continue;
      const size=a.r+b.r,extra=a.extra+b.extra+2*Math.min(a.scale,b.scale);
      const edge={a,b,size,extra};
      edges.push(edge);
      if(b.x-a.x<size+extra-.01)hits.push([a.b,b.b]);
    }
    if(!hits.length)return hits;
    function reserve(pinned,padding,factor=1){
      for(const a of list){
        a.low=pinned&&a.b.fixed?a.x:a.lo;
        a.high=pinned&&a.b.fixed?a.x:a.hi;
      }
      for(const e of edges){
        e.gap=e.size*factor+e.extra*padding;
        e.b.low=Math.max(e.b.low,e.a.low+e.gap);
      }
      for(let i=edges.length-1;i>=0;i--){
        const {a,b,gap}=edges[i];
        a.high=Math.min(a.high,b.high-gap);
      }
      return list.every(a=>a.low<=a.high+.001);
    }
    if(!reserve(true,1) && !reserve(false,1) && !reserve(false,0)){
      // A custom prop can leave too little room for all seven companions.
      // Keep their ordering and use as much of the real width as possible.
      let lo=0,hi=1;
      for(let i=0;i<10;i++){
        const mid=(lo+hi)/2;
        if(reserve(false,0,mid))lo=mid;
        else hi=mid;
      }
      reserve(false,0,lo);
    }
    for(const a of list)a.x=clamp(a.x,a.low,a.high);
    for(let pass=0;pass<4;pass++){
      let changed=false;
      for(const {a,b,gap} of edges){
        const overlap=a.x+gap-b.x;
        if(overlap<.01)continue;
        const weight=a.inv+b.inv;
        const move=clamp(overlap*(weight?a.inv/weight:.5),0,a.x-a.low);
        const other=Math.min(overlap-move,b.high-b.x);
        a.x=Math.max(a.low,a.x-overlap+other);
        b.x+=other;
        changed=true;
      }
      if(!changed)break;
    }
    for(const {a,b,gap} of edges)b.x=Math.max(b.x,a.x+gap);
    for(const node of list)node.b.x=node.x;
    return hits;
  }
  function magnet(point,heads,scale,latched){
    let best,score=Infinity;
    for(const head of heads){
      const same=head.id===latched;
      const dx=(point.x-head.x)/scale,dy=(point.y-head.y)/scale;
      const small=support(head.id)<20;
      const h=small?27:38, up=small?29:43;
      // Release a little later than engagement. A small tremor should not
      // switch to the other partner or grab one from underneath.
      if(dy>Math.min(17,support(head.id)*.58))continue;
      const d=(dx/h)**2+(dy/up)**2;
      if(d>(same?1.7:1))continue;
      const priority=d-(same ? .55 : 0);
      if(priority<score){best=head;score=priority;}
    }
    return best;
  }
  return {radius,height,support,resolve,magnet};
});

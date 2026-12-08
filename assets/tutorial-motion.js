/* Free cursor travel: curved spatial path, eased time, distance-aware duration.
   CSS/WAAPI fallback retains the existing deterministic demo in test DOMs. */
function createCursorMotion(pointer,label,container){
 let animation=null, destination=null;
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const position=(point)=>'translate('+point.x+'px,'+point.y+'px)';
 function cancel(){if(animation){animation.cancel();animation=null;}}
 function move(point,{straight=false,duration}={}){
  const box=container.getBoundingClientRect();
  const rect=pointer.getBoundingClientRect();
  const from=animation?{x:rect.left-box.left,y:rect.top-box.top}:destination||{x:Math.max(0,rect.left-box.left),y:Math.max(0,rect.top-box.top)};
  const dx=point.x-from.x,dy=point.y-from.y,distance=Math.hypot(dx,dy);
  const ms=duration??clamp(320+distance*.85,400,950);
  if(distance<=2&&!straight&&animation)return ms;
  cancel();destination={...point};pointer.style.transform=position(point);
  if(!straight&&distance>2&&typeof pointer.animate==='function'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
   const bend=Math.min(45,distance*.13),nx=-dy/distance,ny=dx/distance;
   const frames=Array.from({length:25},(_,i)=>{
    const t=i/24,u=t*t*(3-2*t),curve=4*u*(1-u)*bend;
    return {transform:position({x:clamp(from.x+dx*u+nx*curve,0,Math.max(0,box.width-24)),y:clamp(from.y+dy*u+ny*curve,0,Math.max(0,box.height-30))})};
   });
   frames[0]={transform:position(from)};frames[24]={transform:position(point)};
   animation=pointer.animate(frames,{duration:ms,easing:'linear'});
   const current=animation;animation.onfinish=()=>{if(animation===current)animation=null;};
  }
  return ms;
 }
 return {move,cancel};
}

window.pssCreateCursorMotion=createCursorMotion;
